import { Router } from 'express';
import { prisma } from '../db.js';
import { computeDailyUptimeBuckets, computeUptimePercent } from '../lib/stats.js';
import { statusPageSchema } from '../lib/validation.js';
import { requireAuth } from '../middleware/auth.js';

export const statusPagesRouter = Router();
export const publicStatusRouter = Router();

statusPagesRouter.use(requireAuth);

statusPagesRouter.get('/', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const pages = await prisma.statusPage.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        monitors: {
          orderBy: { sortOrder: 'asc' },
          include: {
            monitor: {
              select: { id: true, name: true, lastStatus: true },
            },
          },
        },
      },
    });

    res.json({
      statusPages: pages.map((p) => ({
        id: p.id,
        title: p.title,
        slug: p.slug,
        createdAt: p.createdAt,
        monitors: p.monitors.map((pm) => pm.monitor),
      })),
    });
  } catch (err) {
    next(err);
  }
});

statusPagesRouter.post('/', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const parsed = statusPageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Please check the status page fields.',
      });
      return;
    }

    const existingSlug = await prisma.statusPage.findUnique({ where: { slug: parsed.data.slug } });
    if (existingSlug) {
      res.status(409).json({ error: 'That URL slug is already taken. Please choose another.' });
      return;
    }

    // Verify all selected monitors belong to the authenticated user.
    const uniqueIds = Array.from(new Set(parsed.data.monitorIds));
    const ownedMonitors = await prisma.monitor.findMany({
      where: { id: { in: uniqueIds }, userId },
      select: { id: true },
    });

    if (ownedMonitors.length !== uniqueIds.length) {
      res.status(400).json({ error: 'One or more selected monitors could not be found.' });
      return;
    }

    const created = await prisma.statusPage.create({
      data: {
        userId,
        title: parsed.data.title,
        slug: parsed.data.slug,
        monitors: {
          create: uniqueIds.map((monitorId, idx) => ({
            monitorId,
            sortOrder: idx,
          })),
        },
      },
      include: {
        monitors: {
          orderBy: { sortOrder: 'asc' },
          include: {
            monitor: { select: { id: true, name: true, lastStatus: true } },
          },
        },
      },
    });

    res.status(201).json({
      statusPage: {
        id: created.id,
        title: created.title,
        slug: created.slug,
        createdAt: created.createdAt,
        monitors: created.monitors.map((pm) => pm.monitor),
      },
    });
  } catch (err) {
    next(err);
  }
});

statusPagesRouter.put('/:id', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const existing = await prisma.statusPage.findFirst({
      where: { id: req.params.id, userId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Status page not found.' });
      return;
    }

    const parsed = statusPageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Please check the status page fields.',
      });
      return;
    }

    if (parsed.data.slug !== existing.slug) {
      const slugTaken = await prisma.statusPage.findUnique({ where: { slug: parsed.data.slug } });
      if (slugTaken) {
        res.status(409).json({ error: 'That URL slug is already taken. Please choose another.' });
        return;
      }
    }

    const uniqueIds = Array.from(new Set(parsed.data.monitorIds));
    const ownedMonitors = await prisma.monitor.findMany({
      where: { id: { in: uniqueIds }, userId },
      select: { id: true },
    });
    if (ownedMonitors.length !== uniqueIds.length) {
      res.status(400).json({ error: 'One or more selected monitors could not be found.' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.statusPageMonitor.deleteMany({ where: { statusPageId: existing.id } });
      return tx.statusPage.update({
        where: { id: existing.id },
        data: {
          title: parsed.data.title,
          slug: parsed.data.slug,
          monitors: {
            create: uniqueIds.map((monitorId, idx) => ({
              monitorId,
              sortOrder: idx,
            })),
          },
        },
        include: {
          monitors: {
            orderBy: { sortOrder: 'asc' },
            include: {
              monitor: { select: { id: true, name: true, lastStatus: true } },
            },
          },
        },
      });
    });

    res.json({
      statusPage: {
        id: updated.id,
        title: updated.title,
        slug: updated.slug,
        createdAt: updated.createdAt,
        monitors: updated.monitors.map((pm) => pm.monitor),
      },
    });
  } catch (err) {
    next(err);
  }
});

statusPagesRouter.delete('/:id', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const existing = await prisma.statusPage.findFirst({
      where: { id: req.params.id, userId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Status page not found.' });
      return;
    }
    await prisma.statusPage.delete({ where: { id: existing.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Public endpoint — NEVER returns private details such as URLs, emails, or internal IDs.
publicStatusRouter.get('/:slug', async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '')
      .trim()
      .toLowerCase();
    const page = await prisma.statusPage.findUnique({
      where: { slug },
      include: {
        monitors: {
          orderBy: { sortOrder: 'asc' },
          include: {
            monitor: {
              select: {
                id: true,
                name: true,
                lastStatus: true,
                paused: true,
                lastCheckedAt: true,
              },
            },
          },
        },
      },
    });

    if (!page) {
      res.status(404).json({ error: 'Status page not found.' });
      return;
    }

    const now = new Date();
    const since90d = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    const monitorIds = page.monitors.map((pm) => pm.monitor.id);

    const [checks, incidents] = monitorIds.length
      ? await Promise.all([
          prisma.check.findMany({
            where: {
              monitorId: { in: monitorIds },
              checkedAt: { gte: since90d },
            },
            select: {
              monitorId: true,
              checkedAt: true,
              isUp: true,
              isDegraded: true,
            },
          }),
          prisma.incident.findMany({
            where: { monitorId: { in: monitorIds } },
            orderBy: { startedAt: 'desc' },
            take: 30,
            select: {
              id: true,
              monitorId: true,
              startedAt: true,
              resolvedAt: true,
              monitor: { select: { name: true } },
            },
          }),
        ])
      : [[], []];

    const checksByMonitor = new Map<string, typeof checks>();
    for (const c of checks) {
      const list = checksByMonitor.get(c.monitorId) ?? [];
      list.push(c);
      checksByMonitor.set(c.monitorId, list);
    }

    const publicMonitors = page.monitors.map((pm, index) => {
      const m = pm.monitor;
      const mChecks = checksByMonitor.get(m.id) ?? [];
      const daily = computeDailyUptimeBuckets(mChecks, 90, now);
      return {
        key: `svc-${index + 1}`,
        name: m.name,
        status: m.paused ? 'paused' : m.lastStatus,
        uptime90d: computeUptimePercent(mChecks),
        days: daily,
      };
    });

    const hasProblems = publicMonitors.some((m) => m.status === 'down' || m.status === 'degraded');

    res.json({
      title: page.title,
      slug: page.slug,
      updatedAt: now.toISOString(),
      overallStatus: hasProblems ? 'degraded' : 'operational',
      overallMessage: hasProblems ? 'Some systems have problems' : 'All systems operational',
      monitors: publicMonitors,
      incidents: incidents.map((inc) => ({
        id: inc.id,
        serviceName: inc.monitor.name,
        startedAt: inc.startedAt,
        resolvedAt: inc.resolvedAt,
        isOpen: inc.resolvedAt === null,
        durationSeconds: inc.resolvedAt
          ? Math.max(0, Math.round((inc.resolvedAt.getTime() - inc.startedAt.getTime()) / 1000))
          : null,
      })),
    });
  } catch (err) {
    next(err);
  }
});
