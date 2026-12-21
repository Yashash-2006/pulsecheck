import { prisma } from '../db.js';
import { safeFetchCheck } from './safeFetch.js';
import { evaluateIncidentTransition, isStatusCodeExpected } from './stats.js';
import { sendIncidentOpenedEmail, sendIncidentResolvedEmail } from './mailer.js';

export const DEGRADED_THRESHOLD_MS = 1000;
const SCHEDULER_INTERVAL_MS = 30_000;
const RETENTION_DAYS = 90;
const RETENTION_INTERVAL_MS = 24 * 60 * 60 * 1000;
const MAX_CONCURRENT_CHECKS = 5;

const inFlightMonitorIds = new Set<string>();
let schedulerTimer: NodeJS.Timeout | null = null;
let retentionTimer: NodeJS.Timeout | null = null;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface RunCheckResult {
  check: {
    id: string;
    checkedAt: Date;
    statusCode: number | null;
    responseTimeMs: number | null;
    isUp: boolean;
    isDegraded: boolean;
    error: string | null;
  };
  monitorStatus: 'up' | 'degraded' | 'down';
}

export async function runMonitorCheck(monitorId: string): Promise<RunCheckResult | null> {
  if (inFlightMonitorIds.has(monitorId)) {
    return null;
  }
  inFlightMonitorIds.add(monitorId);

  try {
    const monitor = await prisma.monitor.findUnique({
      where: { id: monitorId },
      include: {
        user: { select: { id: true, email: true } },
        incidents: {
          where: { resolvedAt: null },
          orderBy: { startedAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!monitor) return null;

    const method = monitor.method === 'HEAD' ? 'HEAD' : 'GET';
    const maxAttempts = 1 + Math.max(0, Math.min(2, monitor.retries));

    let finalStatusCode: number | null = null;
    let finalResponseTimeMs: number | null = null;
    let finalError: string | null = null;
    let isUp = false;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const res = await safeFetchCheck({
        url: monitor.url,
        method,
        timeoutMs: monitor.timeoutSeconds * 1000,
        followRedirects: monitor.followRedirects,
      });

      finalStatusCode = res.statusCode;
      finalResponseTimeMs = res.statusCode !== null ? res.responseTimeMs : null;

      if (res.error) {
        finalError = res.error;
        isUp = false;
      } else if (
        res.statusCode !== null &&
        isStatusCodeExpected(res.statusCode, monitor.expectedStatusCodes)
      ) {
        finalError = null;
        isUp = true;
        break;
      } else {
        finalError = `Unexpected status code ${res.statusCode ?? 'none'} (expected ${monitor.expectedStatusCodes})`;
        isUp = false;
      }

      if (attempt < maxAttempts - 1) {
        await sleep(500 * (attempt + 1));
      }
    }

    const isDegraded =
      isUp && finalResponseTimeMs !== null && finalResponseTimeMs > DEGRADED_THRESHOLD_MS;
    const monitorStatus: 'up' | 'degraded' | 'down' = !isUp
      ? 'down'
      : isDegraded
        ? 'degraded'
        : 'up';

    const checkedAt = new Date();
    const openIncident = monitor.incidents[0] ?? null;
    const transition = evaluateIncidentTransition({
      isUp,
      previousConsecutiveFailures: monitor.consecutiveFailures,
      failureThreshold: monitor.failureThreshold,
      hasOpenIncident: Boolean(openIncident),
    });

    const createdCheck = await prisma.$transaction(async (tx) => {
      const check = await tx.check.create({
        data: {
          monitorId: monitor.id,
          checkedAt,
          statusCode: finalStatusCode,
          responseTimeMs: finalResponseTimeMs,
          isUp,
          isDegraded,
          error: finalError,
        },
      });

      await tx.monitor.update({
        where: { id: monitor.id },
        data: {
          lastStatus: monitorStatus,
          lastResponseTimeMs: finalResponseTimeMs,
          lastCheckedAt: checkedAt,
          consecutiveFailures: transition.nextConsecutiveFailures,
        },
      });

      if (transition.action === 'open') {
        await tx.incident.create({
          data: {
            monitorId: monitor.id,
            startedAt: checkedAt,
            initialError: finalError,
          },
        });
      } else if (transition.action === 'close' && openIncident) {
        await tx.incident.update({
          where: { id: openIncident.id },
          data: { resolvedAt: checkedAt },
        });
      }

      return check;
    });

    // Send alert emails asynchronously so slow SMTP never blocks the check loop.
    if (monitor.alertEnabled && transition.action === 'open') {
      void sendIncidentOpenedEmail({
        userId: monitor.user.id,
        toEmail: monitor.user.email,
        monitorName: monitor.name,
        monitorUrl: monitor.url,
        error: finalError,
        startedAt: checkedAt,
        monitorId: monitor.id,
      }).catch((err) => {
        console.error('[PulseCheck] Failed to dispatch incident opened email:', err);
      });
    } else if (monitor.alertEnabled && transition.action === 'close' && openIncident) {
      void sendIncidentResolvedEmail({
        userId: monitor.user.id,
        toEmail: monitor.user.email,
        monitorName: monitor.name,
        monitorUrl: monitor.url,
        startedAt: openIncident.startedAt,
        resolvedAt: checkedAt,
        monitorId: monitor.id,
      }).catch((err) => {
        console.error('[PulseCheck] Failed to dispatch incident resolved email:', err);
      });
    }

    return {
      check: createdCheck,
      monitorStatus,
    };
  } finally {
    inFlightMonitorIds.delete(monitorId);
  }
}

export async function runDueChecks(): Promise<number> {
  const now = Date.now();
  const activeMonitors = await prisma.monitor.findMany({
    where: { paused: false },
    select: { id: true, intervalMinutes: true, lastCheckedAt: true },
  });

  const due = activeMonitors.filter((m) => {
    if (inFlightMonitorIds.has(m.id)) return false;
    if (!m.lastCheckedAt) return true;
    const dueMs = m.intervalMinutes * 60 * 1000;
    return now - m.lastCheckedAt.getTime() >= dueMs;
  });

  if (due.length === 0) return 0;

  let index = 0;
  const workers = Array.from({ length: Math.min(MAX_CONCURRENT_CHECKS, due.length) }, async () => {
    while (index < due.length) {
      const current = due[index++];
      try {
        await runMonitorCheck(current.id);
      } catch (err) {
        console.error(`[PulseCheck Scheduler] Error checking monitor ${current.id}:`, err);
      }
    }
  });

  await Promise.all(workers);
  return due.length;
}

export async function cleanupOldChecks(): Promise<number> {
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const result = await prisma.check.deleteMany({
    where: { checkedAt: { lt: cutoff } },
  });
  // Also prune expired sessions.
  await prisma.session.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });
  if (result.count > 0) {
    console.log(
      `[PulseCheck Retention] Deleted ${result.count} checks older than ${RETENTION_DAYS} days.`
    );
  }
  return result.count;
}

export function startScheduler(): void {
  if (schedulerTimer) return;

  schedulerTimer = setInterval(() => {
    void runDueChecks().catch((err) => {
      console.error('[PulseCheck Scheduler] Tick failed:', err);
    });
  }, SCHEDULER_INTERVAL_MS);

  retentionTimer = setInterval(() => {
    void cleanupOldChecks().catch((err) => {
      console.error('[PulseCheck Retention] Cleanup failed:', err);
    });
  }, RETENTION_INTERVAL_MS);

  // Run retention cleanup once shortly after startup.
  setTimeout(() => {
    void cleanupOldChecks().catch((err) => {
      console.error('[PulseCheck Retention] Initial cleanup failed:', err);
    });
  }, 5000);

  console.log('[PulseCheck Scheduler] Started (checking due monitors every 30s).');
}

export function stopScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
  if (retentionTimer) {
    clearInterval(retentionTimer);
    retentionTimer = null;
  }
}
