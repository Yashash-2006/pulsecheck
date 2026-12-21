# Deployment Guide

PulseCheck can be deployed using free tiers. The simplest setup runs the **Express API + built client** on one host, or deploys the **API** and **React frontend** separately.

---

## Option A: Deploy API on Render or Railway (Free / Starter Tier)

### 1. Prepare the database
For production, switch from SQLite (ephemeral disks lose files on redeploy) to **PostgreSQL** (Neon, Supabase, Render Postgres, or Railway Postgres):

1. Open `server/prisma/schema.prisma`.
2. Change `provider = "sqlite"` to `provider = "postgresql"`.
3. Set `DATABASE_URL` to your Postgres connection string.
4. Push the schema:
   ```bash
   npm --workspace server run db:push
   ```

### 2. Deploy the API (and optionally the static client)
- **Root directory:** repository root
- **Build command:** `npm install && npm run build`
- **Start command:** `node server/dist/index.js`
- **Health check path:** `/api/health`

Set these environment variables in your host dashboard:

```env
NODE_ENV=production
PORT=3000
APP_URL=https://your-app.onrender.com
SERVER_URL=https://your-app.onrender.com
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DB?sslmode=require
SESSION_SECRET=<generate-64-char-random-secret>
SMTP_HOST=smtp.your-provider.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<smtp-user>
SMTP_PASS=<smtp-password>
SMTP_FROM="PulseCheck Alerts <alerts@your-domain.com>"
```

Because `server/src/index.ts` serves `client/dist` automatically when it exists, serving both from one domain gives you seamless same-origin HTTP-only cookies.

---

## Option B: Separate Client on Vercel or Netlify

1. Deploy the API first using Option A and note its HTTPS URL (e.g. `https://pulsecheck-api.onrender.com`).
2. On **Vercel** or **Netlify**:
   - **Base directory:** `client`
   - **Build command:** `npm run build`
   - **Output directory:** `dist`
3. Configure a rewrite/proxy rule so `/api/*` forwards to your API host on the same origin (for example, in `client/vercel.json`):
   ```json
   {
     "rewrites": [
       { "source": "/api/:path*", "destination": "https://pulsecheck-api.onrender.com/api/:path*" },
       { "source": "/(.*)", "destination": "/index.html" }
     ]
   }
   ```
4. Set `APP_URL` on the API server to your Vercel/Netlify HTTPS URL.

---

## Production Checklist

- [ ] **HTTPS enabled** on both frontend and API so session cookies get the `Secure` attribute.
- [ ] **Unique `SESSION_SECRET`** generated with a CSPRNG (e.g. `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`).
- [ ] **PostgreSQL database** configured with automated daily backups enabled.
- [ ] **Cookie settings verified**: `HttpOnly`, `SameSite=Lax`, and `Secure` confirmed in browser DevTools.
- [ ] **SMTP credentials configured** and tested by triggering a test incident.
- [ ] **Security contact updated** in `docs/SECURITY.md`.
- [ ] **Single-instance check**: Run only 1 API replica while using the in-process scheduler (or move to BullMQ + Redis before scaling horizontally).
- [ ] **Keep `/api/health` monitored** by an external uptime check so you know if PulseCheck itself goes down.
