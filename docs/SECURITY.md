# Security Model

PulseCheck makes outbound HTTP requests based on user-supplied URLs. This document explains the main threats in plain English and how PulseCheck blocks each one.

## Threat Model

| What an attacker could try | How PulseCheck blocks it |
| --- | --- |
| **Access internal services or cloud metadata** (e.g. `http://localhost:3000`, `http://127.0.0.1`, `http://169.254.169.254/latest/meta-data/`) | URL syntax and DNS results are checked before connecting. Private, loopback, link-local, CGNAT, multicast, documentation, NAT64, Teredo, 6to4, and reserved IPv4/IPv6 ranges are rejected, along with IPv4-mapped IPv6 addresses like `::ffff:127.0.0.1`. |
| **DNS rebinding** (returning a public IP during validation and a private IP during the real request) | PulseCheck pins Node's DNS `lookup` callback to the exact IP address that passed validation so no second DNS lookup happens. TLS SNI (`servername`) still uses the real domain for certificate validation. |
| **Redirect SSRF** (pointing to a public URL that redirects to `http://169.254.169.254`) | Redirects are **off by default**. If a user enables redirects, every hop is re-validated through the exact same URL and IP checks, up to a maximum of 5 hops. |
| **Non-HTTP protocols or URL credential tricks** (e.g. `file:///etc/passwd`, `https://user:pass@host`) | Only `http:` and `https:` protocols are accepted. Any URL with a username or password is rejected. |
| **Numeric IP obfuscation** (e.g. `http://2130706433/` or `0x7f000001`) | Raw numeric/hex hostnames are rejected, and WHATWG-normalized IP literals (like `2130706433` → `127.0.0.1`) are also validated against the blocklist during syntax validation. |
| **Reading huge or malicious response bodies** | PulseCheck never reads response bodies. As soon as headers arrive, the response stream and socket are destroyed. |
| **Leaking private monitor URLs on public status pages** | `/api/public/status/:slug` selects only name, status, 90-day daily uptime buckets, and incident timestamps. URLs, emails, and internal monitor IDs are never included. |
| **Cross-site request forgery (CSRF)** | All state-changing API requests (`POST`, `PUT`, `PATCH`, `DELETE`) verify `Origin` / `Referer` against allowed origins and reject `Sec-Fetch-Site: cross-site`. Session cookies use `SameSite=Lax` and `HttpOnly`. |
| **Brute-force sign-in** | `/api/auth/sign-in` is rate limited to 10 attempts per 15 minutes per IP address (`429 Too Many Requests` with `Retry-After`). |
| **Password leaks** | Passwords are hashed with `bcryptjs` (salted). Sessions store only a SHA-256 hash of a random 32-byte token in the database. |
| **Abuse via resource exhaustion** | Accounts are limited to 20 monitors and 10 alert emails per day. Check timeouts are bounded to 1–30 seconds and retries to 0–2. |
| **Accessing another user's monitors** | Every monitor, incident, and status page query filters by `req.user.id`. |

## Reporting a Vulnerability

If you discover a security issue, please do **not** open a public GitHub issue with exploit details.

1. Email **`security@your-domain.example.com`** *(replace with your real contact email before going public)* with a clear description and steps to reproduce.
2. You should receive an acknowledgment within 48 hours.
3. Once verified and patched, we will credit you in the changelog if you would like.
