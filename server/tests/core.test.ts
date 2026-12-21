import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getBlockedIpReason,
  isBlockedIp,
  parseAndValidateUrlSyntax,
  UnsafeUrlError,
} from '../src/lib/ipSafety.js';
import {
  computePercentileNearestRank,
  computeResponseTimeStats,
  computeUptimePercent,
  evaluateIncidentTransition,
  isStatusCodeExpected,
} from '../src/lib/stats.js';

describe('Percentile math (nearest-rank)', () => {
  it('returns null when there are no values', () => {
    assert.equal(computePercentileNearestRank([], 50), null);
    assert.equal(computePercentileNearestRank([], 95), null);
  });

  it('computes P50 and P95 using nearest-rank method', () => {
    const samples = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    // n = 10: ceil(0.5*10)-1 = 4 -> 50; ceil(0.95*10)-1 = 9 -> 100
    assert.equal(computePercentileNearestRank(samples, 50), 50);
    assert.equal(computePercentileNearestRank(samples, 95), 100);

    const twenty = Array.from({ length: 20 }, (_, i) => (i + 1) * 10);
    // n = 20: ceil(0.5*20)-1 = 9 -> 100; ceil(0.95*20)-1 = 18 -> 190
    assert.equal(computePercentileNearestRank(twenty, 50), 100);
    assert.equal(computePercentileNearestRank(twenty, 95), 190);
  });

  it('only uses successful checks in computeResponseTimeStats', () => {
    const stats = computeResponseTimeStats([
      { isUp: true, responseTimeMs: 100 },
      { isUp: false, responseTimeMs: 9999 },
      { isUp: true, responseTimeMs: 200 },
      { isUp: true, responseTimeMs: 300 },
    ]);
    assert.equal(stats.avgMs, 200);
    assert.equal(stats.p50Ms, 200);
    assert.equal(stats.p95Ms, 300);
    assert.equal(stats.sampleCount, 3);
  });
});

describe('Uptime math', () => {
  it('returns null when there are no checks (never invents 100%)', () => {
    assert.equal(computeUptimePercent([]), null);
  });

  it('computes accurate percentage from successful vs total checks', () => {
    assert.equal(computeUptimePercent([{ isUp: true }, { isUp: true }]), 100);
    assert.equal(computeUptimePercent([{ isUp: false }, { isUp: false }]), 0);
    assert.equal(
      computeUptimePercent([{ isUp: true }, { isUp: true }, { isUp: true }, { isUp: false }]),
      75
    );
  });

  it('matches expected status code ranges', () => {
    assert.equal(isStatusCodeExpected(200, '200-299'), true);
    assert.equal(isStatusCodeExpected(204, '200-299'), true);
    assert.equal(isStatusCodeExpected(301, '200-299'), false);
    assert.equal(isStatusCodeExpected(302, '200, 301-302'), true);
    assert.equal(isStatusCodeExpected(500, '200-299'), false);
  });
});

describe('Incident open/close logic', () => {
  it('does not open an incident before reaching the threshold', () => {
    const t1 = evaluateIncidentTransition({
      isUp: false,
      previousConsecutiveFailures: 0,
      failureThreshold: 3,
      hasOpenIncident: false,
    });
    assert.deepEqual(t1, { action: 'none', nextConsecutiveFailures: 1 });

    const t2 = evaluateIncidentTransition({
      isUp: false,
      previousConsecutiveFailures: 1,
      failureThreshold: 3,
      hasOpenIncident: false,
    });
    assert.deepEqual(t2, { action: 'none', nextConsecutiveFailures: 2 });
  });

  it('opens exactly one incident on threshold and never opens a second', () => {
    const open = evaluateIncidentTransition({
      isUp: false,
      previousConsecutiveFailures: 2,
      failureThreshold: 3,
      hasOpenIncident: false,
    });
    assert.deepEqual(open, { action: 'open', nextConsecutiveFailures: 3 });

    const stayOpen = evaluateIncidentTransition({
      isUp: false,
      previousConsecutiveFailures: 3,
      failureThreshold: 3,
      hasOpenIncident: true,
    });
    assert.deepEqual(stayOpen, { action: 'none', nextConsecutiveFailures: 4 });
  });

  it('closes an open incident and resets failure count on recovery', () => {
    const close = evaluateIncidentTransition({
      isUp: true,
      previousConsecutiveFailures: 5,
      failureThreshold: 3,
      hasOpenIncident: true,
    });
    assert.deepEqual(close, { action: 'close', nextConsecutiveFailures: 0 });

    const stillUp = evaluateIncidentTransition({
      isUp: true,
      previousConsecutiveFailures: 0,
      failureThreshold: 3,
      hasOpenIncident: false,
    });
    assert.deepEqual(stillUp, { action: 'none', nextConsecutiveFailures: 0 });
  });
});

describe('SSRF blocked-address checks', () => {
  it('blocks private, loopback, link-local, CGNAT, multicast, and reserved IPv4 addresses', () => {
    const blockedV4 = [
      '0.0.0.0',
      '10.0.0.1',
      '10.255.255.254',
      '100.64.0.1',
      '100.127.255.254',
      '127.0.0.1',
      '127.0.0.53',
      '169.254.169.254',
      '172.16.0.1',
      '172.31.255.254',
      '192.0.2.1',
      '192.168.0.1',
      '192.168.1.100',
      '198.18.0.1',
      '224.0.0.1',
      '240.0.0.1',
      '255.255.255.255',
    ];
    for (const ip of blockedV4) {
      assert.equal(isBlockedIp(ip), true, `Expected ${ip} to be blocked`);
    }
  });

  it('blocks restricted IPv6 and IPv4-mapped IPv6 addresses', () => {
    const blockedV6 = [
      '::',
      '::1',
      'fc00::1',
      'fd12:3456:789a::1',
      'fe80::1',
      'ff02::1',
      '::ffff:127.0.0.1',
      '::ffff:169.254.169.254',
      '::ffff:10.0.0.5',
      '2001:db8::1',
      '64:ff9b::1',
    ];
    for (const ip of blockedV6) {
      assert.equal(isBlockedIp(ip), true, `Expected ${ip} to be blocked`);
    }
  });

  it('allows public IPv4 and IPv6 addresses', () => {
    const publicIps = [
      '93.184.216.34',
      '1.1.1.1',
      '8.8.8.8',
      '172.15.255.255',
      '172.32.0.1',
      '100.63.255.255',
      '2606:2800:220:1:248:1893:25c8:1946',
    ];
    for (const ip of publicIps) {
      assert.equal(getBlockedIpReason(ip), null, `Expected ${ip} to be allowed`);
    }
  });

  it('rejects non-http protocols, credentials in URLs, and localhost hostnames', () => {
    assert.throws(() => parseAndValidateUrlSyntax('ftp://example.com'), UnsafeUrlError);
    assert.throws(() => parseAndValidateUrlSyntax('file:///etc/passwd'), UnsafeUrlError);
    assert.throws(() => parseAndValidateUrlSyntax('https://user:pass@example.com'), UnsafeUrlError);
    assert.throws(() => parseAndValidateUrlSyntax('http://localhost:3000'), UnsafeUrlError);
    assert.throws(() => parseAndValidateUrlSyntax('http://api.internal/health'), UnsafeUrlError);
    assert.throws(() => parseAndValidateUrlSyntax('http://2130706433/'), UnsafeUrlError);
    assert.doesNotThrow(() => parseAndValidateUrlSyntax('https://example.com/health'));
  });
});
