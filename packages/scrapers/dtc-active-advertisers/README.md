# DTC Active Advertisers (Apify actor)

Finds Shopify brands running Meta (Facebook/Instagram) ads and turns them into leads: store facts, ad evidence, installed/missing apps, emails, socials, and an opener.

## How it works
1. **Ad Library**: calls `curious_coder/facebook-ads-library-scraper` (~$0.75 per 1,000 ads) for each keyword, US, active ads started in the last N days.
2. Groups ads by advertiser (Facebook page), picks the landing domain.
3. Visits each store (CheerioCrawler, polite concurrency, retries): Shopify check, `/meta.json`, `/products.json`, app fingerprints, contact emails, socials.
4. Writes one dataset row per store. A named key-value store (`dtc-advertisers-seen`) remembers stores across runs (`onlyNew`).

## Run locally
```
npm install
# domains mode needs no Apify account:
echo {"mode":"domains","domains":["allbirds.com"]} > storage/key_value_stores/default/INPUT.json
npx tsx src/main.ts
```
adLibrary mode needs `APIFY_TOKEN` set (it calls another actor).

## Deploy
```
npx apify-cli login
npx apify-cli push
```
