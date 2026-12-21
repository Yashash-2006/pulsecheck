# Screenshots & Visual Assets

Store screenshots here so `README.md` renders crisp previews on GitHub. Recommended resolution: **1440×900** (PNG or WebP, dark mode, browser chrome cropped out).

| File name | Page to capture | Notes |
| --- | --- | --- |
| `landing.png` | `/` | Hero headline, 3 stat cards, and sample dashboard preview. |
| `dashboard.png` | `/app` | Signed in as `demo@pulsecheck.dev` showing all 4 monitors and 30-check bars. Referenced directly in `README.md`. |
| `monitor-detail.png` | `/app/monitors/:id` | Pick **Auth service** or **Checkout API** so the SVG latency chart and P50/P95 cards look rich. |
| `status-page.png` | `/status/demo` | Public status page showing the warning banner and 90-day uptime bars. |
| `incidents.png` | `/app/incidents` | Incidents table with the open **Partner webhook** outage and resolved history. |

## Quick Capture Tip (Windows)

1. Run `npm run seed` and `npm run dev`.
2. Open `http://localhost:5173`, press `F11` (or resize to 1440×900).
3. Press **Win + Shift + S** to capture each view and save into `docs/images/`.
