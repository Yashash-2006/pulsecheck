# PulseCheck

Know your APIs are down before your users do — calm, self-hosted uptime monitoring with latency tracking, smart incidents, and public status pages.

![CI](https://github.com/YOUR_USERNAME/pulsecheck/actions/workflows/ci.yml/badge.svg)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](./LICENSE)
![Node](https://img.shields.io/badge/Node.js-20%2B-339933.svg)
![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)

---

## Preview

> **Screenshot placeholder:** Add a screenshot at `docs/images/dashboard.png` and it will render below.
>
> **How to capture it:** Run `npm run seed` and `npm run dev`, open `http://localhost:5173/app`, sign in as `demo@pulsecheck.dev` / `Demo12345!`, resize the browser to ~1440×900, take a screenshot (Win + Shift + S on Windows), and save it as `docs/images/dashboard.png`. See [docs/images/README.md](docs/images/README.md) for the full screenshot list.

```text
Expected path: docs/images/dashboard.png
```

---

## What is PulseCheck?

PulseCheck is a web app that checks your websites and APIs on a schedule and tells you when they slow down or stop responding. Every check records the status code, response time, and any error so you can spot problems quickly instead of waiting for customer complaints. When an API fails several times in a row, PulseCheck opens a single incident, sends an email alert, and closes it automatically once the service recovers. You can also publish a clean status page that shows your users whether your services are healthy without exposing internal URLs.

---

## Features

- **Scheduled API checks** — Monitor public HTTP and HTTPS endpoints every 5 minutes to 24 hours using `GET` or `HEAD`, with configurable timeouts, expected status codes, and retries.
- **P50 & P95 latency tracking** — Track average, median (P50), and 95th-percentile (P95) response times with the nearest-rank method. Slow responses over `1000 ms` are automatically flagged as degraded.
- **Smart incidents** — Wait for a chosen number of consecutive failures before opening one incident, never open duplicates while one is active, and close it automatically on recovery.
- **Email alerts** — Send one email when an incident opens and one when it resolves, with retries and a daily cap of 10 alerts per account. Prints emails to the server console when SMTP is not configured.
- **Public status pages** — Share a custom `/status/:slug` page with a live operational banner, 90-day uptime bars, and incident history — with zero private URLs exposed.
- **SSRF protection** — Blocks private, localhost, link-local, CGNAT, multicast, reserved, and cloud metadata IP addresses across both IPv4 and IPv6, and pins connections to the exact validated IP.

---

## Live Demo

- **Live URL:** `https://your-pulsecheck-deployment.example.com` *(placeholder — update after deploying)*
- **Demo email:** `demo@pulsecheck.dev`
- **Demo password:** `Demo12345!`
- **Seeded public status page:** `/status/demo`

---

## How It Works

You add a public API URL and choose how often to check it. A timer inside the server checks due monitors every 30 seconds, records each result, and opens or closes an incident only when the failure threshold is crossed. When an incident changes state, PulseCheck notifies you by email and updates your dashboard and public status page.

```mermaid
flowchart LR
  A["Add API URL"] --> B["Scheduler (every 30s)"]
  B --> C["SSRF-Safe Check Runner"]
  C --> D["Incident Logic"]
  D --> E["Email Alert"]
  D --> F["Dashboard & Status Page"]
```

---

## Tech Stack

| Layer | Tool | Why I chose it |
| --- | --- | --- |
| Frontend | React 19 + TypeScript + Vite | Fast local dev, strict typing, and simple component structure. |
| Styling | Plain CSS with custom properties | Lightweight, zero runtime overhead, easy to match the dark calm theme. |
| Charts | Inline SVG | Crisp, responsive response-time charts with no heavy chart library. |
| Backend | Node.js + Express 4 + TypeScript | Simple, widely understood HTTP API with minimal boilerplate. |
| Database | SQLite via Prisma 5 | Zero-install file database for local demos; switch to Postgres in one line. |
| Validation | Zod | Clear runtime validation and friendly error messages on every API route. |
| Auth | bcryptjs + HTTP-only cookies | Pure-JS password hashing (no Windows build tools) and DB-backed sessions. |
| Email | Nodemailer | Standard SMTP support with an easy console fallback during local development. |
| Testing | Node built-in test runner (`tsx --test`) | Fast unit tests with zero extra test framework dependencies. |

---

## Architecture Overview

PulseCheck runs as two clean TypeScript apps inside one repository. In development, Vite serves the React client and proxies `/api` requests to the Express server on the same origin. In production, the Express server can also serve the built client bundle directly.

```mermaid
flowchart TB
  User["User / Browser"] --> Client["React + Vite Client (/client)"]
  Public["Public Visitor"] --> Client
  Client -->|"Same-origin HTTP / Cookie"| API["Express API Server (/server)"]
  API --> DB[("SQLite via Prisma")]
  Scheduler["In-Process Timer (30s)"] --> Runner["SSRF-Safe Check Runner"]
  Runner -->|"Pinned Public IP"| External["Monitored External APIs"]
  Runner --> DB
  Runner --> Mailer["Nodemailer / Console Logger"]
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for component details and the database ER diagram.

---

## Getting Started (Windows-Friendly)

### Prerequisites

- **Node.js 20+** (tested on Node 24)
- **npm** (included with Node.js)
- No Docker, Redis, or external database required.

### 1. Clone and install dependencies

```powershell
git clone https://github.com/YOUR_USERNAME/pulsecheck.git
cd pulsecheck
npm install
```

**Expected result:** Dependencies install for root, `server`, and `client`, and Prisma Client generates automatically.

### 2. Create your environment file

```powershell
copy .env.example .env
```

*(On macOS/Linux, run `cp .env.example .env`.)*

**Expected result:** A local `.env` file is created at the project root. You do not need to change anything to run locally.

### 3. Push the database schema and load demo data

```powershell
npm run seed
```

**Expected result:** Creates `server/prisma/dev.db` and prints the demo login (`demo@pulsecheck.dev` / `Demo12345!`), 4 monitors (`Checkout API`, `Auth service`, `Partner webhook`, `Search`), and `/status/demo`.

### 4. Start the app

```powershell
npm run dev
```

**Expected result:** Both the Express API (`http://localhost:3000`) and React client (`http://localhost:5173`) start together. Open `http://localhost:5173` and sign in with the demo account.

---

## Environment Variables

| Name | Example | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Port the Express API server listens on. |
| `NODE_ENV` | `development` | Set to `production` when deployed behind HTTPS. |
| `APP_URL` | `http://localhost:5173` | Frontend origin used for same-origin checks and links inside emails. |
| `SERVER_URL` | `http://localhost:3000` | API server origin included in same-origin validation. |
| `DATABASE_URL` | `"file:./dev.db"` | Database connection string (SQLite file path or Postgres URL). |
| `SESSION_SECRET` | `change-me-to-a-long-random-string` | Random secret value for production deployments. |
| `SMTP_HOST` | *(empty)* | SMTP server host. If empty, alert emails print to the server console. |
| `SMTP_PORT` | `587` | SMTP port (`587` for STARTTLS, `465` for implicit TLS). |
| `SMTP_SECURE` | `false` | Set `true` for port `465` implicit TLS. |
| `SMTP_USER` | *(empty)* | Optional SMTP username. |
| `SMTP_PASS` | *(empty)* | Optional SMTP password or app token. |
| `SMTP_FROM` | `"PulseCheck Alerts <alerts@pulsecheck.dev>"` | Sender address shown on alert emails. |

---

## Project Structure

```text
pulsecheck/
├── client/          # React + TypeScript + Vite frontend and plain CSS UI
├── server/          # Express API, Prisma schema, SSRF-safe checker, scheduler, and tests
├── docs/            # Architecture, API reference, security model, decisions, deploy guide, images
├── scripts/         # Helper scripts (repository link and structure checker)
├── .github/         # CI workflow, issue/PR templates, Dependabot, and CODEOWNERS
├── .env.example     # Documented environment variable template (no real secrets)
├── eslint.config.mjs# Shared ESLint flat config for client and server
└── package.json     # Workspace configuration and root npm scripts
```

---

## API Overview

Full request and response examples are in [docs/API.md](docs/API.md).

| Method | Path | Purpose | Login needed |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Server and database health check | No |
| `POST` | `/api/auth/register` | Create a new user account and start a session | No |
| `POST` | `/api/auth/sign-in` | Sign in with email and password (rate limited) | No |
| `POST` | `/api/auth/sign-out` | Delete the current session and clear cookie | No |
| `GET` | `/api/auth/me` | Return the currently signed-in user | Yes |
| `GET` | `/api/monitors` | List monitors, summary stats, and last 30 checks each | Yes |
| `POST` | `/api/monitors` | Create a monitor and run its first check immediately | Yes |
| `GET` | `/api/monitors/:id` | Get uptime, P50/P95 latency, chart points, checks, incidents | Yes |
| `PUT` | `/api/monitors/:id` | Update a monitor and re-run its check if active | Yes |
| `POST` | `/api/monitors/:id/pause` | Toggle pause or resume for a monitor | Yes |
| `POST` | `/api/monitors/:id/check` | Trigger an immediate manual check | Yes |
| `DELETE` | `/api/monitors/:id` | Delete a monitor and its history | Yes |
| `GET` | `/api/incidents` | List incidents newest first (`?status=all|open|resolved`) | Yes |
| `GET` | `/api/status-pages` | List your public status pages | Yes |
| `POST` | `/api/status-pages` | Create a new public status page | Yes |
| `PUT` | `/api/status-pages/:id` | Update a status page title, slug, or monitors | Yes |
| `DELETE` | `/api/status-pages/:id` | Delete a public status page | Yes |
| `GET` | `/api/public/status/:slug` | Public status data with 90-day bars (no URLs exposed) | No |

---

## Security

Because PulseCheck fetches URLs entered by users, the biggest risk is **Server-Side Request Forgery (SSRF)** — someone trying to trick the server into reaching internal machines or cloud metadata services.

PulseCheck protects against this on every save and every check:

- Only `http://` and `https://` URLs are accepted; URLs with embedded usernames or passwords are rejected.
- DNS is resolved **before** connecting, and PulseCheck connects directly to the **exact validated IP address** (with proper TLS SNI) so a second DNS lookup cannot switch the target.
- Redirects are **off by default**. If enabled, every redirect target is re-validated the same way up to a maximum of 5 hops.
- Only fixed minimal headers are sent (no cookies, no request body), and response bodies are **never read**.
- All state-changing API requests require matching same-origin headers, login is limited to 10 attempts per 15 minutes per IP, and each account is limited to 20 monitors.

**Blocked address ranges:**

- Localhost / loopback (`localhost`, `*.localhost`, `127.0.0.0/8`, `::1`, normalized numeric IPs like `2130706433`)
- Private networks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, IPv6 `fc00::/7`)
- Link-local and cloud metadata (`169.254.0.0/16` including `169.254.169.254`, IPv6 `fe80::/10`)
- Shared / CGNAT space (`100.64.0.0/10`)
- Unspecified, multicast, documentation, NAT64, Teredo, 6to4, and reserved ranges across IPv4 and IPv6
- IPv4-mapped IPv6 addresses that embed any blocked IPv4 range (e.g. `::ffff:127.0.0.1`)

Read the full threat model in [docs/SECURITY.md](docs/SECURITY.md).

---

## Testing

Run all checks locally:

```powershell
npm run lint
npm test
npm run build
```

What the unit tests in `server/tests/core.test.ts` cover:

- Nearest-rank P50 and P95 latency math (including empty ranges returning `null`)
- Uptime percentage math and expected HTTP status range parsing
- Incident open/close state machine (threshold, duplicate prevention, recovery reset)
- SSRF blocked-address classification for IPv4, IPv6, IPv4-mapped IPv6, credentials in URLs, protocols, and localhost hostnames

---

## Design Decisions & Trade-offs

- **SQLite for the prototype:** Keeps setup zero-config on Windows with no Docker or database server. The Prisma schema avoids SQLite-only types so moving to PostgreSQL later is a one-line provider change.
- **In-process scheduler:** Checking due monitors on a 30-second `setInterval` avoids Redis and queue infrastructure for a single-node prototype. In a multi-instance production deployment, checks should move to a dedicated worker queue (e.g. BullMQ + Redis) so monitors are not checked twice.
- **Console email fallback:** Printing alerts to stdout when `SMTP_HOST` is blank lets anyone test incidents immediately without configuring an email provider.
- **Inline SVG chart:** Drawing the response-time chart with inline SVG keeps bundle size small and eliminates chart library dependencies.

More detail is documented in [docs/DECISIONS.md](docs/DECISIONS.md).

---

## Roadmap

- [ ] Switch database to PostgreSQL with Prisma migrations
- [ ] Move scheduled checks to BullMQ + Redis worker queue
- [ ] Add Slack and generic webhook alert channels
- [ ] Support multi-region check probes
- [ ] Add scoped API keys for CI/CD and automation
- [ ] Add Dockerfile and docker-compose setup
- [ ] Deploy a live public demo environment

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before opening a pull request.

## License

This project is licensed under the [MIT License](LICENSE).

## Author

**Yashash**

- LinkedIn: `https://www.linkedin.com/in/YOUR_HANDLE` *(placeholder)*
- Portfolio: `https://your-portfolio.example.com` *(placeholder)*
- GitHub: `https://github.com/YOUR_USERNAME` *(placeholder)*
