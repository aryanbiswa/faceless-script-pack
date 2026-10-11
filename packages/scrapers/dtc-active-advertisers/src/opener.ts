/** Free, deterministic opener. The web app can upgrade it with an LLM (see packages/enrichment). */
export function templateOpener(lead: {
    brand: string;
    adsCount: number;
    videoAdsCount: number;
    firstAdSeen: string | null;
    missingApps: string[];
    storeAgeDays: number | null;
}): string {
    const gap = lead.missingApps[0];
    const hook = gap
        ? `Since you're paying for that traffic and don't seem to have ${gap} set up yet, there's likely revenue leaking after the click.`
        : `When you're paying for that much traffic, the post-click experience is usually where the easy wins are.`;
    if (lead.adsCount === 0) {
        return gap
            ? `Had a look at ${lead.brand}'s store, and it doesn't look like ${gap} is set up yet, which is usually one of the cheapest revenue wins for a Shopify brand.`
            : `Had a look at ${lead.brand}'s store and had a couple of ideas on squeezing more revenue out of the traffic you already get.`;
    }
    const when = lead.firstAdSeen
        ? `since ${new Date(lead.firstAdSeen + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}`
        : 'recently';
    const ads = lead.adsCount > 1 ? `${lead.adsCount} Meta ads` : 'a new Meta ad';
    const video = lead.videoAdsCount > 0 ? ` (${lead.videoAdsCount} of them video)` : '';
    const young = lead.storeAgeDays != null && lead.storeAgeDays < 180 ? ', a strong push for a store this new' : '';
    return `Saw ${lead.brand} has been running ${ads}${video} ${when}${young}. ${hook}`;
}
