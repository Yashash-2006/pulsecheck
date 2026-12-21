# API Reference

All endpoints live under `/api` and return JSON. Authenticated routes require the `pulsecheck_session` HTTP-only cookie set by `/api/auth/sign-in` or `/api/auth/register`. State-changing requests (`POST`, `PUT`, `DELETE`) enforce same-origin validation (`Origin` or `Referer`).

---

## Health

### `GET /api/health`
No auth required. Verifies the server and database are reachable.

**Response `200 OK`:**
```json
{
  "ok": true,
  "status": "healthy",
  "timestamp": "2026-12-21T16:00:00.000Z"
}
```

---

## Authentication

### `POST /api/auth/register`
Creates an account, sets an HTTP-only session cookie, and returns the user.

**Request:**
```json
{
  "name": "Alex Rivera",
  "email": "alex@example.com",
  "password": "StrongPassword123!"
}
```

**Response `201 Created`:**
```json
{
  "user": {
    "id": "cm4abc123",
    "email": "alex@example.com",
    "name": "Alex Rivera"
  }
}
```

### `POST /api/auth/sign-in`
Authenticates an existing user (rate limited: 10 attempts per 15 minutes per IP).

**Request:**
```json
{
  "email": "demo@pulsecheck.dev",
  "password": "Demo12345!"
}
```

**Response `200 OK`:**
```json
{
  "user": {
    "id": "cm4demo123",
    "email": "demo@pulsecheck.dev",
    "name": "Demo Team"
  }
}
```

### `POST /api/auth/sign-out`
Deletes the active session and clears the session cookie.

**Response `200 OK`:**
```json
{ "ok": true }
```

### `GET /api/auth/me`
Auth required. Returns the signed-in user.

**Response `200 OK`:**
```json
{
  "user": {
    "id": "cm4demo123",
    "email": "demo@pulsecheck.dev",
    "name": "Demo Team"
  }
}
```

---

## Monitors (Auth Required)

### `GET /api/monitors`
Returns account summary stats and all monitors with their last 30 checks.

**Response `200 OK`:**
```json
{
  "summary": {
    "totalMonitors": 4,
    "maxMonitors": 20,
    "uptime24h": 93.75,
    "activeIncidents": 1
  },
  "monitors": [
    {
      "id": "cm4mon1",
      "name": "Checkout API",
      "url": "https://example.com/?service=checkout",
      "intervalMinutes": 1440,
      "method": "GET",
      "timeoutSeconds": 10,
      "expectedStatusCodes": "200-299",
      "failureThreshold": 3,
      "retries": 1,
      "followRedirects": false,
      "alertEnabled": true,
      "paused": false,
      "lastStatus": "up",
      "lastResponseTimeMs": 128,
      "lastCheckedAt": "2026-12-21T15:45:00.000Z",
      "hasOpenIncident": false,
      "recentChecks": [
        {
          "id": "cm4chk1",
          "checkedAt": "2026-12-21T15:45:00.000Z",
          "status": "up",
          "statusCode": 200,
          "responseTimeMs": 128,
          "error": null
        }
      ]
    }
  ]
}
```

### `POST /api/monitors`
Creates a monitor (max 20 per account), validates URL safety, and runs the first check immediately.

**Request:**
```json
{
  "name": "Example API",
  "url": "https://example.com",
  "intervalMinutes": 5,
  "method": "GET",
  "timeoutSeconds": 10,
  "expectedStatusCodes": "200-299",
  "failureThreshold": 3,
  "retries": 1,
  "followRedirects": false,
  "alertEnabled": true
}
```

**Response `201 Created`:**
```json
{
  "monitor": {
    "id": "cm4mon2",
    "name": "Example API",
    "url": "https://example.com",
    "lastStatus": "up",
    "lastResponseTimeMs": 45
  },
  "initialCheck": {
    "id": "cm4chk2",
    "statusCode": 200,
    "responseTimeMs": 45,
    "isUp": true,
    "isDegraded": false,
    "error": null
  }
}
```

