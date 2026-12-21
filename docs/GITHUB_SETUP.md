# GitHub Repository Setup & Profile Copy

Use the snippets below to finish publishing PulseCheck on GitHub and showcasing it to recruiters.

---

## Repository Description (under 120 characters)

```text
Self-hosted API uptime monitor with P95 latency tracking, smart incidents, public status pages, and SSRF protection.
```

*(116 characters)*

---

## Topics (8)

```text
api-monitoring
uptime-monitor
react
typescript
express
prisma
ssrf-protection
status-page
```

---

## Social Preview Image Idea

- **Size:** 1280×640 px
- **Background:** `#0a0c0f` with subtle dark grid lines
- **Left side:** PulseCheck green heartbeat icon + bold Inter headline **"PulseCheck"** + subtitle **"Know your APIs are down before your users do."** + small mono pills (`TypeScript` · `React` · `Express` · `Prisma` · `SSRF-safe`)
- **Right side:** Cropped card of the dark dashboard showing `Checkout API` (green **Up**), `Auth service` (amber **Degraded**), `Partner webhook` (red **Down**), and the 30-check uptime bars.

---

## Pinned Repository Tips

- Pin **PulseCheck** as one of your top 2 repos on your GitHub profile.
- Capture and commit `docs/images/dashboard.png` (and the other screenshots listed in `docs/images/README.md`) so visitors immediately see the UI without cloning.
- Deploy a live demo (see `docs/DEPLOYMENT.md`) and paste the URL into both GitHub's **Website** field and `README.md`.
- Keep the **Actions** badge green by fixing any CI warnings quickly.
- Replace placeholders (`YOUR_USERNAME`, `YOUR_HANDLE`, and `security@your-domain.example.com`) with your real details.

---

## Short LinkedIn Post

> I built **PulseCheck**, a calm, self-hosted API uptime monitor that runs locally with zero Docker or queue setup.
>
> What it does:
> - Checks HTTP/HTTPS endpoints on a schedule with retries and custom status ranges
> - Tracks average, P50, and P95 latency (nearest-rank) with inline SVG charts
> - Groups repeated failures into a single incident and sends email alerts (with console fallback locally)
> - Publishes clean 90-day public status pages without leaking internal URLs
>
> The part I'm most proud of is the **SSRF protection**: DNS is resolved before every check, private/loopback/link-local/CGNAT/metadata IPv4 & IPv6 ranges are blocked, and Node connects directly to the exact validated IP (with TLS SNI intact) so DNS rebinding can't bypass the check.
>
> Built with React, TypeScript, Vite, Express, Prisma (SQLite → Postgres in one line), Zod, and GitHub Actions CI.
>
> Repo: https://github.com/YOUR_USERNAME/pulsecheck
> Feedback and stars welcome!
>
> #webdev #typescript #react #nodejs #systemdesign #security

---

## Commands to Create & Push the Repository

First create an empty repository named **`pulsecheck`** on GitHub (do **not** initialize it with a README, `.gitignore`, or license). Then run:

```powershell
git remote add origin https://github.com/YOUR_USERNAME/pulsecheck.git
git push -u origin main
git push --tags
```

*(If you have the GitHub CLI `gh` installed, you can do all of it in one command:)*

```powershell
gh repo create pulsecheck --public --source=. --remote=origin --push
git push --tags
```
