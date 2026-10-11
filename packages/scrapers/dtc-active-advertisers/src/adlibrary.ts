import { Actor, log } from 'apify';

export interface AdvertiserGroup {
    pageId: string;
    pageName: string;
    keyword: string;
    domain: string | null;
    adIds: string[];
    recentAds: number; // ads that started inside the lookback window
    videoAds: number;
    firstAdSeen: string | null; // ISO date
    lastAdSeen: string | null;
    sampleLinks: string[];
}

const SOCIAL_HOSTS = /(^|\.)(facebook\.com|fb\.me|fb\.com|instagram\.com|messenger\.com|whatsapp\.com|wa\.me|tiktok\.com|youtube\.com|linktr\.ee|bit\.ly|apps\.apple\.com|play\.google\.com)$/i;

export function adLibrarySearchUrl(keyword: string, country: string, sinceIso: string): string {
    const params = new URLSearchParams({
        active_status: 'active',
        ad_type: 'all',
        country,
        q: keyword,
        search_type: 'keyword_unordered',
        media_type: 'all',
        // Newest-first sorting leans results toward recently launched ads. (The source ignores start_date filters,
        // so recency is measured per ad in fetchAdvertisers instead.)
        'sort_data[mode]': 'most_recent',
        'sort_data[direction]': 'desc',
        'start_date[min]': sinceIso,
    });
    return `https://www.facebook.com/ads/library/?${params.toString()}`;
}

export function hostOf(url: string | null | undefined): string | null {
    if (!url) return null;
    try {
        const u = new URL(url.startsWith('http') ? url : `https://${url}`);
        // Facebook wraps outbound links as l.facebook.com/l.php?u=<target>
        if (/(^|\.)facebook\.com$/i.test(u.hostname) && u.searchParams.get('u')) {
            return hostOf(u.searchParams.get('u'));
        }
        const host = u.hostname.replace(/^www\./i, '').toLowerCase();
        return SOCIAL_HOSTS.test(host) ? null : host;
    } catch {
        return null;
    }
}

function toIsoDate(value: unknown): string | null {
    if (value == null || value === '') return null;
    const n = typeof value === 'number' ? value : Number(value);
    const d = Number.isFinite(n) ? new Date(n < 1e12 ? n * 1000 : n) : new Date(String(value));
    return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/** Pull the fields we need out of one Ad Library item. The source actor's shape varies, so read defensively. */
function parseAd(ad: any) {
    const s = ad.snapshot ?? {};
    const cards: any[] = Array.isArray(s.cards) ? s.cards : [];
    const link = s.link_url ?? cards.find((c) => c?.link_url)?.link_url ?? ad.link_url ?? null;
    return {
        adId: String(ad.ad_archive_id ?? ad.archive_id ?? ad.adArchiveID ?? ad.ad_id ?? ''),
        pageId: String(ad.page_id ?? s.page_id ?? ad.pageID ?? ''),
        pageName: String(ad.page_name ?? s.page_name ?? ad.pageName ?? ''),
        link: link as string | null,
        start: toIsoDate(ad.start_date ?? ad.startDate ?? ad.start_date_string),
        isVideo: (Array.isArray(s.videos) && s.videos.length > 0) || cards.some((c) => c?.video_hd_url || c?.video_sd_url),
    };
}

/** Run the Ad Library source actor for each keyword and collapse ads into one row per advertiser (page). */
export async function fetchAdvertisers(opts: {
    keywords: string[];
    country: string;
    lookbackDays: number;
    maxAdsPerKeyword: number;
    adLibraryActorId: string;
}): Promise<AdvertiserGroup[]> {
    const since = new Date(Date.now() - opts.lookbackDays * 86_400_000).toISOString().slice(0, 10);
    const groups = new Map<string, AdvertiserGroup>();

    for (const keyword of opts.keywords) {
        const url = adLibrarySearchUrl(keyword, opts.country, since);
        log.info(`Ad Library search: "${keyword}" (${opts.country}, since ${since})`);
        let items: any[] = [];
        try {
            const run = await Actor.call(opts.adLibraryActorId, {
                urls: [{ url }],
                count: opts.maxAdsPerKeyword,
                limitPerSource: opts.maxAdsPerKeyword,
                scrapeAdDetails: false,
            });
            if (!run || run.status !== 'SUCCEEDED') {
                log.warning(`Ad Library run for "${keyword}" ended with status ${run?.status}; skipping keyword.`);
                continue;
            }
            const { items: got } = await Actor.apifyClient.dataset(run.defaultDatasetId).listItems({ clean: true });
            items = got;
        } catch (err) {
            log.error(`Ad Library call failed for "${keyword}": ${(err as Error).message}`);
            continue;
        }
        log.info(`  ${items.length} ads returned for "${keyword}"`);

        for (const raw of items) {
            const ad = parseAd(raw);
            if (!ad.pageId) continue;
            let g = groups.get(ad.pageId);
            if (!g) {
                g = { pageId: ad.pageId, pageName: ad.pageName, keyword, domain: null, adIds: [], recentAds: 0, videoAds: 0, firstAdSeen: null, lastAdSeen: null, sampleLinks: [] };
                groups.set(ad.pageId, g);
            }
            if (ad.adId && g.adIds.includes(ad.adId)) continue;
            if (ad.adId) g.adIds.push(ad.adId);
            // The Ad Library's start_date filter isn't always applied, so measure recency ourselves.
            if (ad.start && ad.start >= since) g.recentAds++;
            if (ad.isVideo) g.videoAds++;
            if (ad.start) {
                if (!g.firstAdSeen || ad.start < g.firstAdSeen) g.firstAdSeen = ad.start;
                if (!g.lastAdSeen || ad.start > g.lastAdSeen) g.lastAdSeen = ad.start;
            }
            const host = hostOf(ad.link);
            if (host && !g.domain) g.domain = host;
            if (ad.link && g.sampleLinks.length < 3 && !g.sampleLinks.includes(ad.link)) g.sampleLinks.push(ad.link);
        }
    }
    return [...groups.values()];
}
