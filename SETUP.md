# Setup status and remaining steps

## Already done
- **Supabase** project `side-hustle`:
  - schema applied
  - Site URL https://adsignal-leads.vercel.app
  - redirect URLs for production and localhost
  - you are admin
- **Apify**: actor `holographic_lighter~dtc-active-advertisers` deployed (`npx apify-cli push` from `packages/scrapers/dtc-active-advertisers` to update it).
- **Vercel**: project `adsignal-leads`, root directory `apps/web`, environment variables set, crons active.
  - Redeploy from the repo root: `npx vercel deploy --prod`.
- **GitHub**: private repo `aryanbiswa/side-hustle-platform` created, remote `origin` added.
  - Push once from a normal terminal (`git push -u origin main`). It opens a GitHub sign-in in your browser.

- **Domain daure.in** (GoDaddy, DNS managed there): points to the Vercel project; www redirects to the apex.
  - Product renamed to Daure (`NEXT_PUBLIC_BRAND_NAME`; rename later = change it plus `NEXT_PUBLIC_SITE_URL`, add the new domain, redeploy).
  - Supabase Site URL https://daure.in plus redirect `https://daure.in/**`.
- **Email**: Resend domain daure.in verified (DKIM `resend._domainkey`, CNAMEs `send` and `rsend`), sender `Daure <support@daure.in>`.
  - Key `daure-website` (sending only) is in Vercel and `.env.local`.
  - Supabase custom SMTP uses smtp.resend.com:465, user `resend`, with a separate key `supabase-login-emails`.
- **Inbound**: ImprovMX forwards every @daure.in address (catch-all) to aryanbchhetry28@gmail.com (MX mx1/mx2.improvmx.com, SPF include:spf.improvmx.com).

## Daily use
- Admin: https://daure.in/admin. Log in at https://daure.in/login with aryanbchhetry28@gmail.com.
- Add a client: Admin → Clients → Add a client (email, plan, niches). Set status to active once they pay.
- Run a scan anytime: Admin → Scrapers → Run now (~$0.20 of Apify credit). Leads appear 2 to 4 minutes later.
- Nightly scans start automatically once one client is active.

## Remaining steps (need you)
1. **Payments**: to do together, step by step. Until then, invoice by Wise/PayPal and mark the client active.
2. **Optional, AI first lines**: aistudio.google.com → Get API key → Vercel env `GEMINI_API_KEY` and `LLM_PROVIDER=gemini`.
