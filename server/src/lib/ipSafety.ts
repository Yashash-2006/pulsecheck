import dns from 'node:dns/promises';
import net from 'node:net';

export interface ValidatedTarget {
  url: URL;
  hostname: string;
  port: number;
  ip: string;
  family: 4 | 6;
}

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeUrlError';
  }
}

function parseIpv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith('0')) return null;
    const num = Number(part);
    if (num < 0 || num > 255) return null;
    value = (value << 8) | num;
  }
  return value >>> 0;
}

function isInIpv4Cidr(ipInt: number, baseIp: string, prefixLen: number): boolean {
  const baseInt = parseIpv4ToInt(baseIp);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (0xffffffff << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

const BLOCKED_IPV4_CIDRS: Array<[string, number, string]> = [
  ['0.0.0.0', 8, 'unspecified/current network'],
  ['10.0.0.0', 8, 'private network (RFC 1918)'],
  ['100.64.0.0', 10, 'shared address space (CGNAT)'],
  ['127.0.0.0', 8, 'loopback/localhost'],
  ['169.254.0.0', 16, 'link-local / cloud metadata'],
  ['172.16.0.0', 12, 'private network (RFC 1918)'],
  ['192.0.0.0', 24, 'IETF protocol assignments'],
  ['192.0.2.0', 24, 'documentation (TEST-NET-1)'],
  ['192.88.99.0', 24, '6to4 relay anycast (deprecated)'],
  ['192.168.0.0', 16, 'private network (RFC 1918)'],
  ['198.18.0.0', 15, 'benchmarking'],
  ['198.51.100.0', 24, 'documentation (TEST-NET-2)'],
  ['203.0.113.0', 24, 'documentation (TEST-NET-3)'],
  ['224.0.0.0', 4, 'multicast'],
  ['240.0.0.0', 4, 'reserved'],
  ['255.255.255.255', 32, 'broadcast'],
];

function expandIpv6ToHextets(rawIp: string): number[] | null {
  // Remove zone ID if present (e.g. fe80::1%eth0)
  const ip = rawIp.split('%')[0].toLowerCase();
  if (!ip) return null;

  const halves = ip.split('::');
  if (halves.length > 2) return null;

  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const tokens = side.split(':');
    const out: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.includes('.')) {
        if (i !== tokens.length - 1) return null;
        const v4 = parseIpv4ToInt(tok);
        if (v4 === null) return null;
        out.push((v4 >>> 16) & 0xffff, v4 & 0xffff);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
        out.push(parseInt(tok, 16));
      }
    }
    return out;
  };

  if (halves.length === 1) {
    const groups = parseSide(halves[0]);
    if (!groups || groups.length !== 8) return null;
    return groups;
  }

  const left = parseSide(halves[0]);
  const right = parseSide(halves[1]);
  if (!left || !right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

function hextetsToIpv4Int(hi: number, lo: number): number {
  return (((hi & 0xffff) << 16) | (lo & 0xffff)) >>> 0;
}

export function getBlockedIpReason(rawIp: string): string | null {
  const cleaned = rawIp.trim().replace(/^\[|\]$/g, '');
  const zoneFree = cleaned.split('%')[0];

  if (cleaned.includes('%')) {
    return 'IPv6 zone-scoped address';
  }

  const family = net.isIP(zoneFree);
  if (family === 4) {
    const ipInt = parseIpv4ToInt(zoneFree);
    if (ipInt === null) return 'invalid IPv4 address';
    for (const [base, prefix, reason] of BLOCKED_IPV4_CIDRS) {
      if (isInIpv4Cidr(ipInt, base, prefix)) {
        return reason;
      }
    }
    return null;
  }

  if (family === 6) {
    const h = expandIpv6ToHextets(zoneFree);
    if (!h) return 'invalid IPv6 address';

    // :: (unspecified)
    if (h.every((x) => x === 0)) {
      return 'unspecified IPv6 address (::)';
    }
    // ::1 (loopback)
    if (h.slice(0, 7).every((x) => x === 0) && h[7] === 1) {
      return 'loopback/localhost (::1)';
    }
    // ::/96 (IPv4-compatible, deprecated)
    if (h.slice(0, 6).every((x) => x === 0)) {
      return 'IPv4-compatible reserved IPv6 address';
    }
    // ::ffff:0:0/96 (IPv4-mapped IPv6) -> inspect embedded IPv4
    if (h.slice(0, 5).every((x) => x === 0) && h[5] === 0xffff) {
      const v4Int = hextetsToIpv4Int(h[6], h[7]);
      const v4Str = `${(v4Int >>> 24) & 255}.${(v4Int >>> 16) & 255}.${(v4Int >>> 8) & 255}.${v4Int & 255}`;
      return getBlockedIpReason(v4Str) ? `IPv4-mapped ${getBlockedIpReason(v4Str)}` : null;
    }
    // ::ffff:0:0:0/96 (IPv4-translated)
    if (h.slice(0, 4).every((x) => x === 0) && h[4] === 0xffff && h[5] === 0) {
      return 'IPv4-translated reserved IPv6 address';
    }
    // 64:ff9b::/96 and 64:ff9b:1::/48 (NAT64)
    if (h[0] === 0x0064 && h[1] === 0xff9b && (h[2] === 1 || h.slice(2, 6).every((x) => x === 0))) {
      return 'NAT64 reserved IPv6 address';
    }
    // 100::/64 (discard-only)
    if (h[0] === 0x0100 && h.slice(1, 4).every((x) => x === 0)) {
      return 'discard-only IPv6 address';
    }
    // 2001:db8::/32 (documentation)
    if (h[0] === 0x2001 && h[1] === 0x0db8) {
      return 'documentation IPv6 address';
    }
    // 2001:0::/32 (Teredo)
    if (h[0] === 0x2001 && h[1] === 0x0000) {
      return 'Teredo tunneling IPv6 address';
    }
    // 2002::/16 (6to4)
    if (h[0] === 0x2002) {
      return '6to4 reserved IPv6 address';
    }
    // fc00::/7 (unique local address / private IPv6)
    if ((h[0] & 0xfe00) === 0xfc00) {
      return 'private IPv6 address (ULA fc00::/7)';
    }
    // fe80::/10 (link-local)
    if ((h[0] & 0xffc0) === 0xfe80) {
      return 'link-local IPv6 address (fe80::/10)';
    }
    // fec0::/10 (site-local, deprecated)
    if ((h[0] & 0xffc0) === 0xfec0) {
      return 'site-local reserved IPv6 address';
    }
    // ff00::/8 (multicast)
    if ((h[0] & 0xff00) === 0xff00) {
      return 'multicast IPv6 address (ff00::/8)';
    }

    return null;
  }

  return 'invalid IP address';
}

export function isBlockedIp(rawIp: string): boolean {
  return getBlockedIpReason(rawIp) !== null;
}

export function parseAndValidateUrlSyntax(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new UnsafeUrlError('Please enter a valid URL starting with http:// or https://.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new UnsafeUrlError('Only http:// and https:// URLs are allowed.');
  }

  if (parsed.username !== '' || parsed.password !== '') {
    throw new UnsafeUrlError('URLs containing a username or password are not allowed.');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!hostname) {
    throw new UnsafeUrlError('URL must include a valid hostname.');
  }

  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new UnsafeUrlError(
      'This address is blocked for security: localhost and local network addresses are not allowed.'
    );
  }

  // Handle integer/hex/octal obfuscated IPv4 hostnames cleanly (e.g. 2130706433, 0x7f000001)
  if (/^\d+$/.test(hostname) || /^0x[0-9a-f]+$/i.test(hostname)) {
    throw new UnsafeUrlError(
      'This address is blocked for security: numeric IP encodings are not allowed.'
    );
  }

  // Reject blocked literal IP addresses (including WHATWG-normalized forms like http://2130706433 -> 127.0.0.1)
  const literalFamily = net.isIP(hostname);
  if (literalFamily === 4 || literalFamily === 6) {
    const reason = getBlockedIpReason(hostname);
    if (reason) {
      throw new UnsafeUrlError(
        `This address is blocked for security (${reason}). Only public HTTP/HTTPS addresses are allowed.`
      );
    }
  }

  return parsed;
}

