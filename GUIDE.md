# Daure: the complete guide

Written 12 October 2026. This file explains everything that was built, how it is connected, how to use it every day, and how to fix or move it yourself.

- **Keys and passwords** are NOT in this file. They are in `SECRETS.local.md`, in the same folder. That file stays on your computer only and is never uploaded to GitHub.
- Each section starts with plain language. The "Technical" notes underneath are for you or a developer later.

---

## 1. What Daure is, in one minute

Daure sells a weekly list of **Shopify stores that are paying for Facebook and Instagram ads right now**. Each lead in the list has:

- the store's website and brand name
- how many ads they are running, and when the latest one started
- which common tools their store is missing (email marketing, SMS, reviews, live chat)
- a contact email or Instagram
- a ready-made first line for a sales message

**Who buys it:** marketing agencies and freelancers who sell services to online stores. A store paying for ads has money to spend, and a missing tool tells the agency exactly what to pitch.

**Price:** three plans, all set in `apps/web/lib/plans.ts` (change them there and the website, portal, admin and emails all update):

| Plan | Price | Niches | Leads a month | Delivery | First line |
|---|---|---|---|---|---|
| Starter | $49 | 1 | up to 250 | Monday email | ready-made template |
| Pro | $129 | 3 | up to 1,000 | Monday email | written per brand by AI |
| Agency | $299 | 10 | up to 3,000 | email every morning | written per brand by AI, plus new niches within 48 hours and priority support |

Only leads with an email count toward the monthly number, and those are delivered first. When a client reaches their limit, the Logs page shows a warning.

**Where it lives:** https://daure.in

"Daure" is a temporary name. Once the business earns money you plan to switch to a new name and domain. Section 10 explains exactly how.

---

## 2. Your accounts (who does what)

Think of the business as a small shop:

- **Vercel** is the building (it runs the website).
- **Supabase** is the filing cabinet (the database plus the logins).
- **Apify** is the researcher who goes out and finds the stores.
- **Resend** is the courier for outgoing mail.
- **ImprovMX** is the mail forwarder for incoming mail.
- **GoDaddy** owns the shop's address (daure.in).
- **GitHub** keeps a safe copy of the blueprints (the code).

