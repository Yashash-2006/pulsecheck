import { Router } from 'express';
import { prisma } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

export const incidentsRouter = Router();
incidentsRouter.use(requireAuth);

incidentsRouter.get('/', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const statusFilter = String(req.query.status || 'all').toLowerCase();

    const whereClause =
      statusFilter === 'open'
        ? { monitor: { userId }, resolvedAt: null }
        : statusFilter === 'resolved'
          ? { monitor: { userId }, resolvedAt: { not: null } }
          : { monitor: { userId } };

    const incidents = await prisma.incident.findMany({
      where: whereClause,
      orderBy: { startedAt: 'desc' },
      take: 200,
      include: {
        monitor: {
          select: { id: true, name: true, url: true },
        },
      },
    });

    res.json({
      incidents: incidents.map((inc) => ({
        id: inc.id,
        monitorId: inc.monitor.id,
        monitorName: inc.monitor.name,
        monitorUrl: inc.monitor.url,
        startedAt: inc.startedAt,
        resolvedAt: inc.resolvedAt,
        initialError: inc.initialError,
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
