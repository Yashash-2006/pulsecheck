# Architecture

PulseCheck is organized as a simple two-app monorepo: a React + Vite frontend (`/client`) and an Express + Prisma backend (`/server`) that also hosts the in-process check scheduler.

## High-Level Components

```mermaid
flowchart TB
  Browser["Browser (Signed-in User or Public Visitor)"]
  Client["React + TypeScript + Vite (/client)"]
  API["Express API Server (/server)"]
  Auth["Auth & Same-Origin Middleware"]
  Scheduler["30s Check Scheduler"]
  Runner["SSRF-Safe Check Runner"]
  Mailer["Alert Mailer (SMTP / Console)"]
  DB[("SQLite Database (Prisma ORM)")]

  Browser --> Client
  Client -->|"HTTP + HTTP-only Cookie"| Auth
  Auth --> API
  API --> DB
  Scheduler --> Runner
  Runner -->|"Pinned Public IP"| Target["External HTTP/HTTPS API"]
  Runner --> DB
  Runner --> Mailer
```

## Request & Check Flow

1. **User creates or edits a monitor:** The API validates the payload with Zod, checks the URL syntax and DNS-resolved IPs against the blocklist, saves the monitor, and immediately executes the first check.
2. **Scheduled checks:** Every 30 seconds, the scheduler finds unpaused monitors where `now - lastCheckedAt >= intervalMinutes` and runs up to 5 checks concurrently. An in-memory `inFlightMonitorIds` set prevents overlapping runs for the same monitor.
3. **SSRF-safe fetch:** Each check resolves DNS, verifies every returned address is public, opens a socket pinned strictly to the validated IP (with TLS `servername` set for SNI), sends fixed minimal headers with no cookies or body, and immediately destroys the response stream without reading the body.
4. **Incident evaluation:** A passing check resets `consecutiveFailures` to `0` and closes any open incident. A failing check increments `consecutiveFailures`; once it reaches `failureThreshold` with no open incident, exactly one incident is created.
5. **Email dispatch:** On incident open or close (if `alertEnabled` is true), the mailer enforces the 10-emails-per-user-per-day cap, logs the attempt in `EmailLog`, and either sends via SMTP (up to 3 retries with growing delays) or prints the email to the server console.
6. **Retention:** Once per day (and briefly after startup), checks older than 90 days and expired sessions are deleted.

## Database Tables

The schema in [server/prisma/schema.prisma](../server/prisma/schema.prisma) uses standard types compatible with both SQLite and PostgreSQL.

```mermaid
erDiagram
  User ||--o{ Session : has
  User ||--o{ Monitor : owns
  User ||--o{ StatusPage : owns
  User ||--o{ EmailLog : receives
  Monitor ||--o{ Check : records
  Monitor ||--o{ Incident : opens
  StatusPage ||--o{ StatusPageMonitor : includes
  Monitor ||--o{ StatusPageMonitor : appears_in

  User {
    string id PK
    string email UK
    string name
    string passwordHash
    datetime createdAt
  }

  Session {
    string id PK
    string tokenHash UK
    string userId FK
    datetime expiresAt
    datetime createdAt
  }

  Monitor {
    string id PK
    string userId FK
    string name
    string url
    int intervalMinutes
    string method
    int timeoutSeconds
    string expectedStatusCodes
    int failureThreshold
    int retries
    boolean followRedirects
    boolean alertEnabled
    boolean paused
    int consecutiveFailures
    string lastStatus
    int lastResponseTimeMs
    datetime lastCheckedAt
  }

  Check {
    string id PK
    string monitorId FK
    datetime checkedAt
    int statusCode
    int responseTimeMs
    boolean isUp
    boolean isDegraded
    string error
  }

  Incident {
    string id PK
    string monitorId FK
    datetime startedAt
    datetime resolvedAt
    string initialError
    datetime createdAt
  }

  StatusPage {
    string id PK
    string userId FK
    string title
    string slug UK
    datetime createdAt
  }

  StatusPageMonitor {
    string id PK
    string statusPageId FK
    string monitorId FK
    int sortOrder
  }

  EmailLog {
    string id PK
    string userId FK
    string toEmail
    string subject
    string status
    datetime createdAt
  }
```
