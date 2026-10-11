# Progress Log

## Live
- **Website, admin and portal:** https://adsignal-leads.vercel.app (Vercel project `adsignal-leads`, account aryanbchhetry28-9897)
- **Admin:** https://adsignal-leads.vercel.app/admin. Log in at /login with aryanbchhetry28@gmail.com; a login link is emailed.
- **Database:** Supabase project `side-hustle` (ref jnrpailqcsmsfkiapguf)
- **Scraper:** Apify actor `holographic_lighter~dtc-active-advertisers`

## Done
- **2026-10-11: Phase 0 research.** `research/PHASE0_REPORT.md`. Picked #1, DTC Active Advertisers.
- **2026-10-12: Phase 1 built, connected, deployed.**
  - Actor: Meta Ad Library (newest-first) → advertisers → Shopify check, products, apps, emails, socials → signal label + opener.
  - Real scans: 79 Shopify leads from candles + skincare. 56% have email, 73% have Instagram. About $0.005 per lead.
  - DB schema with RLS (clients only see their own leads), admin role, auto-profile trigger.
  - Web (Next 16):
    - landing page with real scan rows (emails masked) and a free-sample form
    - admin: overview with real KPIs and charts, scrapers, clients, logs
    - client portal: leads, search, CSV, plan and billing
    - Terms, Privacy and Refunds pages; favicon
  - Automation:
    - Apify webhook imports finished runs.
    - The Scrapers page also auto-syncs.
    - Vercel Cron starts the nightly scan (03:00 UTC, only with ≥1 active client) and sends the Monday digest (13:00 UTC).
  - Redesign (2026-10-12 night): sidebar shell, warm neutral + orange palette, no gradients, emoji or em dashes, mobile layout checked at 390px.

## Waiting on Aryan
1. **Payments:** step-by-step session planned. Recommendation: Wise/PayPal invoices first, then Dodo Payments or Paddle (Stripe India is invite-only). Until then, mark paying clients "active" by hand in Admin → Clients.
2. **Resend (email):** needed for the Monday digest, sample emails and client invites to non-Supabase-members.
   - Steps: sign up → API key → Vercel env `RESEND_API_KEY`.
   - Real client delivery needs a verified domain (~$10/yr).
   - Then set Supabase → Auth → SMTP to Resend so invites reach any email.
3. **Contact email:** the footer and legal pages show aryanbchhetry28@gmail.com. Set `CONTACT_EMAIL` in Vercel to use a different address.
4. **Optional:** Gemini API key (free) for AI-written first lines: `GEMINI_API_KEY` + `LLM_PROVIDER=gemini` in Vercel.

## Known limits
- The Ad Library source ignores date filters. Most leads are "Running ads" (active now); each shows its latest ad date. True "new advertiser" detection needs a per-page check (~$1+/run), so it was skipped to stay inside the free credit.
- Apify free plan = $5/month. A scan costs ~$0.20–0.40. That's why nightly scans wait for a paying client.
- Supabase's built-in email only reaches project members (fine for your own login). Client invites need custom SMTP (Resend).
- Vercel Hobby crons run at most daily. The digest goes out Mondays 13:00 UTC for everyone (not per client timezone).

## Next phases
- Phase 2: publish the actor on the Apify Store (pay per result).
- Start the YouTube API compliance audit early for Phase 4.
