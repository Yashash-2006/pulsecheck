import { Router } from 'express';
import { prisma } from '../db.js';
import { runMonitorCheck } from '../lib/checker.js';
import { resolveAndValidateTarget, UnsafeUrlError } from '../lib/ipSafety.js';
import { computeResponseTimeStats, computeUptimePercent } from '../lib/stats.js';
import { monitorSchema } from '../lib/validation.js';
import { requireAuth } from '../middleware/auth.js';

const MAX_MONITORS_PER_USER = 20;

export const monitorsRouter = Router();
monitorsRouter.use(requireAuth);

function formatCheckStatus(check: {
  isUp: boolean;
  isDegraded: boolean;
}): 'up' | 'degraded' | 'down' {
  if (!check.isUp) return 'down';
  if (check.isDegraded) return 'degraded';
  return 'up';
}

monitorsRouter.get('/', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const monitors = await prisma.monitor.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        checks: {
          orderBy: { checkedAt: 'desc' },
          take: 30,
          select: {
            id: true,
            checkedAt: true,
            statusCode: true,
            responseTimeMs: true,
            isUp: true,
            isDegraded: true,
            error: true,
          },
        },
        incidents: {
          where: { resolvedAt: null },
          select: { id: true, startedAt: true },
        },
      },
    });

    const checks24h = await prisma.check.findMany({
      where: {
        monitor: { userId },
        checkedAt: { gte: since24h },
      },
      select: { isUp: true },
    });

    const activeIncidents = monitors.reduce((acc, m) => acc + m.incidents.length, 0);
    const uptime24h = computeUptimePercent(checks24h);

    const items = monitors.map((m) => {
      const recentChecks = [...m.checks].reverse().map((c) => ({
        id: c.id,
        checkedAt: c.checkedAt,
        status: formatCheckStatus(c),
        statusCode: c.statusCode,
        responseTimeMs: c.responseTimeMs,
        error: c.error,
      }));

      return {
        id: m.id,
        name: m.name,
        url: m.url,
        intervalMinutes: m.intervalMinutes,
        method: m.method,
        timeoutSeconds: m.timeoutSeconds,
        expectedStatusCodes: m.expectedStatusCodes,
        failureThreshold: m.failureThreshold,
        retries: m.retries,
        followRedirects: m.followRedirects,
        alertEnabled: m.alertEnabled,
        paused: m.paused,
        lastStatus: m.lastStatus,
        lastResponseTimeMs: m.lastResponseTimeMs,
        lastCheckedAt: m.lastCheckedAt,
        hasOpenIncident: m.incidents.length > 0,
        recentChecks,
      };
    });

    res.json({
      summary: {
        totalMonitors: monitors.length,
        maxMonitors: MAX_MONITORS_PER_USER,
        uptime24h,
        activeIncidents,
      },
      monitors: items,
    });
  } catch (err) {
    next(err);
  }
});

monitorsRouter.post('/', async (req, res, next) => {
  try {
    const userId = req.user!.id;

    const currentCount = await prisma.monitor.count({ where: { userId } });
    if (currentCount >= MAX_MONITORS_PER_USER) {
      res.status(400).json({
        error: `You have reached the maximum of ${MAX_MONITORS_PER_USER} monitors per account.`,
      });
      return;
    }

    const parsed = monitorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Please check the monitor settings.',
      });
      return;
    }

    try {
      await resolveAndValidateTarget(parsed.data.url);
    } catch (err) {
      const msg = err instanceof UnsafeUrlError ? err.message : 'Invalid or blocked monitor URL.';
      res.status(400).json({ error: msg });
      return;
    }

    const monitor = await prisma.monitor.create({
      data: {
        userId,
        name: parsed.data.name,
        url: parsed.data.url,
        intervalMinutes: parsed.data.intervalMinutes,
        method: parsed.data.method,
        timeoutSeconds: parsed.data.timeoutSeconds,
        expectedStatusCodes: parsed.data.expectedStatusCodes,
        failureThreshold: parsed.data.failureThreshold,
        retries: parsed.data.retries,
        followRedirects: parsed.data.followRedirects,
        alertEnabled: parsed.data.alertEnabled,
        lastStatus: 'pending',
      },
    });

    // Run the first check immediately on save.
    const initialCheck = await runMonitorCheck(monitor.id);
    const updated = await prisma.monitor.findUnique({ where: { id: monitor.id } });

    res.status(201).json({
      monitor: updated ?? monitor,
      initialCheck: initialCheck?.check ?? null,
    });
  } catch (err) {
    next(err);
  }
});

