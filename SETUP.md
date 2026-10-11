# Setup — click by click

Everything is free tier. Do the steps in order. Paste keys into `apps/web/.env.local` (copy it from `.env.example` in the repo root).

## 1. Supabase (database + logins) — 5 min
1. supabase.com → **New project** → name `side-hustle`, region **East US**, set a DB password → Create.
2. Left sidebar → **SQL Editor** → **New query** → paste all of `packages/db/migrations/0001_init.sql` → **Run**. Should say "Success".
3. Left sidebar → **Project Settings → API Keys** (or "API"):
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - Publishable key (or "anon public") → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - Secret key (or "service_role") → `SUPABASE_SECRET_KEY` (never share this)
4. **Authentication → URL Configuration**:
   - Site URL: `http://localhost:3000` for now (change to your Vercel URL after deploy)
   - Redirect URLs: add `http://localhost:3000/**` and later `https://YOUR-APP.vercel.app/**`
5. Make yourself admin: run the app, log in once at `/login` with your email, then in **SQL Editor** run:
   ```sql
   update public.profiles set role = 'admin' where email = 'aryanbchhetry28@gmail.com';
   ```

## 2. Apify (runs the scraper) — 5 min
1. apify.com → sign up (free plan gives $5/month of usage).
2. **Settings → API & Integrations** → copy **Personal API token** → `APIFY_TOKEN`.
3. Deploy the actor (from this repo):
   ```
   cd packages/scrapers/dtc-active-advertisers
   npx apify-cli login        (paste the same token)
   npx apify-cli push
   ```
4. In the app → Admin → Scrapers → Settings: set **Apify actor ID** to `YOUR_APIFY_USERNAME~dtc-active-advertisers` → Save → **Run now**.

## 3. Run locally
```
npm install
npm run dev        → http://localhost:3000
```
Webhooks from Apify can't reach localhost. Locally, click **Re-import** on a finished run (Admin → Scrapers) to pull results in.

## 4. Vercel (hosting) — 5 min
1. Push the repo to GitHub (private repo).
2. vercel.com → **Add New → Project** → import the repo → **Root Directory: `apps/web`** → add all env vars from `.env.local` (set `NEXT_PUBLIC_SITE_URL` to the Vercel URL) → Deploy.
3. Add the Vercel URL to Supabase redirect URLs (step 1.4).
4. Crons (`vercel.json`) run automatically: nightly scrape 03:00 UTC, Monday digest 13:00 UTC.

## 5. Resend (emails) — 3 min
1. resend.com → sign up → **API Keys** → create → `RESEND_API_KEY`.
2. Testing: `EMAIL_FROM=Leads <onboarding@resend.dev>` only delivers to your own email.
3. For real clients: **Domains** → add a domain you own → add the DNS records → `EMAIL_FROM=Aryan <hello@yourdomain.com>`. (Needs a domain, ~$10/yr — ask first.)

## 6. Lemon Squeezy (payments) — 10 min
1. lemonsqueezy.com → sign up → create a store (stays in **Test mode** until approved).
2. **Products → New**: "Lead Service" with 2 subscription variants: Starter $49/mo, Pro $129/mo.
3. Each variant → **Share** → copy the checkout link → `LEMON_CHECKOUT_STARTER_URL` / `LEMON_CHECKOUT_PRO_URL`. Variant IDs → `LEMON_VARIANT_STARTER_ID` / `LEMON_VARIANT_PRO_ID`.
4. **Settings → Webhooks → +**: URL `https://YOUR-APP.vercel.app/api/webhooks/lemonsqueezy`, a signing secret (→ `LEMONSQUEEZY_WEBHOOK_SECRET`), events: all `subscription_*` + `order_created`.
5. Test: open the portal → Account → Subscribe → pay with test card `4242 4242 4242 4242` → client flips to **active**.

## 7. Better openers (optional, free)
aistudio.google.com → **Get API key** → `GEMINI_API_KEY`, set `LLM_PROVIDER=gemini`.
