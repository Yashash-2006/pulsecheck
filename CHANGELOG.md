# Changelog

All notable changes to PulseCheck are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [v0.1.0] - 2026-12-21

### Added
- Monorepo setup with React + TypeScript + Vite client and Express + Prisma (SQLite) server.
- Authentication with `bcryptjs` password hashing, DB-backed HTTP-only cookie sessions, same-origin checks, and login rate limiting (10 attempts / 15 min per IP).
- SSRF-safe HTTP/HTTPS check runner with DNS pre-resolution, IPv4/IPv6/mapped-IP blocklists, pinned-IP socket connections, TLS SNI preservation, minimal fixed headers, no response body reads, and opt-in redirect checking (max 5 hops).
- In-process 30-second check scheduler with retries (0–2), degraded status detection (>1000 ms), and daily 90-day retention cleanup.
- Single-incident open/close state machine and email alerting via Nodemailer (console fallback when SMTP is unset, 10 emails/user/day limit, retries).
- Dashboard, monitor create/edit/detail pages with inline SVG latency chart, nearest-rank P50/P95 percentiles, incidents filter view, privacy page, and 404 page.
- Public status pages (`/status/:slug`) with 90-day uptime bars and no exposed private URLs.
- Seed script (`npm run seed`) with demo account, 4 monitors, 30 days of history, and `/status/demo`.
- Unit tests covering percentile math, uptime math, incident transitions, and SSRF blocked-address checks.
- Documentation, community health files, and GitHub Actions CI configuration.