### `GET /api/monitors/:id?range=24h|7d|30d|90d`
Returns uptime percentages, nearest-rank latency stats, downsampled chart points, recent checks (up to 50), and incidents.

**Response `200 OK`:**
```json
{
  "monitor": { "id": "cm4mon1", "name": "Checkout API", "lastStatus": "up" },
  "uptime": { "h24": 100, "d7": 100, "d30": 99.72, "d90": 99.72 },
  "latency": { "avgMs": 134, "p50Ms": 129, "p95Ms": 195, "sampleCount": 24 },
  "range": "24h",
  "chartPoints": [],
  "recentChecks": [],
  "incidents": []
}
```

### `PUT /api/monitors/:id`
Updates monitor settings and runs a fresh check immediately if not paused. Accepts the same payload as `POST /api/monitors`.

### `POST /api/monitors/:id/pause`
Toggles `paused` between `true` and `false`.

**Response `200 OK`:**
```json
{ "monitor": { "id": "cm4mon1", "paused": true } }
```

### `POST /api/monitors/:id/check`
Runs one check immediately and returns the new check result. Returns `409 Conflict` if a check is already running for that monitor.

### `DELETE /api/monitors/:id`
Deletes the monitor along with its checks and incidents.

**Response `200 OK`:**
```json
{ "ok": true }
```

---

## Incidents (Auth Required)

### `GET /api/incidents?status=all|open|resolved`
Returns incidents across the user's monitors, newest first.

**Response `200 OK`:**
```json
{
  "incidents": [
    {
      "id": "cm4inc1",
      "monitorId": "cm4mon3",
      "monitorName": "Partner webhook",
      "monitorUrl": "https://webhook.example.invalid/events",
      "startedAt": "2026-12-21T10:45:00.000Z",
      "resolvedAt": null,
      "initialError": "Connection refused by remote host.",
      "isOpen": true,
      "durationSeconds": null
    }
  ]
}
```

---

## Status Pages

### `GET /api/status-pages` (Auth Required)
Lists all status pages owned by the current user.

### `POST /api/status-pages` (Auth Required)
Creates a public status page.

**Request:**
```json
{
  "title": "Acme API Status",
  "slug": "acme-status",
  "monitorIds": ["cm4mon1", "cm4mon2"]
}
```

**Response `201 Created`:**
```json
{
  "statusPage": {
    "id": "cm4sp1",
    "title": "Acme API Status",
    "slug": "acme-status",
    "createdAt": "2026-12-21T16:00:00.000Z",
    "monitors": [
      { "id": "cm4mon1", "name": "Checkout API", "lastStatus": "up" }
    ]
  }
}
```

### `PUT /api/status-pages/:id` (Auth Required)
Updates title, slug, and attached monitors.

### `DELETE /api/status-pages/:id` (Auth Required)
Deletes a status page.

### `GET /api/public/status/:slug` (Public — No Auth)
Returns public status data with 90 daily uptime buckets per monitor. Never exposes URLs or account details.

**Response `200 OK`:**
```json
{
  "title": "PulseCheck Demo Services",
  "slug": "demo",
  "updatedAt": "2026-12-21T16:00:00.000Z",
  "overallStatus": "degraded",
  "overallMessage": "Some systems have problems",
  "monitors": [
    {
      "key": "svc-1",
      "name": "Checkout API",
      "status": "up",
      "uptime90d": 99.72,
      "days": [
        {
          "date": "2026-12-21",
          "status": "up",
          "totalChecks": 24,
          "upChecks": 24,
          "degradedChecks": 0,
          "downChecks": 0,
          "uptimePercent": 100
        }
      ]
    }
  ],
  "incidents": [
    {
      "id": "cm4inc1",
      "serviceName": "Partner webhook",
      "startedAt": "2026-12-21T10:45:00.000Z",
      "resolvedAt": null,
      "isOpen": true,
      "durationSeconds": null
    }
  ]
}
```