| Service | What it does for Daure | Account / how you log in | Browser it's open in |
|---|---|---|---|
| **Vercel** (vercel.com) | Hosts the website, runs the nightly and Monday jobs | Account `aryanbchhetry28-9897`. Project name `adsignal-leads` (the old name; it doesn't matter) | Your aryanbchhetry28 browser |
| **Supabase** (supabase.com) | Database (clients, leads, logs) and the email login system | Organisation "aryanbiswa's Org", project `side-hustle` | aryanbchhetry28 browser |
| **Apify** (apify.com) | Runs the scanner that finds the stores. $5 free credit per month | Username `holographic_lighter` | aryanbchhetry28 browser |
| **Resend** (resend.com) | Sends all emails *from* support@daure.in | Google login, aryanbchhetry28@gmail.com | aryanbchhetry28 browser |
| **ImprovMX** (improvmx.com) | Forwards every email sent *to* anything@daure.in into your Gmail | aryanbchhetry28@gmail.com | aryanbchhetry28 browser |
| **GoDaddy** (godaddy.com) | Where daure.in is registered and where its DNS settings live | daureofficial@gmail.com | The "daure" browser |
| **GitHub** (github.com) | Backup of all the code | Repo `aryanbiswa/side-hustle-platform` (private) | n/a |
| **Gmail** | Where everything arrives: alerts, sample requests, replies | aryanbchhetry28@gmail.com | n/a |

---

## 3. How everything connects

```
                          daure.in  (GoDaddy holds the address book / DNS)
                              |
 Visitor or client  --->  WEBSITE on Vercel  <--->  DATABASE + LOGINS on Supabase
                              |      ^
          "Run scan" or 03:00 |      | "scan finished, here are the results" (webhook)
                              v      |
                         SCANNER on Apify  --->  Facebook Ad Library + each Shopify store (public data)

 Emails OUT:  Website ---> Resend ---> client's inbox      (sent as support@daure.in)
 Logins OUT:  Supabase ---> Resend ---> person's inbox     (sent as support@daure.in)
 Emails IN:   anyone ---> anything@daure.in ---> ImprovMX ---> your Gmail
```

**In plain words:**

1. Someone visits **daure.in**. GoDaddy's settings point that name to Vercel, so Vercel shows them the website.
2. When a scan runs, the website asks **Apify** to search Facebook's public ad library for stores in each client's niche.
3. Apify checks each store: is it Shopify, which apps does it use, and does it publish a contact email.
4. When Apify finishes, it **calls the website back** (this is called a webhook). The website saves the new leads in **Supabase** and copies the right ones to each client.
5. Every **Monday**, the website emails each client their new leads through **Resend**. Agency clients get this email every morning.
6. When anyone writes to **support@daure.in** (or any@daure.in), **ImprovMX** forwards it to your Gmail.

---

## 4. Daily use

### Log in to your admin
1. Open **https://daure.in/login**
2. Type `aryanbchhetry28@gmail.com`, then click **Email me a login link**.
3. Open Gmail and click the link in the email from support@daure.in. Open it in the same browser.
4. You land on **https://daure.in/admin**. If you ever land on the client page instead, change the address to `/admin`.

### What each admin page shows
| Page | What it's for |
|---|---|
| **Overview** | Money in (revenue, monthly recurring), API spend, profit, scans today, leads delivered, a 14-day leads chart, recent scans, and an activity feed |
| **Samples** | Everyone who asked for 10 free leads: was the email delivered, follow-ups sent and the next one (with a preview), replies, and a one-click **Make client** with the plan |
| **Outreach** | Finding YOUR clients: agencies found for you, an email written for each, select and send from your Gmail, follow-ups, and replies (section 14) |
| **Scrapers** | The **Run now** button, the scanner's settings, and the history of every scan with its cost |
| **Clients** | Add a client, edit their niches, change status (trial / active / paused / cancelled), and send them a portal invite |
| **Logs** | Everything that happened: scans, imports, emails, errors, sample requests |

### When someone asks for a free sample on the website
- They see 10 brands on the page straight away.
- They get an email from support@daure.in with the full rows (contacts and first lines). **Admin, then Samples** shows "Sent" with the date, or the error if it failed (then click **Send the 10 leads**).
- **You get an email:** "New sample request: their@email".
- **Follow-ups happen on their own:** every 2 days, 4 emails in total, sent at 14:00 UTC from "Aryan from Daure" (support@daure.in):
  1. Did the leads help, plus both plans and prices.
  2. Three more real brands from their niche that weren't in the sample.
  3. Which niches do your clients sell in?
  4. A short last email.
- They stop by themselves when the person replies (if your sending email is connected in Outreach), clicks **Unsubscribe**, or becomes a client. You can also click **Stop**, **Send next now** or **Restart follow-ups**. Change the timing in **Samples, then Follow-up settings**.
- **When they want to buy:** pick **Starter**, **Pro** or **Agency** next to their name and click **Make client**. They're added to Clients as "trial" and get their login email straight away. When they've paid, set them to **active** on Clients.

### When someone agrees to pay
1. **Admin, then Clients, then Add a client.** Enter their email, plan, and niches. Niches are search words like `candles, skincare, dog treats`, separated by commas.
2. Take payment. For now that means an invoice (PayPal or Wise) until we set up payments together.
3. Set their status to **active**.
4. Click **Invite**. They get an email from support@daure.in called "Your Daure lead list is ready". The button logs them straight into daure.in/portal. It works once and expires after 1 hour. After that they log in any time at daure.in/login.

### What runs automatically
| When | What happens | Condition |
|---|---|---|
| Every night at 03:00 UTC (08:30 India time) | A scan runs for all active clients' niches | Only if at least one client is **active**, so free credit isn't wasted |
| Every day at 13:00 UTC (18:30 India time) | Mondays: every client gets an email with their new leads. Other days: only Agency clients | Only clients with new leads |
| Every day at 14:00 UTC (19:30 India time) | Follow-ups to people who asked for a free sample | Only those due (every 2 days, up to 4) |
| When a scan fails twice in a row | You get an alert email | |

### Running a scan by hand
- **Admin, then Scrapers, then Run now.** Leads appear 2 to 4 minutes later.
- Each scan costs about $0.20 to $0.40 of Apify's $5 monthly free credit. The credit resets on the 4th of every month.
- Each scan searches a slightly different version of the niche (for example "candles", then "candles sale", then "handmade candles") so you keep getting new brands.

---

## 5. What we built, step by step (the story)

| # | Step | Plain language | Technical |
|---|---|---|---|
| 1 | Research (Phase 0) | Looked at which data people pay for on Apify's store and picked "Shopify brands running Meta ads" | `research/PHASE0_REPORT.md`, store sweep scripts and CSVs |
| 2 | The scanner | Built a robot that finds advertisers in Facebook's Ad Library, then visits each store to check Shopify, apps and emails | Apify actor `holographic_lighter~dtc-active-advertisers` (TypeScript, Crawlee). It calls the `curious_coder/facebook-ads-library-scraper` actor, then checks `/meta.json` and `/products.json`, fingerprints apps, dedupes in key-value store `dtc-advertisers-seen`. Code: `packages/scrapers/dtc-active-advertisers` |
| 3 | The database | Made the filing cabinet: clients, leads, scans, payments, logs | Supabase Postgres, `packages/db/migrations/0001_init.sql`. Row-level security means clients can only ever read their own leads; admins read everything |
| 4 | The website | Landing page, admin dashboard, client portal, legal pages | Next.js 16 app in `apps/web` |
| 5 | Connecting them | The website starts scans and Apify reports back automatically | `lib/apify.ts` starts runs with a webhook to `/api/webhooks/apify?secret=...`, and `lib/runs.ts` imports results |
| 6 | Going live | Put the website on the internet | Vercel project `adsignal-leads`, root directory `apps/web`, crons in `apps/web/vercel.json` |
| 7 | Redesign | Warm off-white and orange look. No gradients, pill buttons, emoji, fake numbers, or em dashes | `apps/web/app/globals.css` design tokens |
| 8 | Quality fixes | Removed developer and agency emails from leads, made the export only include your own leads, hid secrets in logs, added the cost guard | See PROGRESS.md |
| 9 | Backup | Uploaded all code to GitHub | `git push`. Your login is remembered by Git Credential Manager |
| 10 | New name and domain | Renamed AdSignal to Daure and moved to daure.in | Name in env `NEXT_PUBLIC_BRAND_NAME`. Domain added to Vercel via a TXT ownership check at GoDaddy |
| 11 | Email | Sending from support@daure.in, receiving into Gmail, login emails to anyone | Resend (DKIM and SPF), ImprovMX (MX), Supabase custom SMTP. Details in section 6 |

Everything was tested live:
- the scan, webhook and import (142 real leads)
- the sample email
- the admin alert
- forwarding to Gmail
- a full client login from a non-Gmail address (that test account was deleted afterwards)

---

## 6. How the emails work

### 6a. Sending (website to the world)

**Plain:** a website can't post letters by itself, so it hands every email to a courier company, **Resend**. To stop people faking emails, inboxes like Gmail check that the courier is allowed to deliver for daure.in. We proved that by adding special lines at GoDaddy, like a signed permission slip. That's why our emails land in the inbox and not in spam.

**Technical:**
- **Website emails** (samples, Monday digest, alerts) go through `apps/web/lib/email.ts`. It POSTs to `https://api.resend.com/emails` using `RESEND_API_KEY`, from `EMAIL_FROM = Daure <support@daure.in>`.
- **Login and invite emails** are sent by Supabase itself, via **custom SMTP**:
  - host `smtp.resend.com`
  - port `465`
  - username `resend`
  - password: a second Resend key named `supabase-login-emails`
  - sender `support@daure.in`, name `Daure`
- **Resend DNS records at GoDaddy:**
  - `resend._domainkey` TXT is the DKIM signature key.
  - `send` and `rsend` CNAMEs point to Resend's servers (`*.forge.rmta.net`). They handle the return path and SPF for bounces.
- **Region:** North Virginia (us-east-1).

### 6b. Receiving (world to your Gmail)

**Plain:** daure.in has no mailbox of its own. Instead, the GoDaddy settings say "mail for daure.in goes to ImprovMX". ImprovMX has one rule, **"anything @daure.in goes to aryanbchhetry28@gmail.com"**. So support@, hello@, aryan@ and anything else all land in your Gmail. It's free.

**Technical:**
- MX records `@`:
  - `mx1.improvmx.com` (priority 10)
  - `mx2.improvmx.com` (priority 20)
- SPF TXT `@`: `v=spf1 include:spf.improvmx.com ~all`
- ImprovMX alias `*` (catch-all) goes to aryanbchhetry28@gmail.com.

### 6c. Replying as support@daure.in (optional, later)

Right now, when you reply from Gmail, the reply comes from your Gmail address. To reply *as* support@daure.in:

1. In Resend, create another API key (Sending access).
2. In Gmail, go to **Settings (gear icon), See all settings, Accounts and Import**.
3. Next to **Send mail as**, click **Add another email address**.
4. Enter name `Daure` and email `support@daure.in`. Untick "Treat as an alias". Click **Next Step**.
5. Enter SMTP server `smtp.resend.com`, port `465`, username `resend`, and the new key as the password. Choose **Secured connection using SSL**.
6. Gmail emails a confirmation code to support@daure.in. ImprovMX forwards it to your inbox. Enter the code.
7. When you reply, choose support@daure.in in the **From** dropdown.

---

## 7. Every DNS record on daure.in (at GoDaddy)

**Plain:** DNS is the internet's address book. Each line tells the world where to find something about daure.in. Don't delete these unless you are moving domains.

| Type | Name | Value | Why it's there |
|---|---|---|---|
| A | @ | 216.198.79.1 | daure.in opens the website on Vercel |
| CNAME | www | cname.vercel-dns.com | www.daure.in also reaches Vercel, which redirects it to daure.in |
| TXT | _vercel | vc-domain-verify=daure.in,... and vc-domain-verify=www.daure.in,... | Proves to Vercel that you own the domain. It moved the domain from your old DAURÉ project |
| TXT | resend._domainkey | p=MIGf... (long key) | Resend's signature (DKIM), so emails aren't spam |
| CNAME | send | send.forge.rmta.net | Resend sending (return path and SPF) |
| CNAME | rsend | rsend.forge.rmta.net | Resend sending |
| MX | @ | mx1.improvmx.com (10) | Incoming mail goes to ImprovMX |
| MX | @ | mx2.improvmx.com (20) | Backup for incoming mail |
| TXT | @ | v=spf1 include:spf.improvmx.com ~all | Allows ImprovMX to forward |
| TXT | _dmarc | v=DMARC1; p=quarantine; ... | Was already there from GoDaddy. Tells inboxes what to do with fake daure.in mail |
| NS, SOA, _domainconnect | | GoDaddy's own | Leave alone |

---

## 8. Settings the website uses (Vercel environment variables)

Where to find them: **vercel.com, then project `adsignal-leads`, then Settings, then Environment Variables.** After changing any of them you must **redeploy** (section 11, "Redeploy").

| Name | What it is | Secret? |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | The website's own address: `https://daure.in` | No |
| `NEXT_PUBLIC_BRAND_NAME` | The product name shown everywhere: `Daure` | No |
| `EMAIL_FROM` | Who emails come from: `Daure <support@daure.in>` | No |
| `CONTACT_EMAIL` | The address shown in the footer and legal pages: `support@daure.in` | No |
| `ADMIN_EMAIL` | Where alerts and sample notifications go: your Gmail | No |
| `NEXT_PUBLIC_SUPABASE_URL` | Address of the database | No |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public key for logins in the browser | No (meant to be public) |
| `SUPABASE_SECRET_KEY` | Full-power database key | **YES** |
| `APIFY_TOKEN` | Lets the website start scans on your Apify account | **YES** |
| `APIFY_WEBHOOK_SECRET` | Password Apify uses when reporting back | **YES** |
| `CRON_SECRET` | Password for the nightly and Monday jobs | **YES** |
| `RESEND_API_KEY` | Lets the website send email (send-only key `daure-website`) | **YES** |
| `LLM_PROVIDER` | `template` for now. Set `gemini` plus `GEMINI_API_KEY` for AI-written first lines | No |
| `GMAIL_USER` | The Gmail address outreach emails are sent from (section 14) | No |
| `GMAIL_APP_PASSWORD` | The 16-letter Gmail app password for that address. It can send and read that Gmail | **YES** |

The same values for running the site on your own computer are in `apps/web/.env.local`, which is never uploaded.

---

## 9. Keys and passwords

All values are in **`SECRETS.local.md`** in this folder. Rules:

- Never paste that file or its keys into a public place, a chat, or a GitHub upload. It is already excluded from Git.
- If a key leaks, **rotate** it, meaning make a new one and delete the old one. Section 11 has the steps for each.
- Account passwords for Vercel, Supabase, GoDaddy and the others are yours and were never seen by Claude. Most of these accounts use "Sign in with Google" or GitHub.

---

## 10. RUNBOOK: switch from daure.in to a new domain and name

Follow these in order, word by word. In the steps, **NEWDOMAIN.com** means your new domain and **NewName** means your new product name. Do it on a quiet day. Expect about 1 hour, plus waiting time for DNS.

### Step 0: before you start
- Buy the new domain at any registrar (GoDaddy, Namecheap, Cloudflare, Porkbun). That registrar is where you'll add the "DNS records" below.
- Keep daure.in for at least 3 months after the switch, so old links and emails still work.

### Step 1: put the website on the new domain (Vercel)
1. Go to **vercel.com**, log in, and open the project **adsignal-leads**.
2. Click **Settings**, then **Domains** in the left menu.
3. Click **Add Domain**, type `NEWDOMAIN.com`, and click **Add**. If Vercel asks, choose **Add www.NEWDOMAIN.com and redirect to NEWDOMAIN.com**.
4. Vercel shows the records it needs, usually:
   - **A** record, name `@`, value `216.198.79.1` (use exactly what Vercel shows)
   - **CNAME** record, name `www`, value `cname.vercel-dns.com`
   - Sometimes a **TXT** record named `_vercel` (only if the domain was used on another Vercel account)
5. Open your registrar's DNS page for NEWDOMAIN.com. On GoDaddy that's **My Domains, then click the domain, then DNS, then Add New Record**. Add those records exactly and save. If an A record for `@` already exists (a parking page), **edit** it instead of adding a second one.
6. Back in Vercel, wait until both domains show **Valid Configuration**. This takes 5 to 30 minutes, sometimes longer.

### Step 2: change the website's name and address (Vercel settings)
1. In the same project, go to **Settings, then Environment Variables**.
2. For each line below, click the **three dots (...)** next to the variable, then **Edit**, change the value, then **Save**:
   - `NEXT_PUBLIC_SITE_URL` becomes `https://NEWDOMAIN.com`
   - `NEXT_PUBLIC_BRAND_NAME` becomes `NewName`
   - `EMAIL_FROM` becomes `NewName <support@NEWDOMAIN.com>`
   - `CONTACT_EMAIL` becomes `support@NEWDOMAIN.com`
3. **Don't redeploy yet.** Do Steps 3 to 5 first, so email works the moment the new version goes live.

### Step 3: sending email from the new domain (Resend)
1. Go to **resend.com**, log in, click **Domains**, then **Add domain**.
2. Type `NEWDOMAIN.com`. Open **Advanced options** and set Region to **North Virginia (us-east-1)**. Click **Add domain**.
3. Click **Manual setup**. Resend shows 3 records: one **TXT** named `resend._domainkey` and two **CNAME**s named `send` and `rsend`. Each one has a **copy** icon.
4. Add all 3 at your registrar (same DNS page as Step 1). Copy each value with the copy icon. Never retype the long key by hand.
5. Back in Resend, click **I've already added the records**. Wait until the status says **Verified**.
6. You can keep using the same API key, because `daure-website` covers "All domains". No change is needed in Vercel for the key.

### Step 4: receiving email on the new domain (ImprovMX)
1. Go to **app.improvmx.com** and log in.
2. In the box at the bottom ("Add new domain"), type `NEWDOMAIN.com` and click **Add Domain**.
3. It creates a `*` alias that forwards to your Gmail. Check it says `aryanbchhetry28@gmail.com`.
4. At your registrar, add:
   - **MX**, name `@`, priority `10`, value `mx1.improvmx.com`
   - **MX**, name `@`, priority `20`, value `mx2.improvmx.com`
   - **TXT**, name `@`, value `v=spf1 include:spf.improvmx.com ~all`
   - If the registrar already has MX records (for example its own email), **delete** those first.
   - If a TXT starting with `v=spf1` already exists, edit it instead of adding a second one. A domain may only have one SPF line.
5. In ImprovMX, click **Setup** next to the domain. All 3 lines should show a green tick.
6. On the free plan ImprovMX allows **one** domain. If it refuses, first delete daure.in from ImprovMX (**Settings, then Delete domain**), or pay $9 for one month during the overlap.

### Step 5: logins on the new domain (Supabase)
1. Go to **supabase.com**, open the project **side-hustle**, then **Authentication** in the left menu.
2. Click **URL Configuration**.
   - **Site URL:** replace it with `https://NEWDOMAIN.com`, then click **Save changes**.
   - Under **Redirect URLs**, click **Add URL**, type `https://NEWDOMAIN.com/**`, and click **Save URLs**. Keep the daure.in one for now.
3. Click **Emails** in the left menu, then the **SMTP Settings** tab.
   - **Sender email address:** `support@NEWDOMAIN.com`
   - **Sender name:** `NewName`
   - Leave host, port, username and password as they are.
   - Click **Save changes**.

### Step 6: go live (redeploy)
1. In Vercel, open the project and click **Deployments**.
2. On the top (newest) deployment, click the **three dots (...)**, then **Redeploy**, then **Redeploy** again to confirm.
3. Wait about 2 minutes until it says **Ready**.

### Step 7: send old visitors to the new domain
1. In Vercel, go to **Settings, then Domains**. Find `daure.in` and click **Edit**.
2. Change it to **Redirect to Another Domain**, choose `NEWDOMAIN.com`, pick **308 Permanent Redirect**, and save.
3. Leave daure.in's email records (Resend and ImprovMX) in place for a few months, so replies to old emails still reach you.

### Step 8: test everything (about 10 minutes)
1. Open `https://NEWDOMAIN.com`. The new name shows in the top left and in the browser tab.
2. Open `https://www.NEWDOMAIN.com`. It should jump to the version without www.
3. Open `https://daure.in`. It should jump to NEWDOMAIN.com.
4. Go to `https://NEWDOMAIN.com/login`, request a link for your Gmail, and click it. You reach the admin.
5. On the home page, request a free sample with your Gmail. You get the leads email from support@NEWDOMAIN.com and a "New sample request" email.
6. From any other email account, send a message to `test@NEWDOMAIN.com`. It arrives in your Gmail.
7. In Admin, go to **Scrapers, then Run now**. After about 4 minutes, Logs shows "Imported ...". This proves Apify can reach the new address.
8. Check the footer and the Terms and Privacy pages show the new name and support@NEWDOMAIN.com.

### What does NOT need changing
- **Apify:** the website gives Apify its address on every scan, so the new domain is picked up automatically.
- **The scheduled jobs:** Vercel runs them inside the project, whatever the domain.
- **The database, leads and clients:** untouched.
- **GitHub and the code:** nothing to change. The name and domain come from the settings in Step 2.
- **Optional:** the favicon (`apps/web/app/icon.svg`) is three bars with no letters, so it works with any name.
- **Outreach sign-off:** your outreach emails end with "Daure, daure.in". Change it in **Admin, then Outreach, then Outreach settings, then Sign-off**, then Save (this also rewrites unsent emails).

---

## 11. Small runbooks

### Redeploy (after changing a setting)
1. Go to **vercel.com, open adsignal-leads, then Deployments**.
2. On the newest deployment, click **...**, then **Redeploy**, then **Redeploy**.

### A login email doesn't arrive
1. Check Gmail's spam folder.
2. In Supabase, go to **Authentication, then Emails, then SMTP Settings**. "Enable custom SMTP" must be on.
3. In Resend, open **Logs** to see whether the email was sent or rejected.
4. Wait 60 seconds between requests. Supabase blocks repeated requests to the same address within a minute.

### Website emails stop (samples or Monday digests)
1. In Admin, open **Logs** and look for "Resend 4xx" errors.
2. If Resend says the key is invalid:
   - Go to **resend.com, then API keys, then Create API key**, with Sending access.
   - Paste the new key into Vercel's `RESEND_API_KEY`.
   - Redeploy.

### Rotate a leaked key
| Key | Where to make a new one | Where to paste it |
|---|---|---|
| Resend (website) | resend.com, then API keys, then Create (Sending access). Delete the old one | Vercel `RESEND_API_KEY`, then redeploy |
| Resend (Supabase logins) | Same, a separate key | Supabase, then Authentication, then Emails, then SMTP Settings, then Password |
| Apify token | apify.com, then Settings, then API & Integrations | Vercel `APIFY_TOKEN`, then redeploy |
| Supabase secret key | Supabase, then Project Settings, then API Keys, then create a new secret key, then delete the old one | Vercel `SUPABASE_SECRET_KEY`, then redeploy |
| Webhook or cron secret | Make up any long random text (40+ characters) | Vercel `APIFY_WEBHOOK_SECRET` or `CRON_SECRET`, then redeploy |
| Outreach email password | myaccount.google.com/apppasswords: delete the "Daure" one, create a new one | Admin, then Outreach, then Your sending email, then Use a different email |

### Out of Apify credit
- Free credit is $5 per month and resets on the 4th.
- Until then, scans fail with a credit error (Logs shows it, and you get an alert email).
- Either wait, or add a paid plan on apify.com (ask yourself first whether clients cover it).

### Scans keep failing
1. Check Admin, then Logs.
2. Open the run on apify.com, then **Runs**, and read its log.
3. The source actor (`curious_coder/facebook-ads-library-scraper`) sometimes breaks when Facebook changes its pages. Usually it's fixed by its author within days.

---

## 12. Costs right now

| Item | Cost |
|---|---|
| Vercel (Hobby) | Free |
| Supabase (Free) | Free. Pauses after 7 days with zero activity; scans and logins count as activity |
| Apify | $5 per month free credit. About $0.20 to $0.40 per store scan. Agency finder: about $0.04 per run (8 Google pages), about $1.10 a month if it runs nightly |
| Gmail (outreach) | Free. Daure caps you at 20 emails a day by default |
| Resend | Free up to 3,000 emails per month |
| ImprovMX | Free (1 domain) |
| daure.in | Your existing GoDaddy renewal |
| GitHub | Free |

---

## 13. Still to do
1. **Payments:** Paddle is built in (section 15). It switches on once your Paddle account is approved and the keys are in Vercel. Until then, invoice by PayPal or Wise and mark the client "active".
2. **Get the first clients.** Use Admin, then Outreach (section 14). `OUTREACH.md` has the sales advice.
3. **Optional:** a Gemini key for AI-written first lines (section 8).
4. **Optional:** reply as support@daure.in from Gmail (section 6c).

---

## 14. Outreach: how Daure finds YOUR clients

**Plain:** Daure now also looks for its own customers. It searches Google for small agencies that sell services to Shopify stores, visits each agency's website to find a public email, and writes a short email for each one that quotes real numbers from your lead lists ("59 skincare brands running Meta ads whose stores are missing email or SMS marketing"). You read the emails, tick the ones you like, click Send, and they go out from your Gmail. Replies land in your normal Gmail inbox, and Daure notices them.

### How it works (technical)
| Part | What it does | Where in the code |
|---|---|---|
| Finder | Runs Apify's `apify~google-search-scraper` on Google search URLs (search phrase x country x page depth). Hard cap of $0.50 per run | `lib/outreach.ts` `startAgencySearch` |
| Results | The Apify webhook saves each new website as a "pending" agency, skipping directories, big platforms, press sites, existing clients and duplicates | `ingestAgencyRun`, `BLOCKED` list |
| Website check | Free. Fetches the homepage plus up to 3 contact/about pages, reads emails (including Cloudflare-hidden ones), the founder's first name when stated, the agency type (email/SMS, paid ads, UGC, Shopify/CRO), and skips non-ecommerce, software companies and 150+ person agencies | `inspectAgency`, `crawlPending` |
| Email draft | Picks the niche from the agency's site if it matches your lead pool, else your biggest niche. Uses only stores found in the last 30 days | `draftFirst`, `nicheStats` |
| Sending | Your Gmail, over SMTP with an app password. The browser sends one at a time, 8 to 20 seconds apart, up to the daily limit (default 20) | `lib/gmail.ts` `sendGmail`, `app/admin/outreach/send-queue.tsx` |
| Follow-up | One follow-up after 4 days, sent as a reply in the same Gmail thread with the first email quoted | `draftFollowup`, `sendOne` |
| Replies | Reads your Gmail over IMAP (All Mail, last few days): a reply moves the agency to Replies, "no"/"not interested" closes it, "remove me"/"unsubscribe" marks Do not contact, bounces mark Bounced. Out-of-office replies are ignored. Runs when you open the page, before follow-ups go out, and every night | `checkInbox` |
| Tables | `prospects`, `outreach_messages`, `outreach_settings` (+ `scrape_runs.kind`) | `packages/db/migrations/0002_outreach.sql` |

### One-time setup: add your sending email (10 minutes)
Daure sends from an email you choose and reads that inbox for replies. For Gmail you need an **app password**: a separate 16-letter password that only Daure uses. You can delete it any time without touching your normal password.

1. Decide which email sends. Replies come back to that inbox.
2. **If it's Gmail:** sign in to that Gmail in Chrome.
   - Open **https://myaccount.google.com/signinoptions/twosv**. If 2-Step Verification is **Off**, click **Turn on 2-Step Verification** and follow Google's steps.
   - Open **https://myaccount.google.com/apppasswords**, type `Daure` in **App name**, click **Create**, and copy the 16 letters.
3. Open **daure.in/admin/outreach**. At the top is the box **Your sending email**:
   - **Email provider:** Gmail or Google Workspace (or Zoho, or Other provider with its server names).
   - **Email address:** the address from step 1.
   - **Password:** paste the app password.
   - Click **Test and connect**.
4. Daure logs in to send and to read mail with it. If it works you see "Connected", and the password is saved **encrypted**. If not, it tells you why (most often: you used your normal Gmail password instead of the app password).
5. In the **Your sending email** card, click **Send a test email to myself** and check that inbox.

**Changing or removing it later:** in the **Your sending email** card, click **Use a different email** (tested before it replaces the old one) or **Disconnect** (deletes the saved password).

**Technical:** the password is encrypted with AES-256-GCM before it is stored in the `outreach_mailbox` table. The key is the `APP_ENCRYPTION_KEY` environment variable in Vercel and `.env.local`, never the database. If that key is ever changed, re-enter the password once. `GMAIL_USER` and `GMAIL_APP_PASSWORD` env vars still work as a fallback if nothing is saved.
### Daily routine (about 10 minutes)
1. Open **daure.in/admin/outreach**. Replies are checked automatically.
2. **Replies** tab first. For each reply:
   - They said yes: pick the niche and click **Send 10 free leads**. It goes out as a reply in the same thread.
   - They want to pay: click **Make client**. You land on Clients: invoice them, set **active**, click **Invite**.
   - They said no: click **Not interested**.
3. **Follow-ups due** tab: tick **Select all**, click **Send**, then **Confirm**.
4. **Ready to send** tab: read each email. Fix the name if it looks wrong (or change "Hi David," to "Hi there,"). Untick or **Skip** anything that isn't a real agency. Tick the rest, click **Send**, then **Confirm**. Keep the tab open while it sends.
5. If the box says "N agency websites waiting to be checked", click **Check them now**.

### Finding more agencies
- **Find agencies now** (Agency finder card) runs one search right away: 8 Google pages, about $0.04. New agencies appear within a few minutes; refresh the page.
- To run it every night: **Outreach settings**, tick **Find new agencies every night**, Save. About $1.10 a month.
- When "Searches done" reaches the total, add new search phrases (one per line) in settings, for example `klaviyo agency for beauty brands`.
- Found an agency yourself (LinkedIn, Clutch)? Paste its website in **Add an agency yourself**.
- **No email found** tab: if you find their email on LinkedIn or their contact page, paste it and click **Save**. The email gets written.

### Rules that keep your Gmail safe
- Stay at 20 a day or less for the first month. A new sender who blasts 100 cold emails gets marked as spam.
- Every email ends with "Not relevant? Reply "no" and I won't email you again." Daure honours it automatically.
- US law (CAN-SPAM) expects a postal address in sales emails. Add a business address in **Outreach settings** when you have one.
- Never email the Shopify brands in your lead lists yourself. They are what you sell.

### If something goes wrong
| Problem | Fix |
|---|---|
| "password is wrong" when sending | The app password was deleted or changed. Make a new one and enter it with **Use a different email** |
| "Daily limit reached" | Normal. The rest wait until tomorrow. Change the limit in settings (max 50) |
| "Agency finder: all searches are done" | Add new search phrases in settings |
| A reply wasn't picked up | Click **Check replies**. If the agency replied from a different address, open the Waiting tab and handle it by hand in Gmail |
| Finder runs fail | Admin, then Logs. Usually Apify credit (section 11, "Out of Apify credit") |

## 15. Payments (Paddle)

**Why Paddle:**
- Stripe only accepts new Indian accounts by invitation.
- Dodo Payments bans "lead scraping" businesses.
- Paddle is the "merchant of record": it charges the card, pays US sales tax and EU VAT for you, and sends the money to your Indian bank. The fee is 5% + $0.50 per payment.

**How it works once it's on:**
- Each **homepage** plan card gets a button: "Choose Starter", "Choose Pro" or "Choose Agency". The buyer types their niche, then pays in Paddle's window.
- Paddle tells the website (`/api/webhooks/paddle`), and the website:
  - creates the client with that plan and niche, set to **active**;
  - emails the client their login;
  - records the payment on Overview.
- People you made clients by hand (status trial) see "Pay for Pro" or "Subscribe to..." on their **Plan and billing** page.
- Paying clients get a **Manage billing** link there, to change their card, see invoices or cancel.
- Plan changes, failed cards and cancellations update the client on their own.
- The buyer lands on `daure.in/thanks`.

**Settings in Vercel** (the buttons stay hidden until all of them are set):

| Name | What it is | Secret? |
|---|---|---|
| `NEXT_PUBLIC_PADDLE_ENV` | `sandbox` for testing, `production` for real money | no |
| `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN` | Paddle > Developer tools > Authentication > client-side token | no (public by design) |
| `NEXT_PUBLIC_PADDLE_PRICE_STARTER`, `_PRO`, `_AGENCY` | The `pri_...` id of each price in Paddle > Catalog | no |
| `PADDLE_API_KEY` | Paddle > Developer tools > Authentication > API key | **YES** |
| `PADDLE_WEBHOOK_SECRET` | Paddle > Developer tools > Notifications > the destination's secret key | **YES** |

**In Paddle:**
- Create the notification destination: URL `https://daure.in/api/webhooks/paddle`, with the events `subscription.*` and `transaction.completed`.
- Set the default payment link to `https://daure.in`.
- Add daure.in under Checkout > Website approval.

**Set up on 2026-10-14:**
- **Products and prices:** Daure Starter, Pro and Agency, each with a monthly USD price. The price ids are in Vercel.
- **Webhook:** destination "Daure website", for `subscription.*` and `transaction.completed`, receiving both live and simulation events.
- **Website approval:** daure.in submitted for review.
- **Keys:** the three keys go in through `.env.paddle` (git-ignored). A helper script saves them to Vercel and deletes the file.
  Saved on 2026-10-14. A signed Paddle test event came back 200.
- **Last switch:** once Paddle approves daure.in, set `NEXT_PUBLIC_PADDLE_CHECKOUT=on` in Vercel and redeploy. That makes the pay buttons appear. Before approval a checkout would fail, so they stay hidden.
- **The API key expires** (the date shows in Paddle > Authentication). Make a new one before then; otherwise email lookups and the "Manage billing" link stop working.

## 16. Safety and legal (what protects you)

**Hackers and data leaks**
- Every database table refuses reads and writes from the public website key (tested 2026-10-14). Clients only ever see their own leads.
- Secret keys live only on the server. A scan of the live JavaScript found none.
- Browser protection headers are set on every page: CSP, HSTS, no framing, no sniffing. Admin, portal and API responses are never cached.
- Login uses one-time email links, so there are no passwords to steal. After login, the site only redirects to its own pages.
- Webhooks check signatures: Paddle signs with HMAC and has a 5-minute replay window; Apify uses a shared secret. Cron jobs need `CRON_SECRET`.
- The CSV export can't carry spreadsheet formulas (a store named "=..." can't run code in a client's Excel).
- Mailbox passwords are encrypted with AES-256-GCM. Card details never touch us; Paddle handles them.

**Bots**
- The free-sample form only accepts posts from daure.in.
- It has a hidden trap field that bots fill in and people never see.
- Limits: 3 requests a day per visitor, 2 a day per email, and 40 an hour overall. Visitor IPs are stored only as a salted hash.

**Legal**
- **Paddle** is the Merchant of Record: they collect sales tax and VAT, and handle cards and chargebacks. The Terms say so in Paddle's required wording.
- **Refunds:** 14-day money-back guarantee, matching Paddle's buyer terms.
- **/remove:** any business can delete itself, and its domain goes on a do-not-collect list that scans and the agency finder skip. This page is also the "Do not sell or share my information" link in the footer (CCPA).
- **Privacy policy** covers the data sources, removal, IP hashing, Paddle, retention and rights under the DPDP Act, GDPR and CCPA.
- **CAN-SPAM:** every sales email and sample follow-up carries an opt-out and your postal address. Sending pauses until the address is set in Outreach settings.
- **Customers** must follow anti-spam law, honor opt-outs and only use the data for B2B (Terms section 4).

**Your part:** keep the postal address current, answer privacy emails within 30 days, and never buy email lists or add people who didn't come from a public business page.

