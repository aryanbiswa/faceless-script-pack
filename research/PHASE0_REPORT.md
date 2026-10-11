# Phase 0 — Market Research Report

**Date:** 2026-10-11 · **Author:** Claude Code for Aryan
**Raw data:** `research/data/store_sweep.csv` / `.json` (60 niche keywords × top 100 actors each, pulled from the public Apify Store API). Re-run with `python research/scripts/store_sweep.py`.

---

## TL;DR

1. **Pick #1: "Shopify brands running ads right now" (DTC Active Advertisers).** Demand is huge: Meta Ad Library scrapers have roughly **18,000 monthly users** on Apify. Almost nobody turns that raw ad data into contactable, Shopify-verified leads (the 2 actors that try have 2–5 users). These leads are also the exact customers for **Phase 3 (AI video ads)**, so the scraper feeds two engines.
2. **Pick #2: "First GTM Hire Radar".** Startups posting their *first* SDR, AE, marketer or RevOps role, with funding attached. Easiest and most reliable build (ATS boards expose public JSON APIs). Nobody classifies "first hire" well.
3. **Pick #3: "B2B Ad Spenders".** Companies currently running LinkedIn and Google ads. It has strong price power with B2B agencies, but the build is harder.

**Strategic finding:** the Apify Store now lists **21,000+ actors**. Government open-data niches (SEC Form D, FMCSA, building permits, state business filings) are **flooded with AI-generated clones that almost nobody uses**. For example, "sec form d" returns 1,123 matching actors whose top 100 have only 99 monthly users *combined*. Store demand sits with platform scrapers (Google Maps, ad libraries, jobs, social). So:
- **The lead service is the main money engine.** Two clients at $49–129/mo reach the $100/mo goal.
- **The Store is a second distribution channel.** Revenue there should be estimated conservatively, and the listing should be titled and SEO'd around the high-volume keyword (e.g. "Facebook Ads Library"), not a niche phrase.

---

## Method

| Source | What I did |
|---|---|
| Apify Store API (`api.apify.com/v2/store`) | Swept 60 niche keywords and recorded users (7/30/90-day), ratings, review counts, 30-day run failure rates and PPE prices for the top 100 actors per keyword. This is more reliable than eyeballing the Store UI. |
| Apify blog/docs | Monetization rules: pay-per-event (PPE) economics and the rental sunset. |
| Web search | Competitor SaaS pricing (StoreLeads, StoreCensus, TheirStack), Fiverr/Upwork list-selling gigs, platform anti-bot changes, YouTube policy and API rules. |
| Browser | Tried to read actor **Issues/Reviews** tabs. They render client-side and the text came back empty, so issue-tab evidence is missing (see *Limitations*). I used the 30-day **failure rate** from the API as the "broken actor" signal instead. |

**How to read "monthly users":** this is Apify's `totalUsers30Days` for an actor. Benchmarks: a healthy niche leader has 100–1,000. The giants (Google Maps by compass) have 40,000.

