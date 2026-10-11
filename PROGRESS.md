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

- **2026-10-12: Phase 1 connected and working end to end (locally).**
  - Supabase project `side-hustle` (ref jnrpailqcsmsfkiapguf): schema applied, auth redirect set, admin user created.
  - Actor deployed: `holographic_lighter~dtc-active-advertisers` (build 0.1.3).
  - Real run (candles + skincare, 300 ads): 149 stores checked → 79 Shopify leads, 56% with email, 73% with Instagram. Cost ≈ $0.38 (~$0.005/lead).
  - Admin "Run now" → Apify → auto-sync on the Scrapers page → leads show in the test client's portal.
  - **Known gap:** all 79 are `running_ads`, none `new_advertiser`. The Ad Library source returns big long-running advertisers first and ignores `start_date[min]`. **Next task:** get newest-first results (sort param or a different source) so the "new advertiser" signal works.

## Next (needs Aryan, see SETUP.md)
1. ~~Supabase~~ ✅ 2. ~~Apify + deploy actor~~ ✅ 3. ~~First real run~~ ✅
4. **Payments decision:** Stripe India is invite-only and needs a registered business with GST. Recommended: Wise/PayPal invoices for the first clients, then Dodo Payments (MoR) or Paddle. Replace the Lemon Squeezy webhook once chosen.
5. Vercel deploy (needs GitHub repo) → set NEXT_PUBLIC_SITE_URL + Supabase redirect URL for the live domain.
6. Resend for the Monday digest (real clients need a verified domain, ~$10/yr; ask first).
7. Terms / Privacy / Refund pages (payment providers require them).

## Blockers / to verify
- Billing when our actor calls the paid Ad Library actor (`Actor.call`): first real run will show the cost per lead.
- Vercel Hobby crons are daily at most. The digest goes out Mondays 13:00 UTC for everyone, not per client timezone yet.
- Sending to real clients from Resend needs a verified domain (~$10/yr). Ask before buying.
- Start the YouTube API audit early for Phase 4.
