export interface StatusRange {
  min: number;
  max: number;
}

export function parseExpectedStatusCodes(spec: string): StatusRange[] | null {
  const cleaned = spec.trim();
  if (!cleaned) return null;
  const parts = cleaned
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;

  const ranges: StatusRange[] = [];
  for (const part of parts) {
    const singleMatch = /^(\d{3})$/.exec(part);
    if (singleMatch) {
      const code = Number(singleMatch[1]);
      if (code < 100 || code > 599) return null;
      ranges.push({ min: code, max: code });
      continue;
    }

    const rangeMatch = /^(\d{3})\s*-\s*(\d{3})$/.exec(part);
    if (rangeMatch) {
      const min = Number(rangeMatch[1]);
      const max = Number(rangeMatch[2]);
      if (min < 100 || max > 599 || min > max) return null;
      ranges.push({ min, max });
      continue;
    }

    return null;
  }

  return ranges;
}

export function isStatusCodeExpected(statusCode: number, spec: string): boolean {
  const ranges = parseExpectedStatusCodes(spec);
  if (!ranges) return false;
  return ranges.some((r) => statusCode >= r.min && statusCode <= r.max);
}

/**
 * Nearest-rank percentile method.
 * Sorts values ascending and picks index ceil((p/100) * n) - 1.
 * Returns null if there are no values (never invents numbers).
 */
export function computePercentileNearestRank(values: number[], percentile: number): number | null {
  const valid = values.filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);
  if (valid.length === 0) return null;
  const sorted = [...valid].sort((a, b) => a - b);
  const rank = Math.ceil((percentile / 100) * sorted.length);
  const index = Math.min(Math.max(rank - 1, 0), sorted.length - 1);
  return Math.round(sorted[index]);
}

/**
 * Uptime percentage = successful checks / total checks * 100.
 * Returns null when totalChecks === 0 ("no data", never 100%).
 */
export function computeUptimePercent(checks: Array<{ isUp: boolean }>): number | null {
  if (checks.length === 0) return null;
  const upCount = checks.filter((c) => c.isUp).length;
  return Math.round((upCount / checks.length) * 10000) / 100;
}

export interface ResponseTimeStats {
  avgMs: number | null;
  p50Ms: number | null;
  p95Ms: number | null;
  sampleCount: number;
}

export function computeResponseTimeStats(
  checks: Array<{ isUp: boolean; responseTimeMs: number | null }>
): ResponseTimeStats {
  const successfulTimes = checks
    .filter(
      (c) => c.isUp && typeof c.responseTimeMs === 'number' && Number.isFinite(c.responseTimeMs)
    )
    .map((c) => c.responseTimeMs as number);

  if (successfulTimes.length === 0) {
    return {
      avgMs: null,
      p50Ms: null,
      p95Ms: null,
      sampleCount: 0,
    };
  }

  const sum = successfulTimes.reduce((acc, v) => acc + v, 0);
  return {
    avgMs: Math.round(sum / successfulTimes.length),
    p50Ms: computePercentileNearestRank(successfulTimes, 50),
    p95Ms: computePercentileNearestRank(successfulTimes, 95),
    sampleCount: successfulTimes.length,
  };
}

export type IncidentTransition =
  | { action: 'none'; nextConsecutiveFailures: number }
  | { action: 'open'; nextConsecutiveFailures: number }
  | { action: 'close'; nextConsecutiveFailures: number };

/**
 * Pure incident state transition function for easy unit testing.
 * - Opens ONE incident when consecutive failures reach threshold and none is open.
 * - Never opens a second incident while one is already open.
 * - Closes the open incident when a check passes again.
 */
export function evaluateIncidentTransition(params: {
  isUp: boolean;
  previousConsecutiveFailures: number;
  failureThreshold: number;
  hasOpenIncident: boolean;
}): IncidentTransition {
  const { isUp, previousConsecutiveFailures, failureThreshold, hasOpenIncident } = params;

  if (isUp) {
    return {
      action: hasOpenIncident ? 'close' : 'none',
      nextConsecutiveFailures: 0,
    };
  }

  const nextFailures = previousConsecutiveFailures + 1;
  if (!hasOpenIncident && nextFailures >= failureThreshold) {
    return {
      action: 'open',
      nextConsecutiveFailures: nextFailures,
    };
  }

  return {
    action: 'none',
    nextConsecutiveFailures: nextFailures,
  };
}

export interface DailyBucket {
  date: string; // YYYY-MM-DD (UTC)
  status: 'up' | 'degraded' | 'down' | 'nodata';
  totalChecks: number;
  upChecks: number;
  degradedChecks: number;
  downChecks: number;
  uptimePercent: number | null;
}

export function computeDailyUptimeBuckets(
  checks: Array<{ checkedAt: Date; isUp: boolean; isDegraded: boolean }>,
  days = 90,
  now = new Date()
): DailyBucket[] {
  const buckets = new Map<string, { total: number; up: number; degraded: number; down: number }>();

  const toDayKey = (d: Date): string => d.toISOString().slice(0, 10);

  const dayKeys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    d.setUTCDate(d.getUTCDate() - i);
    const key = toDayKey(d);
    dayKeys.push(key);
    buckets.set(key, { total: 0, up: 0, degraded: 0, down: 0 });
  }

  for (const c of checks) {
    const key = toDayKey(c.checkedAt);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    bucket.total += 1;
    if (c.isUp) {
      bucket.up += 1;
      if (c.isDegraded) bucket.degraded += 1;
    } else {
      bucket.down += 1;
    }
  }

  return dayKeys.map((date) => {
    const b = buckets.get(date)!;
    if (b.total === 0) {
      return {
        date,
        status: 'nodata',
        totalChecks: 0,
        upChecks: 0,
        degradedChecks: 0,
        downChecks: 0,
        uptimePercent: null,
      };
    }
    const uptimePercent = Math.round((b.up / b.total) * 10000) / 100;
    let status: DailyBucket['status'] = 'up';
    if (b.down > 0 && uptimePercent < 98) {
      status = 'down';
    } else if (b.down > 0 || b.degraded / b.total >= 0.25) {
      status = 'degraded';
    }
    return {
      date,
      status,
      totalChecks: b.total,
      upChecks: b.up,
      degradedChecks: b.degraded,
      downChecks: b.down,
      uptimePercent,
    };
  });
}
