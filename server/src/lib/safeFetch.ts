import http from 'node:http';
import https from 'node:https';
import { performance } from 'node:perf_hooks';
import { resolveAndValidateTarget, UnsafeUrlError, type ValidatedTarget } from './ipSafety.js';

export interface SafeFetchOptions {
  url: string;
  method: 'GET' | 'HEAD';
  timeoutMs: number;
  followRedirects: boolean;
  maxRedirects?: number;
}

export interface SafeFetchResult {
  statusCode: number | null;
  responseTimeMs: number;
  error: string | null;
  finalUrl: string;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const DEFAULT_MAX_REDIRECTS = 5;

function performSingleRequest(
  target: ValidatedTarget,
  method: 'GET' | 'HEAD',
  timeoutMs: number
): Promise<{ statusCode: number; location: string | null; elapsedMs: number }> {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    let settled = false;

    const finishResolve = (statusCode: number, location: string | null) => {
      if (settled) return;
      settled = true;
      resolve({
        statusCode,
        location,
        elapsedMs: Math.max(0, Math.round(performance.now() - start)),
      });
    };

    const finishReject = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const pathWithQuery = `${target.url.pathname || '/'}${target.url.search || ''}`;
    const isHttps = target.url.protocol === 'https:';

    // Fixed minimal headers only — no cookies, no auth, no request body.
    const headers: http.OutgoingHttpHeaders = {
      Host: target.url.host,
      'User-Agent': 'PulseCheck/1.0 (+https://pulsecheck.dev)',
      Accept: '*/*',
      Connection: 'close',
    };

    // Pin DNS lookup callback to the exact IP that passed safety validation
    // so Node never performs a second DNS lookup (defeats DNS rebinding).
    const pinnedLookup = (
      _hostname: string,
      _options: unknown,
      callback: (err: NodeJS.ErrnoException | null, address: string, family: number) => void
    ) => {
      callback(null, target.ip, target.family);
    };

    const commonOptions: http.RequestOptions = {
      host: target.ip,
      port: target.port,
      method,
      path: pathWithQuery,
      headers,
      agent: false,
      timeout: timeoutMs,
      lookup: pinnedLookup as http.RequestOptions['lookup'],
    };

    const req = isHttps
      ? https.request({
          ...commonOptions,
          servername: target.hostname, // Ensures TLS SNI and cert hostname check use the real domain.
        })
      : http.request(commonOptions);

    const timer = setTimeout(() => {
      req.destroy(new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);

    req.on('timeout', () => {
      clearTimeout(timer);
      req.destroy(new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s`));
    });

    req.on('response', (res) => {
      clearTimeout(timer);
      const statusCode = res.statusCode ?? 0;
      const rawLocation = res.headers.location;
      const location = Array.isArray(rawLocation)
        ? (rawLocation[0] ?? null)
        : (rawLocation ?? null);

      // Never read the response body: immediately discard/destroy the stream.
      res.destroy();
      req.destroy();
      finishResolve(statusCode, location);
    });

    req.on('error', (err) => {
      clearTimeout(timer);
      finishReject(err);
    });

    req.end();
  });
}

function toFriendlyNetworkError(err: unknown): string {
  if (err instanceof UnsafeUrlError) {
    return err.message;
  }
  const msg = err instanceof Error ? err.message : String(err);
  const code = (err as NodeJS.ErrnoException)?.code;
  if (
    msg.toLowerCase().includes('timed out') ||
    code === 'ETIMEDOUT' ||
    code === 'ESOCKETTIMEDOUT'
  ) {
    return msg.toLowerCase().includes('timed out') ? msg : 'Connection timed out.';
  }
  if (code === 'ECONNREFUSED') return 'Connection refused by remote host.';
  if (code === 'ECONNRESET') return 'Connection reset by remote host.';
  if (code === 'EHOSTUNREACH' || code === 'ENETUNREACH') return 'Host is unreachable.';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'Could not resolve hostname.';
  if (code === 'CERT_HAS_EXPIRED') return 'TLS certificate has expired.';
  if (code === 'ERR_TLS_CERT_ALTNAME_INVALID') return 'TLS certificate hostname mismatch.';
  if (code === 'DEPTH_ZERO_SELF_SIGNED_CERT' || code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE') {
    return 'TLS certificate could not be verified.';
  }
  return msg.slice(0, 240) || 'Request failed.';
}

export async function safeFetchCheck(options: SafeFetchOptions): Promise<SafeFetchResult> {
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  let currentUrl = options.url;
  let currentMethod: 'GET' | 'HEAD' = options.method;
  let redirectsFollowed = 0;
  let totalElapsedMs = 0;

  while (true) {
    let target: ValidatedTarget;
    try {
      target = await resolveAndValidateTarget(currentUrl);
    } catch (err) {
      return {
        statusCode: null,
        responseTimeMs: totalElapsedMs,
        error: toFriendlyNetworkError(err),
        finalUrl: currentUrl,
      };
    }

    const remainingTimeout = Math.max(500, options.timeoutMs - totalElapsedMs);
    let response: { statusCode: number; location: string | null; elapsedMs: number };
    try {
      response = await performSingleRequest(target, currentMethod, remainingTimeout);
    } catch (err) {
      return {
        statusCode: null,
        responseTimeMs: totalElapsedMs,
        error: toFriendlyNetworkError(err),
        finalUrl: currentUrl,
      };
    }

    totalElapsedMs += response.elapsedMs;

    if (
      options.followRedirects &&
      REDIRECT_STATUSES.has(response.statusCode) &&
      response.location
    ) {
      if (redirectsFollowed >= maxRedirects) {
        return {
          statusCode: response.statusCode,
          responseTimeMs: totalElapsedMs,
          error: `Too many redirects (maximum ${maxRedirects}).`,
          finalUrl: currentUrl,
        };
      }

      let nextUrl: string;
      try {
        nextUrl = new URL(response.location, currentUrl).toString();
      } catch {
        return {
          statusCode: response.statusCode,
          responseTimeMs: totalElapsedMs,
          error: 'Redirect response contained an invalid Location header.',
          finalUrl: currentUrl,
        };
      }

      redirectsFollowed += 1;
      currentUrl = nextUrl;
      if (response.statusCode === 303) {
        currentMethod = 'GET';
      }
      continue;
    }

    return {
      statusCode: response.statusCode,
      responseTimeMs: totalElapsedMs,
      error: null,
      finalUrl: currentUrl,
    };
  }
}
