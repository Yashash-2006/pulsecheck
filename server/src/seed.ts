import './env.js';
import bcrypt from 'bcryptjs';
import { prisma } from './db.js';

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

async function main() {
  console.log('[Seed] Preparing PulseCheck demo data...');

  const demoEmail = 'demo@pulsecheck.dev';
  const passwordHash = await bcrypt.hash('Demo12345!', 10);

  const user = await prisma.user.upsert({
    where: { email: demoEmail },
    update: { passwordHash, name: 'Demo Team' },
    create: {
      email: demoEmail,
      name: 'Demo Team',
      passwordHash,
    },
  });

  // Reset existing demo monitors & status page so re-running seed is clean and idempotent.
  await prisma.statusPage.deleteMany({
    where: { OR: [{ slug: 'demo' }, { userId: user.id }] },
  });
  await prisma.monitor.deleteMany({
    where: { userId: user.id },
  });

  const now = new Date();
  const days = 30;
  const checksPerDay = 24; // 1 check/hour across 30 days = 720 points per monitor (fast & realistic)
  const rand = seededRand(42);

  // Helper to generate 30 days of historical checks
  function buildChecks(params: {
    monitorId: string;
    mode: 'healthy' | 'slow' | 'down' | 'search';
  }) {
    const rows: Array<{
      monitorId: string;
      checkedAt: Date;
      statusCode: number | null;
      responseTimeMs: number | null;
      isUp: boolean;
      isDegraded: boolean;
      error: string | null;
    }> = [];

    const total = days * checksPerDay;
    for (let i = total - 1; i >= 0; i--) {
      const checkedAt = new Date(now.getTime() - i * 60 * 60 * 1000);
      const r = rand();

      if (params.mode === 'healthy') {
        // Brief blip 12 days ago (2 checks)
        if (i >= 12 * 24 + 4 && i <= 12 * 24 + 5) {
          rows.push({
            monitorId: params.monitorId,
            checkedAt,
            statusCode: 502,
            responseTimeMs: 420,
            isUp: false,
            isDegraded: false,
            error: 'Unexpected status code 502 (expected 200-299)',
          });
          continue;
        }
        const rt = Math.round(95 + r * 90 + (r > 0.94 ? 180 : 0));
        rows.push({
          monitorId: params.monitorId,
          checkedAt,
          statusCode: 200,
          responseTimeMs: rt,
          isUp: true,
          isDegraded: rt > 1000,
          error: null,
        });
      } else if (params.mode === 'slow') {
        // Auth service: degraded (slow >1000ms) for the last ~36 hours, moderately high before that
        const isRecentlySlow = i < 36;
        const rt = isRecentlySlow
          ? Math.round(1180 + r * 620)
          : Math.round(420 + r * 420 + (r > 0.8 ? 400 : 0));
        rows.push({
          monitorId: params.monitorId,
          checkedAt,
          statusCode: 200,
          responseTimeMs: rt,
          isUp: true,
          isDegraded: rt > 1000,
          error: null,
        });
      } else if (params.mode === 'down') {
        // Partner webhook: healthy until last 6 hours, then currently down
        if (i < 6) {
          rows.push({
            monitorId: params.monitorId,
            checkedAt,
            statusCode: 503,
            responseTimeMs: null,
            isUp: false,
            isDegraded: false,
            error: 'Connection refused by remote host.',
          });
        } else {
          const rt = Math.round(180 + r * 140);
          rows.push({
            monitorId: params.monitorId,
            checkedAt,
            statusCode: 200,
            responseTimeMs: rt,
            isUp: true,
            isDegraded: false,
            error: null,
          });
        }
      } else {
        // Search: mostly healthy with a short resolved outage 5 days ago
        if (i >= 5 * 24 + 2 && i <= 5 * 24 + 4) {
          rows.push({
            monitorId: params.monitorId,
            checkedAt,
            statusCode: 504,
            responseTimeMs: null,
            isUp: false,
            isDegraded: false,
            error: 'Request timed out after 10s',
          });
          continue;
        }
        const rt = Math.round(145 + r * 120 + (r > 0.92 ? 220 : 0));
        rows.push({
          monitorId: params.monitorId,
          checkedAt,
          statusCode: 200,
          responseTimeMs: rt,
          isUp: true,
          isDegraded: rt > 1000,
          error: null,
        });
      }
    }
    return rows;
  }

  const checkout = await prisma.monitor.create({
    data: {
      userId: user.id,
      name: 'Checkout API',
      url: 'https://example.com/?service=checkout',
      intervalMinutes: 1440,
      method: 'GET',
      timeoutSeconds: 10,
      expectedStatusCodes: '200-299',
      failureThreshold: 3,
      retries: 1,
      followRedirects: false,
      alertEnabled: true,
      paused: false,
      consecutiveFailures: 0,
      lastStatus: 'up',
      lastResponseTimeMs: 128,
      lastCheckedAt: now,
    },
  });

  const authService = await prisma.monitor.create({
    data: {
      userId: user.id,
      name: 'Auth service',
      url: 'https://example.com/?service=auth',
      intervalMinutes: 1440,
      method: 'GET',
      timeoutSeconds: 10,
      expectedStatusCodes: '200-299',
      failureThreshold: 3,
      retries: 1,
      followRedirects: false,
      alertEnabled: true,
      paused: false,
      consecutiveFailures: 0,
      lastStatus: 'degraded',
      lastResponseTimeMs: 1420,
      lastCheckedAt: now,
    },
  });

  const partnerWebhook = await prisma.monitor.create({
    data: {
      userId: user.id,
      name: 'Partner webhook',
      url: 'https://webhook.example.invalid/events',
      intervalMinutes: 1440,
      method: 'GET',
      timeoutSeconds: 10,
      expectedStatusCodes: '200-299',
      failureThreshold: 3,
      retries: 1,
      followRedirects: false,
      alertEnabled: true,
      paused: false,
      consecutiveFailures: 6,
      lastStatus: 'down',
      lastResponseTimeMs: null,
      lastCheckedAt: now,
    },
  });

  const search = await prisma.monitor.create({
    data: {
      userId: user.id,
      name: 'Search',
      url: 'https://example.com/?service=search',
      intervalMinutes: 1440,
      method: 'GET',
      timeoutSeconds: 10,
      expectedStatusCodes: '200-299',
      failureThreshold: 3,
      retries: 1,
      followRedirects: false,
      alertEnabled: true,
      paused: false,
      consecutiveFailures: 0,
      lastStatus: 'up',
      lastResponseTimeMs: 184,
      lastCheckedAt: now,
    },
  });

  const checkoutChecks = buildChecks({ monitorId: checkout.id, mode: 'healthy' });
  const authChecks = buildChecks({ monitorId: authService.id, mode: 'slow' });
  const webhookChecks = buildChecks({ monitorId: partnerWebhook.id, mode: 'down' });
  const searchChecks = buildChecks({ monitorId: search.id, mode: 'search' });

  await prisma.check.createMany({ data: checkoutChecks });
  await prisma.check.createMany({ data: authChecks });
  await prisma.check.createMany({ data: webhookChecks });
  await prisma.check.createMany({ data: searchChecks });

  // One OPEN incident on Partner webhook
  await prisma.incident.create({
    data: {
      monitorId: partnerWebhook.id,
      startedAt: new Date(now.getTime() - 5 * 60 * 60 * 1000),
      resolvedAt: null,
      initialError: 'Connection refused by remote host.',
    },
  });

  // Resolved historical incidents so the history feels realistic
  await prisma.incident.create({
    data: {
      monitorId: search.id,
      startedAt: new Date(now.getTime() - (5 * 24 + 4) * 60 * 60 * 1000),
      resolvedAt: new Date(now.getTime() - (5 * 24 + 1) * 60 * 60 * 1000),
      initialError: 'Request timed out after 10s',
    },
  });

  await prisma.incident.create({
    data: {
      monitorId: checkout.id,
      startedAt: new Date(now.getTime() - (12 * 24 + 5) * 60 * 60 * 1000),
      resolvedAt: new Date(now.getTime() - (12 * 24 + 3) * 60 * 60 * 1000),
      initialError: 'Unexpected status code 502 (expected 200-299)',
    },
  });

  // Public status page at /status/demo
  await prisma.statusPage.create({
    data: {
      userId: user.id,
      title: 'PulseCheck Demo Services',
      slug: 'demo',
      monitors: {
        create: [
          { monitorId: checkout.id, sortOrder: 0 },
          { monitorId: authService.id, sortOrder: 1 },
          { monitorId: partnerWebhook.id, sortOrder: 2 },
          { monitorId: search.id, sortOrder: 3 },
        ],
      },
    },
  });

  console.log('[Seed] Done!');
  console.log('  Demo user: demo@pulsecheck.dev / Demo12345!');
  console.log('  Monitors:  Checkout API, Auth service (degraded), Partner webhook (down), Search');
  console.log('  Status:    /status/demo');
}

main()
  .catch((err) => {
    console.error('[Seed] Failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
