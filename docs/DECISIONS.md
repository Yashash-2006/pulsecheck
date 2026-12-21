# Decision Records

Short notes capturing the key engineering trade-offs made in PulseCheck v0.1.0.

---

## ADR-001: SQLite via Prisma for the Prototype

- **What I chose:** File-based SQLite (`file:./dev.db`) accessed through Prisma 5.
- **Why:** Anyone can clone the repo on Windows, run `npm install`, `npm run seed`, and `npm run dev` with zero Docker containers or database servers. Keeping the schema limited to standard types means switching to PostgreSQL later is a one-line change in `server/prisma/schema.prisma`.
- **What else I considered:** PostgreSQL from day one (adds setup friction for local reviewers) and raw `better-sqlite3` (requires native C++ compilation on Windows and harder Postgres migration).

## ADR-002: In-Process Check Scheduler (30s Timer)

- **What I chose:** A `setInterval` loop inside the Express server that checks due monitors every 30 seconds with a concurrency cap of 5 and an in-flight guard set.
- **Why:** For a single-node prototype with up to 20 monitors per user, an in-process timer removes Redis and queue infrastructure while staying predictable and easy to read.
- **What else I considered:** BullMQ + Redis (best for multi-instance production scaling, overkill for a zero-infra local prototype) and OS cron jobs (poor portability on Windows).

## ADR-003: DB-Backed HTTP-Only Cookie Sessions

- **What I chose:** Random 32-byte session tokens hashed with SHA-256 in the `Session` table, sent to browsers inside an `HttpOnly`, `SameSite=Lax` cookie, paired with `bcryptjs` password hashing.
- **Why:** Real server-side logout/revocation, zero risk of XSS reading tokens from `localStorage`, and `bcryptjs` avoids Windows `node-gyp` issues common with native `bcrypt`.
- **What else I considered:** Stateless JWTs (harder to revoke cleanly) and `localStorage` tokens (exposed to XSS).

## ADR-004: Pinned-IP SSRF Guard Without Reading Response Bodies

- **What I chose:** Resolve DNS once, validate every returned IP against IPv4/IPv6 blocklists (including IPv4-mapped IPv6), pin Node's `lookup` callback to that exact IP, keep TLS SNI intact, disable redirects by default, and destroy response streams immediately on headers.
- **Why:** Calling `fetch(userUrl)` directly is vulnerable to cloud metadata access (`169.254.169.254`), DNS rebinding, and redirect bypasses. Pinning the validated IP closes the TOCTOU gap at the socket layer.
- **What else I considered:** Checking the URL with a regex only (easily bypassed via DNS or alternate IP encodings) and delegating checks to an external proxy service (adds cost and complexity).

## ADR-005: Plain CSS and Inline SVG Charts

- **What I chose:** Custom CSS design tokens matching the dark theme and a lightweight inline SVG line chart with hover tooltips.
- **Why:** Fast builds, minimal bundle size, zero third-party chart licensing or version conflicts, and complete visual control over colors, thresholds, and mobile responsiveness down to 375px.
- **What else I considered:** Tailwind CSS (good, but unnecessary build config for a focused 9-page app) and Recharts/Chart.js (heavier bundle for a single response-time chart).
