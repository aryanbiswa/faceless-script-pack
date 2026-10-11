import { Actor, log } from 'apify';
import { CheerioCrawler } from '@crawlee/cheerio';
import { fetchAdvertisers, hostOf, type AdvertiserGroup } from './adlibrary.js';
import { detectApps, emptyFacts, extractContacts, isLikelyOwnEmail, isShopifyHtml, missingApps, productFacts, type StoreFacts } from './store.js';
import { templateOpener } from './opener.js';

interface Input {
    mode?: 'adLibrary' | 'domains';
    keywords?: string[];
    country?: string;
    lookbackDays?: number;
    maxAdsPerKeyword?: number;
    adLibraryActorId?: string;
    domains?: string[];
    onlyShopify?: boolean;
    onlyNew?: boolean;
    onlyRecentActivity?: boolean;
    maxConcurrency?: number;
}

await Actor.init();

const input = ((await Actor.getInput<Input>()) ?? {}) as Input;
const mode = input.mode ?? 'adLibrary';
const keywords = (input.keywords ?? ['skincare']).map((k) => k.trim()).filter(Boolean);
const country = (input.country ?? 'US').toUpperCase();
const onlyShopify = input.onlyShopify ?? true;

if (mode === 'adLibrary' && keywords.length === 0) {
    await Actor.fail('Input error: add at least one niche keyword (e.g. "skincare").');
}
if (mode === 'domains' && !(input.domains ?? []).length) {
    await Actor.fail('Input error: "domains" mode needs at least one domain (e.g. "allbirds.com").');
}

// 1) Advertisers: from the Ad Library, or straight from the domain list.
let groups: AdvertiserGroup[];
if (mode === 'domains') {
    groups = (input.domains ?? []).map((d) => hostOf(d)).filter((d): d is string => !!d).map((domain) => ({
        pageId: '', pageName: '', keyword: '', domain, adIds: [], recentAds: 0, videoAds: 0, firstAdSeen: null, lastAdSeen: null, sampleLinks: [],
    }));
} else {
    groups = await fetchAdvertisers({
        keywords,
        country,
        lookbackDays: input.lookbackDays ?? 14,
        maxAdsPerKeyword: input.maxAdsPerKeyword ?? 150,
        adLibraryActorId: input.adLibraryActorId ?? 'curious_coder/facebook-ads-library-scraper',
    });
}
// Fresh signal = launched at least one new ad inside the lookback window.
const lookbackDays = input.lookbackDays ?? 14;
const sinceIso = new Date(Date.now() - lookbackDays * 86_400_000).toISOString().slice(0, 10);
const withDomain = groups.filter((g) => g.domain && (mode === 'domains' || !(input.onlyRecentActivity ?? false) || g.recentAds > 0));
log.info(`${groups.length} advertisers found, ${withDomain.length} to check (${groups.filter((g) => g.recentAds > 0).length} launched ads since ${sinceIso}).`);

// 2) Dedupe across runs (named store persists between runs).
const seenStore = await Actor.openKeyValueStore('dtc-advertisers-seen');
const seen = ((await seenStore.getValue<Record<string, string>>('seen')) ?? {}) as Record<string, string>;
const byDomain = new Map<string, AdvertiserGroup>();
for (const g of withDomain) {
    const d = g.domain!;
    if (input.onlyNew && seen[d]) continue;
    const prev = byDomain.get(d);
    if (!prev || g.adIds.length > prev.adIds.length) byDomain.set(d, g);
}

