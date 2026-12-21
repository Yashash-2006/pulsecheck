import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db.js';
import { env } from '../env.js';

export const SESSION_COOKIE_NAME = 'pulsecheck_session';
const SESSION_TTL_DAYS = 14;

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      sessionId?: string;
    }
  }
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  return { token, expiresAt };
}

export function setSessionCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd && env.appUrl.startsWith('https://'),
    path: '/',
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd && env.appUrl.startsWith('https://'),
    path: '/',
  });
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[SESSION_COOKIE_NAME];
    if (!token || typeof token !== 'string') {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }

    const tokenHash = hashSessionToken(token);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: { id: true, email: true, name: true },
        },
      },
    });

    if (!session || session.expiresAt.getTime() <= Date.now()) {
      if (session) {
        await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      }
      clearSessionCookie(res);
      res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
      return;
    }

    req.user = session.user;
    req.sessionId = session.id;
    next();
  } catch (err) {
    next(err);
  }
}

function getAllowedOrigins(req: Request): Set<string> {
  const allowed = new Set<string>();
  const addOrigin = (raw: string | undefined) => {
    if (!raw) return;
    try {
      allowed.add(new URL(raw).origin);
    } catch {
      // ignore invalid URL
    }
  };

  addOrigin(env.appUrl);
  addOrigin(env.serverUrl);

  const host = req.headers.host;
  if (host) {
    const proto = req.secure || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    addOrigin(`${proto}://${host}`);
    if (!env.isProd) {
      addOrigin(`http://${host}`);
      addOrigin(`http://localhost:5173`);
      addOrigin(`http://127.0.0.1:5173`);
      addOrigin(`http://localhost:${env.port}`);
      addOrigin(`http://127.0.0.1:${env.port}`);
    }
  }

  return allowed;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function requireSameOrigin(req: Request, res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  const secFetchSite = req.headers['sec-fetch-site'];
  if (secFetchSite === 'cross-site') {
    res.status(403).json({ error: 'Cross-site requests are not allowed.' });
    return;
  }

  const allowed = getAllowedOrigins(req);
  const originHeader = req.headers.origin;
  if (typeof originHeader === 'string' && originHeader.length > 0) {
    if (!allowed.has(originHeader)) {
      res.status(403).json({ error: 'Request origin is not allowed.' });
      return;
    }
    next();
    return;
  }

  const refererHeader = req.headers.referer;
  if (typeof refererHeader === 'string' && refererHeader.length > 0) {
    try {
      const refOrigin = new URL(refererHeader).origin;
      if (!allowed.has(refOrigin)) {
        res.status(403).json({ error: 'Request referer is not allowed.' });
        return;
      }
      next();
      return;
    } catch {
      res.status(403).json({ error: 'Invalid request referer.' });
      return;
    }
  }

  // Reject cookie-authenticated mutation requests that lack both Origin and Referer.
  if (req.cookies?.[SESSION_COOKIE_NAME]) {
    res.status(403).json({ error: 'Missing Origin header for authenticated request.' });
    return;
  }

  next();
}

// Simple per-IP rate limiter: 10 login attempts per 15 minutes.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export function loginRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = loginAttempts.get(key);

  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    next();
    return;
  }

  if (entry.count >= MAX_ATTEMPTS) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: `Too many sign-in attempts. Please wait ${Math.ceil(retryAfterSec / 60)} minute(s) and try again.`,
    });
    return;
  }

  entry.count += 1;
  next();
}

// Periodically prune stale rate-limit entries.
setInterval(
  () => {
    const now = Date.now();
    for (const [key, entry] of loginAttempts.entries()) {
      if (entry.resetAt <= now) {
        loginAttempts.delete(key);
      }
    }
  },
  5 * 60 * 1000
).unref();
