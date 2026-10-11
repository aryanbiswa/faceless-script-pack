import type { CheerioAPI } from '@crawlee/cheerio';

export interface StoreFacts {
    isShopify: boolean;
    storeName: string | null;
    storeCountry: string | null;
    currency: string | null;
    productsCount: number | null;
    priceMin: number | null;
    priceMax: number | null;
    oldestProductDate: string | null;
    appsDetected: string[];
    emails: string[];
    phone: string | null;
    instagram: string | null;
    tiktok: string | null;
    facebook: string | null;
}

export const emptyFacts = (): StoreFacts => ({
    isShopify: false, storeName: null, storeCountry: null, currency: null, productsCount: null,
    priceMin: null, priceMax: null, oldestProductDate: null, appsDetected: [], emails: [],
    phone: null, instagram: null, tiktok: null, facebook: null,
});

// Script/markup fingerprints of common Shopify apps. Missing ones are the "gap" an agency can sell into.
const APP_PATTERNS: Record<string, RegExp> = {
    Klaviyo: /klaviyo/i,
    Omnisend: /omnisend/i,
    Mailchimp: /chimpstatic|mailchimp/i,
    Attentive: /attn\.tv|attentive/i,
    Postscript: /postscript\.io|sdk\.postscript/i,
    'Judge.me': /judge\.me|judgeme/i,
    Yotpo: /yotpo/i,
    Okendo: /okendo/i,
    Loox: /loox\.io/i,
    Stamped: /stamped\.io/i,
    Recharge: /rechargeapps|rechargepayments/i,
    Gorgias: /gorgias/i,
    Tidio: /tidio/i,
    Privy: /privy\.com|widget\.privy/i,
    'Meta Pixel': /connect\.facebook\.net|fbq\(/i,
    'TikTok Pixel': /analytics\.tiktok\.com/i,
    'Google Analytics': /googletagmanager\.com|gtag\(/i,
};

export function detectApps(html: string): string[] {
    return Object.entries(APP_PATTERNS).filter(([, re]) => re.test(html)).map(([name]) => name);
}

export function missingApps(apps: string[]): string[] {
    const has = (names: string[]) => names.some((n) => apps.includes(n));
    const missing: string[] = [];
    if (!has(['Klaviyo', 'Omnisend', 'Mailchimp'])) missing.push('an email marketing tool like Klaviyo');
    if (!has(['Attentive', 'Postscript'])) missing.push('SMS marketing');
    if (!has(['Judge.me', 'Yotpo', 'Okendo', 'Loox', 'Stamped'])) missing.push('a reviews app');
    if (!has(['Gorgias', 'Tidio'])) missing.push('live chat');
    return missing;
}

export const isShopifyHtml = (html: string) => /cdn\.shopify\.com|Shopify\.theme|myshopify\.com|shopify-section/i.test(html);

// Plain-text matches are limited to common TLDs so "hi@brand.comPhone" (text run together) doesn't become "...comphone".
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|co|us|shop|store|ca|uk|au|de|fr|nz|ie|eu|biz|info|me|ai|in)(?![a-z])/gi;
const JUNK_EMAIL = /(example\.|sentry|wixpress|\.png|\.jpg|\.jpeg|\.gif|\.webp|\.svg|@2x|shopify\.com|domain\.com|email\.com|yourstore|u003e)/i;

const WEBMAIL = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'zoho.com']);
const baseName = (host: string) => host.toLowerCase().replace(/^www\./, '').split('.')[0].replace(/[^a-z0-9]/g, '');

/**
 * Is this email likely the brand's own inbox? Themes and apps often leave a developer's or vendor's address in the
 * page (e.g. dev@some-theme-studio.com). Keep: same/related domain as the store, or a personal webmail address.
 */
export function isLikelyOwnEmail(email: string, storeDomain: string, brand = ''): boolean {
    const domain = email.split('@')[1]?.toLowerCase() ?? '';
    if (!domain) return false;
    if (WEBMAIL.has(domain)) return true;
    const a = baseName(domain);
    const b = baseName(storeDomain);
    const brandKey = brand.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!a || !b) return false;
    if (a === b || a.includes(b) || b.includes(a)) return true;
    return brandKey.length >= 4 && (a.includes(brandKey) || brandKey.includes(a));
}

export function extractContacts($: CheerioAPI, html: string) {
    const emails = new Set<string>();
    $('a[href^="mailto:"]').each((_, el) => {
        const e = ($(el).attr('href') ?? '').replace(/^mailto:/i, '').split('?')[0].trim().toLowerCase();
        if (e && !JUNK_EMAIL.test(e)) emails.add(e);
    });
    for (const m of $('body').text().matchAll(new RegExp(EMAIL_RE.source, 'gi'))) {
        const e = m[0].toLowerCase();
        if (!JUNK_EMAIL.test(e)) emails.add(e);
    }
    const tel = $('a[href^="tel:"]').first().attr('href')?.replace(/^tel:/i, '').trim() || null;
    const social = (re: RegExp) => html.match(re)?.[0]?.replace(/["'\\]+$/, '') ?? null;
    return {
        emails: [...emails].slice(0, 5),
        phone: tel,
        instagram: social(/https?:\/\/(www\.)?instagram\.com\/(?!p\/|reel\/|explore\/)[A-Za-z0-9_.]+/),
        tiktok: social(/https?:\/\/(www\.)?tiktok\.com\/@[A-Za-z0-9_.]+/),
        facebook: social(/https?:\/\/(www\.)?facebook\.com\/(?!sharer|tr\?|plugins|dialog)[A-Za-z0-9_.-]+/),
    };
}

/** Facts from Shopify's public products.json (first page, up to 250 products). */
export function productFacts(products: any[]) {
    let min: number | null = null;
    let max: number | null = null;
    let oldest: string | null = null;
    for (const p of products) {
        for (const v of p.variants ?? []) {
            const price = Number(v.price);
            if (!Number.isFinite(price) || price <= 0) continue;
            min = min == null ? price : Math.min(min, price);
            max = max == null ? price : Math.max(max, price);
        }
        const d = p.published_at ?? p.created_at;
        if (d && (!oldest || d < oldest)) oldest = d;
    }
    // A full first page (250) means we only saw part of the catalog, so the oldest date isn't the store's age.
    const partial = products.length >= 250;
    return { priceMin: min, priceMax: max, oldestProductDate: oldest && !partial ? String(oldest).slice(0, 10) : null };
}
