import Anthropic from '@anthropic-ai/sdk';

/** The lead fields the opener writer looks at (a subset of the actor's dataset item). */
export interface OpenerInput {
    brand: string;
    website?: string | null;
    keyword?: string | null;
    adsCount?: number;
    videoAdsCount?: number;
    firstAdSeen?: string | null;
    storeAgeDays?: number | null;
    productsCount?: number | null;
    priceMin?: number | null;
    priceMax?: number | null;
    appsDetected?: string[];
    missingApps?: string[];
}

export type Provider = 'gemini' | 'anthropic' | 'template';

const SYSTEM = `You write the first 1-2 sentences of a cold email to a DTC (Shopify) brand founder.
Rules: reference the concrete signal (they recently started/scaled Meta ads; numbers if given) and one specific gap or observation.
Plain, friendly, specific. No greetings, no sign-off, no emojis, no em dashes or en dashes, no hype words ("revolutionize", "skyrocket"), max 45 words.
Never invent facts that are not in the data. Output only the opener text.`;

function describe(lead: OpenerInput): string {
    return JSON.stringify({
        brand: lead.brand,
        website: lead.website,
        niche: lead.keyword,
        meta_ads_running: lead.adsCount,
        video_ads: lead.videoAdsCount,
        first_ad_seen: lead.firstAdSeen,
        store_age_days: lead.storeAgeDays,
        products: lead.productsCount,
        price_range: lead.priceMin != null ? `${lead.priceMin}-${lead.priceMax}` : null,
        apps_detected: lead.appsDetected,
        missing: lead.missingApps,
    });
}

export function templateOpener(lead: OpenerInput): string {
    const ads = (lead.adsCount ?? 0) > 1 ? `${lead.adsCount} Meta ads` : 'new Meta ads';
    const gap = lead.missingApps?.[0];
    const hook = gap
        ? `Since you're paying for that traffic without ${gap} set up, there's likely revenue leaking after the click.`
        : `With that much paid traffic, the post-click experience is usually where the easy wins are.`;
    return `Saw ${lead.brand} has been running ${ads} lately. ${hook}`;
}

async function geminiOpener(lead: OpenerInput, apiKey: string, model: string): Promise<string> {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM }] },
            contents: [{ role: 'user', parts: [{ text: `Lead data: ${describe(lead)}` }] }],
            generationConfig: { maxOutputTokens: 400, temperature: 0.7 },
        }),
    });
    if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data: any = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('').trim();
    if (!text) throw new Error('Gemini returned no text');
    return text.replace(/\s*[—–]\s*/g, ', ');
}

async function anthropicOpener(lead: OpenerInput, apiKey: string, model: string): Promise<string> {
    const client = new Anthropic({ apiKey });
    // Server-side refusal fallback is enabled ("default" routing); effort kept low for a short writing task.
    const msg: any = await client.beta.messages.create({
        model,
        max_tokens: 2000,
        system: SYSTEM,
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        messages: [{ role: 'user', content: `Lead data: ${describe(lead)}` }],
    } as any);
    if (msg.stop_reason === 'refusal') throw new Error('Claude declined this request');
    const text = (msg.content as any[]).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
    if (!text) throw new Error('Claude returned no text');
    return text.replace(/\s*[—–]\s*/g, ', ');
}

/**
 * Personalized cold-email opener. Provider comes from LLM_PROVIDER (gemini | anthropic | template).
 * Any failure falls back to the free template, so delivery never breaks because of the LLM.
 */
export async function generateOpener(lead: OpenerInput, env: Record<string, string | undefined> = process.env): Promise<{ text: string; provider: Provider }> {
    const provider = (env.LLM_PROVIDER as Provider) || (env.GEMINI_API_KEY ? 'gemini' : env.ANTHROPIC_API_KEY ? 'anthropic' : 'template');
    try {
        if (provider === 'gemini' && env.GEMINI_API_KEY) {
            return { text: await geminiOpener(lead, env.GEMINI_API_KEY, env.GEMINI_MODEL || 'gemini-2.5-flash'), provider };
        }
        if (provider === 'anthropic' && env.ANTHROPIC_API_KEY) {
            return { text: await anthropicOpener(lead, env.ANTHROPIC_API_KEY, env.ANTHROPIC_MODEL || 'claude-opus-5-5'), provider };
        }
    } catch (err) {
        console.warn(`[enrichment] ${provider} opener failed, using template: ${(err as Error).message}`);
    }
    return { text: templateOpener(lead), provider: 'template' };
}