export async function resolveAndValidateTarget(rawUrl: string): Promise<ValidatedTarget> {
  const url = parseAndValidateUrlSyntax(rawUrl);
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const port = url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80;

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new UnsafeUrlError('Invalid port number in URL.');
  }

  const literalFamily = net.isIP(hostname);
  if (literalFamily === 4 || literalFamily === 6) {
    const reason = getBlockedIpReason(hostname);
    if (reason) {
      throw new UnsafeUrlError(
        `This address is blocked for security (${reason}). Only public HTTP/HTTPS addresses are allowed.`
      );
    }
    return {
      url,
      hostname,
      port,
      ip: hostname,
      family: literalFamily,
    };
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new UnsafeUrlError(`Could not resolve hostname "${hostname}". Please check the URL.`);
  }

  if (!addresses || addresses.length === 0) {
    throw new UnsafeUrlError(`Hostname "${hostname}" did not resolve to any IP address.`);
  }

  // Every resolved address must be safe — reject if any record points to a blocked range.
  for (const entry of addresses) {
    const reason = getBlockedIpReason(entry.address);
    if (reason) {
      throw new UnsafeUrlError(
        `This address is blocked for security: "${hostname}" resolves to a restricted address (${reason}).`
      );
    }
  }

  // Prefer IPv4 when available for broader Windows/network compatibility.
  const chosen = addresses.find((a) => a.family === 4) ?? addresses[0];
  return {
    url,
    hostname,
    port,
    ip: chosen.address,
    family: chosen.family === 6 ? 6 : 4,
  };
}
