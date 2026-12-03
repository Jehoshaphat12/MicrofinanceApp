# Hostable Demo — Rant Services Investments

> Built by **Rant Services** — microfinance software for small MFIs.

A single Node server that hosts the **entire app + demo backend** on one origin.
Your client gets a link, logs in, and has **full control** — add, edit and
delete members, loans, savings, employees, accounting entries, settings, etc.

## Login

```
demo@rant.com   /   password
```

## Run locally

```bash
npm install
npm run build     # production build (API set to same-origin "/" via .env.production)
npm run demo      # serves http://localhost:8080  (or $PORT)
```

## Deploy (any Node host)

The demo needs nothing but Node ≥ 18 — no PocketBase, no database.

| Host | Steps |
|---|---|
| **Render** | New → Web Service → connect repo → Build: `npm install && npm run build` → Start: `npm start` |
| **Railway** | New Project → Deploy from repo → it auto-detects: build `npm run build`, start `npm start` |
| **Fly.io / Render / any VPS** | `npm install && npm run build && PORT=8080 npm start` |
| **Glitch / CodeSandbox** | run `npm run build && npm start` |

Then share the URL it gives you (e.g. `https://your-demo.onrender.com`).

> **Important:** run `npm run build` **before** start (or as the build step) —
> the server serves the `dist/` folder.

## How data works

- All writes (add/edit/delete) go through the demo API and are saved to
  **`demo-data.json`** next to `demo-server.js`, so changes survive restarts
  on hosts that keep their disk (Render paid disk, Railway volumes, any VPS).
- On free hosts without a disk, data lives in memory and **resets on restart**.
- **Reset the demo** back to the seeded showcase data:
  ```bash
  curl -X POST http://localhost:8080/api/__demo/reset
  # or simply delete demo-data.json and restart
  ```
- Login sessions are per-browser (localStorage) — your client logs in with the
  credentials above on their own device.

## What's seeded

8 members · 4 loans (active / pending / closed, with repayment schedules) ·
savings cycles · share + accounting entries · staff · activity log ·
settings (institution name **Rant Services Investments**, incl. the
**Loans / Savings printout names**).

## Rebranding for a client

When a company buys the app, rebrand these spots (all currently say
*Rant Services Investments*):

1. **Logos** — replace `public/rant_logo*.{png,ico}` + `public/manifest.json`
   icons (keep filenames, or update `index.html`, `Sidebar.jsx`, `Login.jsx`,
   `exportExcel.js` references).
2. **Name** — `index.html` title, `mock-pb.js` seed `institutionName`
   (live name can also be changed in-app under **Settings**), and
   `README-DEMO.md`.
3. Rebuild: `npm run build`.

Printouts and headers follow the **Settings → Institution Name** automatically.

## Notes

- The **Shares** page is intentionally hidden from navigation (code kept).
- Printouts: Settings → *Loans Printout Name* / *Savings Printout Name* control
  the names printed on each side's receipts/forms (blank = Institution Name).
- To point a production build at a **real PocketBase** instead:
  ```bash
  VITE_PB_URL=https://pb.yourdomain.com npm run build
  ```