monitorsRouter.get('/:id', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const monitorId = req.params.id;
    const rangeParam = String(req.query.range || '24h');

    const monitor = await prisma.monitor.findFirst({
      where: { id: monitorId, userId },
      include: {
        incidents: {
          orderBy: { startedAt: 'desc' },
          take: 50,
        },
      },
    });

    if (!monitor) {
      res.status(404).json({ error: 'Monitor not found.' });
      return;
    }

    const now = Date.now();
    const d24h = new Date(now - 24 * 60 * 60 * 1000);
    const d7d = new Date(now - 7 * 24 * 60 * 60 * 1000);
    const d30d = new Date(now - 30 * 24 * 60 * 60 * 1000);
    const d90d = new Date(now - 90 * 24 * 60 * 60 * 1000);

    const allChecks90d = await prisma.check.findMany({
      where: { monitorId: monitor.id, checkedAt: { gte: d90d } },
      orderBy: { checkedAt: 'desc' },
      select: {
        id: true,
        checkedAt: true,
        statusCode: true,
        responseTimeMs: true,
        isUp: true,
        isDegraded: true,
        error: true,
      },
    });

    const checks24h = allChecks90d.filter((c) => c.checkedAt >= d24h);
    const checks7d = allChecks90d.filter((c) => c.checkedAt >= d7d);
    const checks30d = allChecks90d.filter((c) => c.checkedAt >= d30d);

    const rangeChecks =
      rangeParam === '7d'
        ? checks7d
        : rangeParam === '30d'
          ? checks30d
          : rangeParam === '90d'
            ? allChecks90d
            : checks24h;

    const latencyStats = computeResponseTimeStats(rangeChecks);

    // Downsample chart points evenly if there are many checks (keep up to 120 points, oldest -> newest).
    const orderedRange = [...rangeChecks].reverse();
    const maxPoints = 120;
    let chartPoints = orderedRange;
    if (orderedRange.length > maxPoints) {
      const step = orderedRange.length / maxPoints;
      chartPoints = Array.from({ length: maxPoints }, (_, i) => {
        const idx = Math.min(orderedRange.length - 1, Math.floor(i * step));
        return orderedRange[idx];
      });
    }

    res.json({
      monitor,
      uptime: {
        h24: computeUptimePercent(checks24h),
        d7: computeUptimePercent(checks7d),
        d30: computeUptimePercent(checks30d),
        d90: computeUptimePercent(allChecks90d),
      },
      latency: latencyStats,
      range: ['24h', '7d', '30d', '90d'].includes(rangeParam) ? rangeParam : '24h',
      chartPoints: chartPoints.map((c) => ({
        checkedAt: c.checkedAt,
        responseTimeMs: c.responseTimeMs,
        isUp: c.isUp,
        isDegraded: c.isDegraded,
        statusCode: c.statusCode,
      })),
      recentChecks: allChecks90d.slice(0, 50),
      incidents: monitor.incidents.map((inc) => ({
        id: inc.id,
        startedAt: inc.startedAt,
        resolvedAt: inc.resolvedAt,
        initialError: inc.initialError,
        durationSeconds: inc.resolvedAt
          ? Math.max(0, Math.round((inc.resolvedAt.getTime() - inc.startedAt.getTime()) / 1000))
          : null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

monitorsRouter.put('/:id', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const monitorId = req.params.id;

    const existing = await prisma.monitor.findFirst({ where: { id: monitorId, userId } });
    if (!existing) {
      res.status(404).json({ error: 'Monitor not found.' });
      return;
    }

    const parsed = monitorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Please check the monitor settings.',
      });
      return;
    }

    try {
      await resolveAndValidateTarget(parsed.data.url);
    } catch (err) {
      const msg = err instanceof UnsafeUrlError ? err.message : 'Invalid or blocked monitor URL.';
      res.status(400).json({ error: msg });
      return;
    }

    const updated = await prisma.monitor.update({
      where: { id: existing.id },
      data: {
        name: parsed.data.name,
        url: parsed.data.url,
        intervalMinutes: parsed.data.intervalMinutes,
        method: parsed.data.method,
        timeoutSeconds: parsed.data.timeoutSeconds,
        expectedStatusCodes: parsed.data.expectedStatusCodes,
        failureThreshold: parsed.data.failureThreshold,
        retries: parsed.data.retries,
        followRedirects: parsed.data.followRedirects,
        alertEnabled: parsed.data.alertEnabled,
      },
    });

    // Run a check immediately when settings are saved (unless paused).
    if (!updated.paused) {
      await runMonitorCheck(updated.id);
    }

    const finalMonitor = await prisma.monitor.findUnique({ where: { id: updated.id } });
    res.json({ monitor: finalMonitor ?? updated });
  } catch (err) {
    next(err);
  }
});

monitorsRouter.post('/:id/pause', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const existing = await prisma.monitor.findFirst({ where: { id: req.params.id, userId } });
    if (!existing) {
      res.status(404).json({ error: 'Monitor not found.' });
      return;
    }

    const updated = await prisma.monitor.update({
      where: { id: existing.id },
      data: { paused: !existing.paused },
    });
    res.json({ monitor: updated });
  } catch (err) {
    next(err);
  }
});

monitorsRouter.post('/:id/check', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const existing = await prisma.monitor.findFirst({ where: { id: req.params.id, userId } });
    if (!existing) {
      res.status(404).json({ error: 'Monitor not found.' });
      return;
    }

    const result = await runMonitorCheck(existing.id);
    if (!result) {
      res.status(409).json({ error: 'A check is already running for this monitor.' });
      return;
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});

monitorsRouter.delete('/:id', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const existing = await prisma.monitor.findFirst({ where: { id: req.params.id, userId } });
    if (!existing) {
      res.status(404).json({ error: 'Monitor not found.' });
      return;
    }

    await prisma.monitor.delete({ where: { id: existing.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
