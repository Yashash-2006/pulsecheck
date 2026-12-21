import './env.js';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prisma } from './db.js';
import { env } from './env.js';
import { startScheduler, stopScheduler } from './lib/checker.js';
import { requireSameOrigin } from './middleware/auth.js';
import { authRouter } from './routes/auth.js';
import { incidentsRouter } from './routes/incidents.js';
import { monitorsRouter } from './routes/monitors.js';
import { publicStatusRouter, statusPagesRouter } from './routes/statusPages.js';

const app = express();

// Minimal security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use('/api', requireSameOrigin);

app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, status: 'healthy', timestamp: new Date().toISOString() });
  } catch {
    res.status(503).json({ ok: false, status: 'database_unavailable' });
  }
});

app.use('/api/auth', authRouter);
app.use('/api/monitors', monitorsRouter);
app.use('/api/incidents', incidentsRouter);
app.use('/api/status-pages', statusPagesRouter);
app.use('/api/public/status', publicStatusRouter);

// Serve built client assets when running in production or after npm run build.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      next();
      return;
    }
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// 404 handler for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Central error handler (friendly messages, no raw stack traces leaked to client)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[PulseCheck Server Error]', err);
  if ((err as { type?: string })?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
});

const server = app.listen(env.port, () => {
  console.log(`[PulseCheck Server] Listening on http://localhost:${env.port}`);
  if (!env.smtpHost) {
    console.log(
      '[PulseCheck Mailer] No SMTP_HOST configured; alert emails will print to this console.'
    );
  }
  startScheduler();
});

const shutdown = async () => {
  stopScheduler();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
};

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