// 3) Visit each store: Shopify check, products.json, apps, contacts.
const facts = new Map<string, StoreFacts>();
const crawler = new CheerioCrawler({
    maxConcurrency: input.maxConcurrency ?? 5,
    maxRequestsPerMinute: 120,
    maxRequestRetries: 2,
    requestHandlerTimeoutSecs: 45,
    async requestHandler({ request, $, body, sendRequest, crawler: c }) {
        const domain = request.userData.domain as string;
        const f = facts.get(domain) ?? emptyFacts();
        facts.set(domain, f);
        const html = String(body);

        const contacts = extractContacts($, html);
        f.emails = [...new Set([...f.emails, ...contacts.emails])].slice(0, 5);
        f.phone ??= contacts.phone;
        f.instagram ??= contacts.instagram;
        f.tiktok ??= contacts.tiktok;
        f.facebook ??= contacts.facebook;

        if (request.label !== 'HOME') return;

        f.isShopify = isShopifyHtml(html);
        f.appsDetected = detectApps(html);
        const origin = new URL(request.loadedUrl ?? request.url).origin;

        if (f.isShopify) {
            try {
                const meta = await sendRequest({ url: `${origin}/meta.json`, responseType: 'json', throwHttpErrors: false });
                const m = meta.body as any;
                if (m && typeof m === 'object') {
                    f.storeName = m.name ?? null;
                    f.storeCountry = m.country ?? null;
                    f.currency = m.currency ?? null;
                    if (typeof m.published_products_count === 'number') f.productsCount = m.published_products_count;
                }
            } catch { /* meta.json is optional */ }
            try {
                const res = await sendRequest({ url: `${origin}/products.json?limit=250`, responseType: 'json', throwHttpErrors: false });
                const products = ((res.body as any)?.products ?? []) as any[];
                if (products.length) {
                    Object.assign(f, productFacts(products));
                    f.productsCount ??= products.length;
                }
            } catch { /* products.json can be disabled by the store */ }
        }

        if (f.emails.length === 0) {
            const contactUrl = f.isShopify ? `${origin}/pages/contact` : `${origin}/contact`;
            await c.addRequests([{ url: contactUrl, label: 'CONTACT', userData: { domain } }]);
        }
    },
    failedRequestHandler({ request }, error) {
        log.warning(`Could not load ${request.url}: ${error.message}`);
    },
});

await crawler.run([...byDomain.keys()].map((domain) => ({ url: `https://${domain}/`, label: 'HOME', userData: { domain }, uniqueKey: `home:${domain}` })));

// 4) Build and push leads.
const now = new Date();
let pushed = 0;
for (const [domain, g] of byDomain) {
    const f = facts.get(domain) ?? emptyFacts();
    if (onlyShopify && !f.isShopify) continue;
    const storeAgeDays = f.oldestProductDate ? Math.max(0, Math.round((now.getTime() - Date.parse(f.oldestProductDate)) / 86_400_000)) : null;
    const missing = f.isShopify ? missingApps(f.appsDetected) : [];
    const brand = f.storeName || g.pageName || domain;
    // Drop developer/vendor addresses left in themes; keep the brand's own inbox.
    const ownEmails = f.emails.filter((e) => isLikelyOwnEmail(e, domain, brand));
    const lead = {
        brand,
        domain,
        website: `https://${domain}`,
        isShopify: f.isShopify,
        keyword: g.keyword || null,
        storeCountry: f.storeCountry,
        currency: f.currency,
        productsCount: f.productsCount,
        priceMin: f.priceMin,
        priceMax: f.priceMax,
        storeAgeDays,
        fbPageId: g.pageId || null,
        fbPageName: g.pageName || null,
        adsCount: g.adIds.length,
        newAdsLast14d: g.recentAds,
        videoAdsCount: g.videoAds,
        firstAdSeen: g.firstAdSeen,
        lastAdSeen: g.lastAdSeen,
        adLibraryUrl: g.pageId ? `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=${country}&view_all_page_id=${g.pageId}` : null,
        sampleAdLinks: g.sampleLinks,
        appsDetected: f.appsDetected,
        missingApps: missing,
        emails: ownEmails,
        otherEmails: f.emails.filter((e) => !ownEmails.includes(e)),
        primaryEmail: ownEmails[0] ?? null,
        phone: f.phone,
        instagram: f.instagram,
        tiktok: f.tiktok,
        facebook: f.facebook,
        // new_advertiser: every ad we saw started inside the window; launched_new_ads: older advertiser with fresh ads.
        signal: !g.adIds.length ? 'store_checked'
            : g.firstAdSeen && g.firstAdSeen >= sinceIso ? 'new_advertiser'
            : g.recentAds > 0 ? 'launched_new_ads'
            : 'running_ads',
        signalDate: g.lastAdSeen,
        opener: '',
        scrapedAt: now.toISOString(),
    };
    lead.opener = templateOpener({ brand, signal: lead.signal, adsCount: lead.adsCount, newAds: g.recentAds, videoAdsCount: lead.videoAdsCount, firstAdSeen: lead.firstAdSeen, lastAdSeen: lead.lastAdSeen, missingApps: missing, storeAgeDays });
    await Actor.pushData(lead);
    seen[domain] = now.toISOString();
    pushed++;
}
await seenStore.setValue('seen', seen);

log.info(`Done: ${pushed} leads pushed (${byDomain.size} stores checked).`);
await Actor.exit();
