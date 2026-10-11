/** Free, deterministic opener. The web app can upgrade it with an LLM (see packages/enrichment). */
export function templateOpener(lead: {
    brand: string;
    signal: string;
    adsCount: number;
    newAds: number;
    videoAdsCount: number;
    firstAdSeen: string | null;
    lastAdSeen: string | null;
    missingApps: string[];
    storeAgeDays: number | null;
}): string {
    const day = (iso: string | null) =>
        iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'recently';
    const gap = lead.missingApps[0];
    const hook = gap
        ? `Since you're paying for that traffic and don't seem to have ${gap} set up yet, there's likely revenue leaking after the click.`
        : `When you're paying for that much traffic, the post-click experience is usually where the easy wins are.`;

    if (lead.adsCount === 0) {
        return gap
            ? `Had a look at ${lead.brand}'s store, and it doesn't look like ${gap} is set up yet, which is usually one of the cheapest revenue wins for a Shopify brand.`
            : `Had a look at ${lead.brand}'s store and had a couple of ideas on squeezing more revenue out of the traffic you already get.`;
    }
    const video = lead.videoAdsCount > 0 ? ` (${lead.videoAdsCount} video)` : '';
    const young = lead.storeAgeDays != null && lead.storeAgeDays < 180 ? ', a strong push for a store this new' : '';
    if (lead.signal === 'new_advertiser') {
        return `Saw ${lead.brand} started running Meta ads on ${day(lead.firstAdSeen)}, ${lead.adsCount} live so far${video}${young}. ${hook}`;
    }
    if (lead.signal === 'running_ads') {
        const n = lead.adsCount > 1 ? `${lead.adsCount} Meta ads` : 'Meta ads';
        return `Saw ${lead.brand} is running ${n} right now${video}. ${hook}`;
    }
    const fresh = lead.newAds > 1 ? `${lead.newAds} new Meta ads` : 'a new Meta ad';
    return `Saw ${lead.brand} launched ${fresh} recently (latest on ${day(lead.lastAdSeen)})${video}. ${hook}`;
}
