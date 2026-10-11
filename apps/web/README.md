# Web app (Next.js 16)

- `/` — landing page + "10 free sample leads" form
- `/login` — email magic link (Supabase)
- `/admin` — overview, scrapers (run now, schedule, runs, re-import), clients (add, niches, pause, invite), logs
- `/portal` — client leads table (search, new-this-week, CSV export), account & billing
- `/api/webhooks/apify` — Apify run finished → import leads
- `/api/webhooks/lemonsqueezy` — subscription status + payments
- `/api/cron/nightly`, `/api/cron/weekly-digest` — Vercel Cron (see `vercel.json`)

Run: `npm install` at repo root, copy `.env.example` → `apps/web/.env.local`, `npm run dev`. Full setup: `SETUP.md`.