### Apify economics you need to know
- **Pay-per-event is now the default.** Rental pricing was sunset on **Sep 30, 2026** ([Apify blog](https://blog.apify.com/migrating-to-pay-per-event-pricing/)).
- **Creator profit = 80% × event revenue − platform costs.** Only users on **paid** Apify plans count toward your profit ([PPE docs](https://docs.apify.com/actors/publishing/monetize/pay-per-event)). Cheap compute per result matters.
- The 98-actor case study ([Apify blog](https://blog.apify.com/building-98-actors-on-apify-store/)) points the same way. Niche and vertical bets beat head-on competition with LinkedIn/Amazon/Instagram scrapers. PPE got **12.7×** more users than compute-priced variants. READMEs should sell use cases, not specs.

---

## Ranked ideas (12)

Scores are 1–5; **Competition: 5 = no good actor exists.** "Store demand" is the sum of monthly users across the top 100 actors for the keyword.

| # | Idea | Demand | Compet. | Build | Fresh | Dual | Price | **Total** | Key evidence |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **Shopify brands actively running Meta/TikTok ads** (DTC Active Advertisers) | 5 | 4 | 3 | 5 | 5 | 5 | **27** | Meta ad-library actors: 18,102 monthly users ([apify](https://apify.com/apify/facebook-ads-scraper) 8,005; [curious_coder](https://apify.com/curious_coder/facebook-ads-library-scraper) 6,638, 4.8★/112). Lead-packaged versions: [leopoldsaint](https://apify.com/leopoldsaint/shopify-active-ads-lead-finder) 2 users, [apivault](https://apify.com/apivault_labs/ad-library-scraper-facebook-tiktok-google-ads) 5. Shopify-list gigs on [Fiverr](https://fiverr.com/raphaelzxs/provide-targeted-b2b-ecommerce-leads) and [Upwork](https://www.upwork.com/services/product/marketing-online-retail-niche-leads-ecommerce-amazon-ebay-shopify-sellers-leads-1820777845385469522) ($29 per 75 leads). StoreLeads export starts at **$250/mo** ([review](https://syncgtm.com/blog/store-leads-review-2026)). |
| 2 | **First GTM Hire Radar** (first SDR/AE/marketer/RevOps + funding) | 4 | 4 | 5 | 5 | 4 | 4 | **26** | ATS actors are many clones with small usage: [Greenhouse Jobs API](https://apify.com/fantastic-jobs/greenhouse-jobs-api) 136/mo, [hiring-intent leads](https://apify.com/samstorm/hiring-intent-lead-scraper) 8/mo at $50/1k, [ATS monitor](https://apify.com/vertaizen/ats-hiring-signals) 1/mo. None detects "first hire". [TheirStack](https://syncgtm.com/blog/theirstack-review) charges $59+/mo for hiring signals. Funded companies are 3–5× likelier to buy software ([Salesforge](https://www.salesforge.ai/blog/how-to-sell-to-recently-funded-companies)). |
| 3 | **B2B Ad Spenders** (companies running LinkedIn and Google ads) | 4 | 3 | 3 | 4 | 4 | 5 | **23** | Google Ads Transparency: 2,418 monthly users; leader [scrapesage](https://apify.com/scrapesage/google-ads-transparency-scraper) 915/mo with **1 review**, and #2 [solidcode](https://apify.com/solidcode/ads-transparency-scraper) rated **1.9★**. LinkedIn ad library: 1,209 monthly users ([silva95gustavo](https://apify.com/silva95gustavo/linkedin-ad-library-scraper) 327). Nobody combines both and enriches into leads. |
| 4 | TikTok Shop new brands and sellers | 4 | 3 | 2 | 5 | 4 | 4 | 22 | 3,082 monthly users. #2 actor [coregent](https://apify.com/coregent/tiktok-shop-product-scraper) has 402/mo but a **33% failure rate**, so users are poorly served. Heavy anti-bot, and seller contact data is hard to get. |
| 5 | FMCSA new trucking authorities (freight factoring and insurance leads) | 2 | 2 | 5 | 5 | 2 | 4 | 20 | Only 95 monthly users across 66 actors ([scrapesage](https://apify.com/scrapesage/fmcsa-trucking-scraper) 14/mo). There is a real service market, but no Store upside. |
| 6 | Upwork client-intent feed (for agencies/freelancers) | 4 | 2 | 2 | 5 | 3 | 3 | 19 | 1,854 monthly users. [neatrat](https://apify.com/neatrat/upwork-job-scraper) is strong (587/mo, 4.8★/33). Cloudflare makes it hard. |
| 7 | Google Maps weak web presence (no site, unanswered reviews) | 4 | 2 | 4 | 2 | 4 | 3 | 19 | [compass](https://apify.com/compass/crawler-google-places) dominates (40,430/mo). No-website clones already exist ([blackfalcon](https://apify.com/blackfalcondata/google-maps-no-website-leads-scraper) 115/mo). |
| 8 | Building permits (roofing/solar/HVAC leads) | 2 | 2 | 3 | 5 | 3 | 4 | 19 | 123 monthly users across 555 matches. One actor with 109 total users now has 0/mo and a 1.0★ rating ([intelscrape](https://apify.com/intelscrape/building-permit-scraper)). Every city portal is different. |
| 9 | Recently funded startups (SEC Form D + news) | 2 | 1 | 5 | 4 | 3 | 3 | 18 | 1,123 matches but only **99 monthly users**. Leader [nexgendata](https://apify.com/nexgendata/startup-funding-tracker) has 17/mo; [logiover](https://apify.com/logiover/sec-edgar-form-d-scraper) is rated 1.0★. Better used as an *enrichment layer* inside #2. |
| 10 | New state business filings (LLC/Corp) | 2 | 2 | 3 | 5 | 3 | 3 | 18 | 242 monthly users. Top US actor [lergassy](https://apify.com/lergassy/us-business-filings) has 24/mo; [4l3c](https://apify.com/4l3c/new-business-filings-scraper) has 4 users total. |
| 11 | Trade-show exhibitor lists | 3 | 2 | 3 | 2 | 3 | 4 | 17 | 372 monthly users. One developer, skython, dominates ([exhibitor-list-scraper](https://apify.com/skython/exhibitor-list-scraper)). Demand is seasonal. |
| 12 | Skool/Whop community owners (creator-economy leads) | 3 | 3 | 3 | 3 | 2 | 2 | 16 | Skool: 385 monthly users ([crustapi](https://apify.com/crustapi/skool-community-scraper) 75/mo). The buyers are low-budget. |

Ideas I checked and dropped (crowded, or demand is for review data rather than leads): Trustpilot/G2/Capterra reviews, Crunchbase clones, YC directory, Wellfound jobs, Etsy, Amazon sellers, App Store, BuiltWith-style tech stack.

---

## Deep dive #1 — DTC Active Advertisers ⭐ recommended

**One line:** every week, a list of Shopify brands that **started or scaled Meta (later TikTok) ads** in the last 7–30 days. Each comes with store facts, contact channels, the ad evidence, and a generated cold-email opener.

**Why the signal works:** "a brand paying for traffic today has budget and urgency today." A store database only tells you a pixel was installed at some point. This shows who is buying traffic **this week**, with links to the live ads as proof ([StoreCensus guide](https://www.storecensus.com/guides); [new advertisers are the best prospects](https://upbeat-jester-acf.notion.site/DAY-10-How-to-spot-and-outreach-to-new-ad-accounts-2c5e14df64d58048b4c7f32b56a3a42a)).

**Target buyers (US):**
- DTC agencies: email/SMS (Klaviyo), CRO, paid social.
- UGC creators and **ad-creative studios** (including you in Phase 3).
- Shopify app makers.
- 3PL/fulfilment companies.

**Data sources and pipeline**
1. **Meta Ad Library** (public, no login). Sweep it by niche keywords, country = US, active ads, newest first. Collapse the ads to one row per advertiser (page ID).
2. **Landing URL → store check.** Fetch `/products.json` and `/meta.json` and look for the `Shopify.shop` / `x-shopid` markers. Cheap and reliable; no browser needed.
3. **Store facts:** product count, price range, and **store age**, estimated from the oldest product `published_at`. That gives a "new store + new advertiser" flag. Also installed apps detected from script tags (Klaviyo, Judge.me, Recharge, Gorgias…), which shows the gaps an agency can sell into.
4. **Contacts:** emails and phone from the contact page and footer; Instagram/TikTok/Facebook handles. Founder name and LinkedIn are optional, in Phase 1 enrichment.
5. **LLM opener** built from the signal (see the example row).

**Example output row**

| field | value |
|---|---|
| brand | Lumen & Oak |
| website | lumenandoak.com |
| platform | shopify (verified via /meta.json) |
| category | Home décor › candles |
| store_age_days | 94 |
| products | 37 · $18–$64 |
| ad_signal | `new_advertiser` — first ad seen 2026-10-02, 11 active ads, 4 video |
| ad_evidence | facebook.com/ads/library/?id=… (3 links) |
| apps_detected | Shopify Email, Judge.me — **no Klaviyo, no SMS** |
| contact | hello@lumenandoak.com · IG @lumenandoak (8.2k) |
| opener | "Saw Lumen & Oak launched 11 new Meta ads this month — mostly the amber jar video. Since you're on Shopify Email without SMS, there's probably revenue leaking after the click…" |

*(Illustrative example, not a real brand.)*

**Pricing suggestion**

| Channel | Price |
|---|---|
| Apify Store (PPE) | **$40 per 1,000 verified advertiser leads** ($0.04/lead), plus a cheap "raw advertisers, no enrichment" event at **$8 per 1,000**. Benchmarks: raw Meta ads cost $0.75–3.40 per 1,000 ads; enriched lead actors charge $30–50 per 1,000. |
| Lead service | **Starter $49/mo**: 1 niche, ~250 fresh leads/mo, weekly CSV and digest. **Pro $129/mo**: 3 niches, ~1,000 leads/mo, AI openers, TikTok ads added later. Anchors: StoreLeads export at $250/mo, Fiverr lists at ~$0.40/lead. |

**Unit cost (to verify in Phase 1):** about 10 ads per advertiser × $0.75 per 1,000 ads, with ~40% of advertisers turning out to be Shopify. That puts ad-scraping cost at roughly **$0.02 per verified lead**, plus a few cents of LLM per opener. That works for the service ($129 buys ~1,000 leads at ~$25 cost). It is **thin for the Store**, so Phase 2 should use our own lean Ad Library fetcher or price at the $40/1,000 level above.

**Build risks**
- **Meta anti-bot.** Meta tightened Ad Library rate limits in **Jan 2026** ([metapi comparison](https://metapi.io/compare/apify)). Mitigation for Phase 1: call a proven existing Ad Library actor from our pipeline, so its maintainer absorbs the breakage, and add our own fetcher later. *To verify:* how billing works when a public actor calls another paid actor; the PPE docs don't cover child runs.
- **Contact quality.** Many contacts will be generic (hello@ or info@). That's fine for DTC outreach; founder emails are a paid-enrichment upsell.
- **Store competitors** could add a "Shopify only" filter. Our edge is the new-advertiser flag, store age, and the app-gap analysis.

**Why it can blow up**
- It rides the **#1 ad-intel keyword on Apify** (18,000 monthly users) with a product that answers the question those users actually have: *who should I pitch?*
- Freshness forces weekly repurchase.
- It is the **outreach list for your own Phase 3 video-ad service**, so it pays twice.

---

## Deep dive #2 — First GTM Hire Radar

**One line:** startups posting their *first* sales, marketing or RevOps role, ideally ones that raised money recently. These buyers are about to spend on tools, agencies and recruiters.

**Target buyers:**
- Fractional CMOs/CROs and GTM agencies.
- **Tech recruiters**, the largest buyer group: they pay for "who's hiring".
- Sales-tool SaaS (dialers, data, sequencers) and outbound agencies.

**Data sources**
- **Public ATS JSON APIs, no key needed:**
  - Greenhouse `boards-api.greenhouse.io/v1/boards/{token}/jobs`
  - Lever `api.lever.co/v0/postings/{slug}?mode=json`
  - Ashby `api.ashbyhq.com/posting-api/job-board/{name}`
  - Workable

  ([how-to](https://dev.to/scrapemint/every-major-ats-has-a-public-json-api-for-job-openings-nobody-uses-them-f9j))
- **"First hire" classifier:**
  - Title patterns: Founding/First/Head of + Sales/Marketing/Growth/RevOps.
  - Description phrases: "first marketing hire", "build the function from scratch", "report to the CEO/founders".
  - Small company: fewer than 15 open roles, and no other GTM roles open.
- **Funding layer:** SEC EDGAR Form D (free API). Match on company name or domain to attach "raised $X on date Y".
- **Company discovery** (the hard part, see risks): the YC directory, Form D issuers' websites, and new tokens found on ATS domains via search; the list grows each run.

**Example output row**

| field | value |
|---|---|
| company | Parcelwise |
| website | parcelwise.io |
| role | Founding Account Executive |
| signal | `first_sales_hire` (confidence 0.86) — "you'll be our first sales hire, reporting to the CEO" |
| posted | 2026-10-08 · ashby |
| other_open_roles | 3 (all engineering) |
| funding | Form D, $4.2M, filed 2026-08-19 |
| founder | Dana Ruiz, CEO (from Form D related persons) |
| opener | "Congrats on the $4.2M — hiring your first AE usually means founder-led sales is maxed out. We help teams at that exact stage…" |

*(Illustrative example.)*

**Pricing suggestion**

| Channel | Price |
|---|---|
| Apify Store | **$15 per 1,000 classified jobs**, plus **$0.03 per enriched "first-hire" lead** |
| Service | Starter $49 / Pro $129 (filter by role type, industry, raise size) |

Benchmark: TheirStack starts at $59/mo with credit limits.

**Build risks**
- **Discovery:** the ATS APIs need a company token, so the coverage list is the moat and the main work.
- **Classifier precision:** LLM classification costs per job. Mitigate with keyword prefiltering so only ~5% of jobs reach the LLM.
- Low technical risk otherwise: official public endpoints with no anti-bot.

**Why it can blow up:** every outbound agency wants hiring signals, but generic "X is hiring" data is commoditized. "Their **first** GTM hire + fresh money" is a sharp, understandable trigger that tools sell for hundreds of dollars a month. It is also the cheapest of the three to run, so it has the best Store margin.

---

## Deep dive #3 — B2B Ad Spenders

**One line:** B2B companies that started or expanded **LinkedIn and Google ads** in the last 30 days, with ad count, landing pages and messaging themes, enriched into leads.

**Target buyers:** B2B paid-media agencies, landing-page/CRO agencies, B2B video and creative studios, ABM consultancies.

**Data sources**
- **LinkedIn Ad Library:** public, no login, ads since June 2023. Run dates, impressions and targeting appear **only for ads that reach the EU**. A US-only query shows no dates, so query EU countries for timing ([explainer](https://www.admapix.com/blog/ad-intelligence/linkedin-ads-library)).
- **Google Ads Transparency Center:** advertiser search by domain or keyword, region, and first/last shown dates.
- **Enrichment:** website contacts, an employee-count estimate, and an LLM summary of the ad messaging.

**Example output row:** `company: Ledgerline (fintech SaaS) · linkedin_ads: 14 active, first seen 2026-09-21 · google_ads: 22 creatives, US · top theme: "close books 5 days faster" · landing: /demo · contact: marketing@… · opener: "Your 'close books 5 days faster' LinkedIn ads are running into a /demo page with 9 form fields — …"`

**Pricing suggestion**

| Channel | Price |
|---|---|
| Apify Store | $30 per 1,000 enriched advertiser leads |
| Service | Pro-only, **$149/mo** (B2B agencies pay more) |

**Build risks**
- Two separate targets to maintain.
- Undocumented internal endpoints (Google RPC, LinkedIn pages) can change without notice.
- Date data is limited for US-only campaigns.

**Why it can blow up:** the Google Ads Transparency leader has 915 monthly users and *1 review*, and #2 is rated 1.9★. Demand exists and quality is weak, and B2B buyers have the highest willingness to pay.

---

## Recommendation

**Build #1 (DTC Active Advertisers) first.** It has the highest demand, it is the only idea that directly feeds another engine (Phase 3 video ads), and DTC brands are reachable by email and Instagram.

**Build #2 second** as actor #2. It reuses the same enrichment, opener and delivery stack, and it is the cheapest and most reliable to run.

**#3 is actor #3**, once two scrapers are stable.

---

## Content channel (Phase 4) research

### What's working now
- Shorts average **200B+ daily views**, about 3× the 2024 level, and Shorts drive most discovery for small channels ([anijam](https://www.anijam.ai/blog/youtube-shorts-trends/)).
- The education channels growing fastest (May 2026) are **fast-paced edutainment and "bizarre facts" Shorts**. Examples: Red Minded Shorts +486K subs/30 days, Cery Cool +424K, The Explaino +760K ([channelcrawler](https://channelcrawler.com/insights/top-growing-education-us-youtube-channels-in-may-2026)).
- "**What happens to your body if…**" with a translucent 3D skeleton is a dominant format ([aituber](https://aituber.app/blog/what-happens-to-your-body-video-format/)). It is **saturated and closely tied to existing creators**, so we avoid that look entirely.

### Three things that shape the plan
1. **YouTube "inauthentic content" policy** (renamed July 2025; channels with 35M combined subscribers were removed in **Jan 2026**). Templated, mass-produced AI videos lose monetization **at the channel level**. AI-assisted content is fine when the scripts, research and storytelling are original and **meaningfully varied** ([AIR timeline](https://air.io/en/monetization/youtube-monetization-policy-changes-2026-a-complete-dated-timeline)). Your one-tap approval step helps here.
   - **Design rule:** every video gets original research, and episodes vary the format (story, countdown, myth vs fact). Never ship a fixed template.
2. **Shorts pay little:** about **$0.33 per 1,000 US views** ([AIR](https://air.io/en/creators-spotlight/still-doubting-shorts-in-2026-were-not-heres-why)). $100/mo from ad revenue alone needs roughly **300K US views a month**, after reaching YPP. Treat the channel as a long-term asset: brand deals, affiliate links, and a funnel to long-form later. It is not the fast route to $100.
3. **YouTube API audit:** uploads from an unaudited API project are **forced to private**. The audit takes **2–4 weeks** ([Ayrshare](https://www.ayrshare.com/solutions/google-api-error-403-unverified-app-how-to-fix-the-audit-pipeline/)). **Start the audit early** (during Phase 1–2) so it's ready for Phase 4.

### Three original channel concepts

**A. "Pip Goes There" ⭐ recommended**
- **Character:** Pip, a small round explorer probe. Matte teal shell, one big amber "eye" lens, two stubby antennae, and a tiny thruster that puffs when Pip is nervous. Rigid geometric shapes keep it **consistent across AI-generated clips**, which is the hardest problem with Veo-style generation. Humanoid characters drift between shots; a simple robot doesn't.
- **Style:** soft clay-like 3D, warm cinematic lighting, a scale-reference ruler gag in every episode.
- **Hook formula:** "Pip just fell into ___."
- **Topics:**
  1. What if you fell into Jupiter?
  2. The bottom of the Mariana Trench
  3. Standing on a neutron star
  4. Inside a lightning bolt
  5. A day on Venus
  6. Falling through the Earth
  7. Inside a tornado
  8. Lava tube exploration
  9. The coldest place in the universe
  10. Riding a sound wave
  11. Inside Antarctica's ice sheet
  12. What's at the edge of the solar system

**B. "Tock — 24 Hours As…"**
- **Character:** Tock, a lanky time-traveler with a pocket-watch face who keeps arriving at the worst moment in history.
- **Topics:**
  1. 24 hours as a Roman gladiator
  2. As a medieval plague doctor
  3. As a pyramid builder
  4. As a Titanic stoker
  5. As a Viking on a raid
  6. As a WW1 trench runner
  7. As an Apollo 11 engineer
  8. As a Victorian chimney sweep
  9. As a samurai
  10. As a Gold Rush miner
- **Trade-off:** history explainers rank well, but a humanoid character is harder to keep consistent.

**C. "Penny Explains Money"**
- **Character:** Penny, a cheeky copper coin who gets spent, lost, taxed and inflated.
- **Topics:**
  1. What happens to your $1 after you spend it
  2. What if everyone withdrew their money at once
  3. Where lost money goes
  4. Why $1 in 1970 is $8 now
  5. How a credit card swipe works in 2 seconds
  6. What happens to a bounced check
  7. How a stock price moves
- **Trade-off:** finance has the **highest RPM** of any niche and good affiliate options. It needs a strict "explain, never advise" rule, because YouTube scrutinizes AI personas giving financial advice.

**Recommendation:** **A (Pip).** It has the broadest viral appeal, it is evergreen, it carries the lowest policy risk, and it is the most technically feasible character for consistent AI generation. C is the money-maximizing alternative if you're comfortable with finance content.

---

## Limitations and open questions

- **Issues tabs not read.** Apify renders them client-side and browser text extraction returned nothing. I used 30-day failure rates and ratings as a proxy. Before Phase 2, check the Issues tabs of the top 3 Ad Library actors manually (or logged in) for feature requests to target.
- **Reddit evidence is thin.** Search didn't surface specific threads from r/coldemail or r/agency. Demand is evidenced via Apify usage, Fiverr/Upwork gigs and SaaS pricing instead.
- **Store search is fuzzy.** Some keyword totals include unrelated actors. The niche verdicts above rely on the per-actor rows, not the totals.
- **To verify in Phase 1:** billing when one actor calls another; the real Shopify hit rate among Meta advertisers; contact-email coverage.

---

## 👉 Your decision

Pick the scraper for Phase 1:
- **#1 DTC Active Advertisers** (recommended)
- **#2 First GTM Hire Radar**
- **#3 B2B Ad Spenders**

Optionally, confirm the channel concept (**A Pip** recommended / B Tock / C Penny); this isn't needed until Phase 4.
