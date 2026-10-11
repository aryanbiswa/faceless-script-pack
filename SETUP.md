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

## Daily use
- Admin: https://adsignal-leads.vercel.app/admin. Log in at /login with aryanbchhetry28@gmail.com.
- Add a client: Admin → Clients → Add a client (email, plan, niches). Set status to active once they pay.
- Run a scan anytime: Admin → Scrapers → Run now (~$0.20 of Apify credit). Leads appear 2 to 4 minutes later.
- Nightly scans start automatically once one client is active.

## Remaining steps (need you)
1. **Resend (email)**:
   - resend.com → sign up → API Keys → create.
   - Add `RESEND_API_KEY` in Vercel → Project → Settings → Environment Variables, then redeploy.
   - Without a verified domain it only delivers to your own email.
   - For clients: add a domain (~$10/yr), set `EMAIL_FROM=AdSignal <hello@yourdomain.com>`.
   - Also enter Resend's SMTP details in Supabase → Authentication → Emails → SMTP, so portal invites reach any address.
2. **Payments**: to do together, step by step. Until then, invoice by Wise/PayPal and mark the client active.
3. **Optional, AI first lines**: aistudio.google.com → Get API key → Vercel env `GEMINI_API_KEY` and `LLM_PROVIDER=gemini`.
4. **Optional, contact address**: Vercel env `CONTACT_EMAIL` to show a different email in the footer and legal pages.
