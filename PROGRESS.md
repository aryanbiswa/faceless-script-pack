# Progress Log

## Done
- **2026-10-11: Phase 0 research.** `research/PHASE0_REPORT.md`. Picked #1, DTC Active Advertisers.
- **2026-10-12: Phase 1 code built and compiling.** Not yet connected to live accounts.
  - **Actor** `packages/scrapers/dtc-active-advertisers`: Ad Library → advertisers → Shopify check, products, apps, emails, socials → opener; dedupe across runs. Tested locally in domains mode on real stores; works.
  - **DB** `packages/db/migrations/0001_init.sql`: all tables, RLS (admin all, clients own rows), auto-profile trigger, scraper seed.
  - **Web** `apps/web` (Next 16), `next build` passes:
    - Landing page + free-sample form.
    - Magic-link login.
    - Admin: overview, scrapers, clients, logs.
    - Client portal: leads, search, new-this-week, CSV export, billing.
    - Webhooks: Apify and Lemon Squeezy.
    - Cron: nightly runs and Monday digest. Failure alert on 2 failed runs in a row.
  - **Enrichment** `packages/enrichment`: openers via Gemini, Claude, or a free template, with automatic fallback to the template.

## Next (needs Aryan, see SETUP.md)
1. Supabase project → run the migration → keys into `apps/web/.env.local`.
2. Apify account → token → `apify push` the actor → set actor ID in Admin → Scrapers.
3. First real run (Ad Library mode) → check lead quality and cost per lead.
4. Vercel deploy, then Resend and Lemon Squeezy (test mode).

## Blockers / to verify
- Billing when our actor calls the paid Ad Library actor (`Actor.call`): first real run will show the cost per lead.
- Vercel Hobby crons are daily at most. The digest goes out Mondays 13:00 UTC for everyone, not per client timezone yet.
- Sending to real clients from Resend needs a verified domain (~$10/yr). Ask before buying.
- Start the YouTube API audit early for Phase 4.
