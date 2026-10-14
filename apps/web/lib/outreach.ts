import type { SupabaseClient } from '@supabase/supabase-js';
import { isSuppressed, suppressionSet } from './suppressions';
import { getDatasetItems, startActorRun } from './apify';
import { logJob } from './log';
import { siteUrl } from './runs';

// Daure's own sales pipeline: find small agencies that sell to Shopify brands, check their websites for a public
// email, and draft a first email that quotes real numbers from the lead pool.

export const SEARCH_ACTOR = 'apify~google-search-scraper';
export const PRICE_PER_SEARCH_PAGE = 0.0045; // Apify free tier, per page of 10 Google results (checked Oct 2026)

export type AgencyType = 'email' | 'ads' | 'ugc' | 'cro' | 'other';

export interface OutreachSettings {
  sender_name: string;
  signoff: string;
  postal_address: string | null;
  daily_limit: number;
  followup_days: number;
  finder_enabled: boolean;
  finder_pages_per_night: number;
  queries: string[];
  countries: string[];
  query_cursor: number;
  last_inbox_check: string | null;
  sample_followups_enabled: boolean;
  sample_followup_days: number;
  sample_followup_max: number;
}

const DEFAULTS: OutreachSettings = {
  sender_name: 'Aryan',
  signoff: 'Aryan\nDaure, daure.in',
  postal_address: null,
  daily_limit: 20,
  followup_days: 4,
  finder_enabled: false,
  finder_pages_per_night: 8,
  queries: [],
  countries: ['us', 'gb', 'ca', 'au'],
  query_cursor: 0,
  last_inbox_check: null,
  sample_followups_enabled: true,
  sample_followup_days: 2,
  sample_followup_max: 4,
};

export async function getSettings(db: SupabaseClient): Promise<OutreachSettings> {
  const { data } = await db.from('outreach_settings').select('*').eq('id', 1).maybeSingle();
  return { ...DEFAULTS, ...(data ?? {}) };
}

/** Emails sent in the last 24 hours (first emails and follow-ups count toward the daily limit). */
export async function sentLast24h(db: SupabaseClient): Promise<number> {
  const { count } = await db.from('outreach_messages').select('id', { count: 'exact', head: true })
    .in('kind', ['first', 'followup']).is('error', null).gte('sent_at', new Date(Date.now() - 86_400_000).toISOString());
  return count ?? 0;
}

// ---------- Numbers from the lead pool ----------

// Search variations the store scanner adds around a niche keyword (see keywordVariant in runs.ts).
const MODIFIERS = new Set(['sale', 'new', 'gift', 'handmade', 'best', 'shop', 'organic', 'brand', 'luxury']);
export const baseNiche = (keyword: string) => keyword.toLowerCase().split(/\s+/).filter((w) => w && !MODIFIERS.has(w)).join(' ').trim();

export interface NicheStat { niche: string; total: number; noEmailOrSms: number; noReviews: number; newAds: number }

/** Stores found in the last 30 days, per niche. Older data isn't quoted, so "right now" stays true. */
export async function nicheStats(db: SupabaseClient): Promise<NicheStat[]> {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data } = await db.from('leads').select('dedup_key, keyword, signal, missing:raw->missingApps').is('client_id', null).gte('created_at', since).limit(10000);
  const groups = new Map<string, Map<string, any>>();
  for (const l of data ?? []) {
    const niche = baseNiche(String(l.keyword ?? ''));
    if (!niche) continue;
    if (!groups.has(niche)) groups.set(niche, new Map());
    groups.get(niche)!.set(l.dedup_key, l);
  }
  return [...groups].map(([niche, rows]) => {
    const list = [...rows.values()];
    const missing = (l: any, word: string) => ((l.missing ?? []) as string[]).some((m) => m.includes(word));
    return {
      niche,
      total: list.length,
      noEmailOrSms: list.filter((l) => missing(l, 'email') || missing(l, 'SMS')).length,
      noReviews: list.filter((l) => missing(l, 'reviews')).length,
      newAds: list.filter((l) => l.signal === 'new_advertiser' || l.signal === 'launched_new_ads').length,
    };
  }).sort((a, b) => b.total - a.total);
}

// ---------- Drafting the emails ----------

const TYPE_LINE: Record<AgencyType, string> = {
  email: 'help ecommerce brands with email and SMS',
  ads: 'run paid ads for ecommerce brands',
  ugc: 'make UGC and ad creative for brands',
  cro: 'build and improve Shopify stores',
  other: 'work with Shopify brands',
};

export const TYPE_LABEL: Record<AgencyType, string> = { email: 'Email / SMS', ads: 'Paid ads', ugc: 'UGC / reviews', cro: 'Shopify / CRO', other: 'Ecommerce' };

function pickStat(hint: string | null, stats: NicheStat[]): NicheStat | undefined {
  const usable = stats.filter((s) => s.total >= 3);
  if (hint) {
    const match = usable.find((s) => s.niche.includes(hint) || hint.includes(s.niche));
    if (match) return match;
  }
  return usable[0];
}

function pitch(type: AgencyType, st: NicheStat | undefined) {
  if (!st) {
    return { niche: null, subject: 'Shopify brands running Meta ads right now', line: 'I can send you a list of Shopify brands running Meta ads right now, with what each store is missing and a contact.' };
  }
  const n = st.niche;
  const angles: Partial<Record<AgencyType, { count: number; subject: string; line: string }>> = {
    email: { count: st.noEmailOrSms, subject: `${st.noEmailOrSms} ${n} brands on Meta ads missing email or SMS`, line: `Right now I have ${st.noEmailOrSms} ${n} brands running Meta ads whose stores are missing email or SMS marketing.` },
    ugc: { count: st.noReviews, subject: `${st.noReviews} ${n} brands running Meta ads without reviews`, line: `Right now I have ${st.noReviews} ${n} brands running Meta ads with no reviews app on their store.` },
    ads: { count: st.newAds, subject: `${st.newAds} ${n} brands that just launched new Meta ads`, line: `Right now I have ${st.newAds} ${n} brands that launched new Meta ads recently.` },
  };
  const a = angles[type];
  if (a && a.count >= 8) return { niche: n, subject: a.subject, line: a.line };
  return { niche: n, subject: `${st.total} ${n} Shopify brands running Meta ads right now`, line: `Right now I have ${st.total} ${n} Shopify brands running Meta ads, each with the tools their store is missing.` };
}

const greeting = (name: string | null) => (name ? `Hi ${name},` : 'Hi there,');

function footer(s: OutreachSettings) {
  return `\n\nNot relevant? Reply "no" and I won't email you again.${s.postal_address?.trim() ? `\n${s.postal_address.trim()}` : ''}`;
}

export function draftFirst(p: { company?: string | null; contact_name?: string | null; agency_type?: string | null; niche_hint?: string | null }, stats: NicheStat[], s: OutreachSettings) {
  const type = (p.agency_type as AgencyType) || 'other';
  const pt = pitch(type, pickStat(p.niche_hint ?? null, stats));
  const body = [
    greeting(p.contact_name ?? null),
    '',
    `I came across ${p.company || 'your agency'} and saw that you ${TYPE_LINE[type] ?? TYPE_LINE.other}.`,
    '',
    `I track Shopify stores that are paying for Meta ads and check which tools they're missing. ${pt.line}`,
    '',
    `Want the list? It's free. Reply "yes" and I'll send it over. If you mostly work with another niche, tell me which one and I'll pull that instead.`,
    '',
    s.signoff.trim(),
  ].join('\n') + footer(s);
  return { subject: pt.subject, body, pitch_niche: pt.niche };
}

export function draftFollowup(p: { contact_name?: string | null; pitch_niche?: string | null; thread_subject?: string | null; subject?: string | null }, s: OutreachSettings) {
  const what = p.pitch_niche ? `that list of ${p.pitch_niche} brands` : 'that list of brands running Meta ads';
  return {
    subject: `Re: ${p.thread_subject || p.subject || 'Shopify brands running Meta ads'}`.replace(/^(Re:\s*)+/i, 'Re: '),
    body: `${greeting(p.contact_name ?? null)}\n\nShould I send over ${what}, or is it not a fit right now?\n\n${s.signoff.trim()}`,
  };
}

/** Quote of the first email, added under a follow-up so it reads like a normal Gmail reply. */
export function quoteOriginal(sentAt: string, fromName: string, fromEmail: string, body: string) {
  const when = new Date(sentAt).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
  return `\n\nOn ${when} UTC, ${fromName} <${fromEmail}> wrote:\n${body.split('\n').map((l) => `> ${l}`).join('\n')}`;
}

// ---------- Finding agencies on Google ----------

// Pages 1-2, then 3-4, then 5-6 of each search: smaller agencies usually rank further down.
const DEPTHS = [0, 20, 40];

export function searchPlan(s: OutreachSettings) {
  const plan: { q: string; cc: string; start: number }[] = [];
  for (const start of DEPTHS) for (const q of s.queries) for (const cc of s.countries) plan.push({ q, cc, start });
  return plan;
}

const googleUrl = ({ q, cc, start }: { q: string; cc: string; start: number }) =>
  `https://www.google.com/search?${new URLSearchParams({ q, gl: cc, hl: 'en', num: '10', ...(start ? { start: String(start) } : {}) })}`;

/** Start one Google search run on Apify (pages = Google result pages, 2 per search). Results arrive via the webhook. */
export async function startAgencySearch(db: SupabaseClient, pages?: number) {
  const s = await getSettings(db);
  const plan = searchPlan(s);
  if (!plan.length) throw new Error('Add at least one search phrase and one country in Outreach settings.');
  if (s.query_cursor >= plan.length) {
    await logJob(db, 'outreach', `Agency finder: all ${plan.length} searches are done. Add new search phrases in Outreach settings to find more.`, 'warn');
    return null;
  }
  const batch = plan.slice(s.query_cursor, s.query_cursor + Math.max(1, Math.ceil((pages ?? s.finder_pages_per_night) / 2)));
  const input = { queries: batch.map(googleUrl).join('\n'), maxPagesPerQuery: 2, mobileResults: false, saveHtml: false, saveHtmlToKeyValueStore: false, includeUnfilteredResults: false };
  const webhookUrl = `${siteUrl()}/api/webhooks/apify?secret=${encodeURIComponent(process.env.APIFY_WEBHOOK_SECRET ?? '')}`;
  const run = await startActorRun(SEARCH_ACTOR, input, webhookUrl, { maxTotalChargeUsd: 0.5 });
  const { data: row } = await db.from('scrape_runs').insert({ kind: 'agencies', apify_run_id: run.id, status: run.status, started_at: run.startedAt }).select().single();
  await db.from('outreach_settings').update({ query_cursor: s.query_cursor + batch.length, updated_at: new Date().toISOString() }).eq('id', 1);
  await logJob(db, 'outreach', `Agency finder started (run ${run.id}): ${batch.map((b) => `"${b.q}" ${b.cc.toUpperCase()}${b.start ? ` from result ${b.start + 1}` : ''}`).join('; ')}`, 'info', row?.id);
  return row;
}

const MULTI_PART_TLD = /\.(co|com|org|net|ac|gov|ltd)\.[a-z]{2}$/;

/** "https://blog.acme.co.uk/x" -> "acme.co.uk" */
export function rootDomain(input: string): string | null {
  let host: string;
  try {
    host = new URL(input.includes('://') ? input : `https://${input}`).hostname.toLowerCase();
  } catch {
    return null;
  }
  host = host.replace(/^www\./, '');
  if (!host.includes('.') || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return null;
  return host.split('.').slice(MULTI_PART_TLD.test(host) ? -3 : -2).join('.');
}

// Directories, marketplaces, platforms, publishers and big tools: never agencies we can email.
const BLOCKED = new Set([
  'clutch.co', 'upwork.com', 'fiverr.com', 'linkedin.com', 'facebook.com', 'instagram.com', 'youtube.com', 'twitter.com', 'x.com', 'tiktok.com',
  'reddit.com', 'quora.com', 'medium.com', 'wikipedia.org', 'klaviyo.com', 'shopify.com', 'myshopify.com', 'omnisend.com', 'attentive.com', 'attn.tv',
  'postscript.io', 'mailchimp.com', 'hubspot.com', 'forbes.com', 'entrepreneur.com', 'businessinsider.com', 'g2.com', 'capterra.com', 'trustpilot.com',
  'sortlist.com', 'sortlist.co.uk', 'designrush.com', 'agencyspotter.com', 'goodfirms.co', 'themanifest.com', 'expertise.com', 'yelp.com', 'glassdoor.com',
  'indeed.com', 'crunchbase.com', 'semrush.com', 'ahrefs.com', 'wordstream.com', 'neilpatel.com', 'google.com', 'apple.com', 'amazon.com', 'bigcommerce.com',
  'wix.com', 'squarespace.com', 'wordpress.com', 'webflow.com', 'gorgias.com', 'yotpo.com', 'okendo.io', 'judge.me', 'loox.io', 'meta.com', 'pinterest.com',
  'sproutsocial.com', 'hootsuite.com', 'later.com', 'linktr.ee', 'behance.net', 'dribbble.com', 'contra.com', 'toptal.com', 'bark.com', 'upcity.com',
  'partnerstack.com', 'storetasker.com', 'agencyvista.com', 'digitalagencynetwork.com', 'techbehemoths.com', 'superside.com', 'canva.com', 'similarweb.com',
  'growth.design', 'shopify.dev', 'ecommercefuel.com', 'searchenginejournal.com', 'hbr.org', 'nytimes.com', 'zapier.com', 'mailmodo.com', 'privy.com',
  'gempages.net', 'pagefly.io', 'replo.app', 'triplewhale.com', 'northbeam.io', 'motionapp.com', 'foreplay.co', 'billo.app', 'insense.pro', 'trend.io',
  'businesswire.com', 'prnewswire.com', 'globenewswire.com', 'accesswire.com', 'einpresswire.com', 'daure.in', 'listaria.in',
]);
const isBlocked = (d: string) => BLOCKED.has(d) || /\.(gov|edu|mil)(\.[a-z]{2})?$/.test(d);

/** Turn a finished Google search run into "pending" prospects (websites are checked afterwards by crawlPending). */
export async function ingestAgencyRun(db: SupabaseClient, runRow: any, run: { status: string; defaultDatasetId: string; finishedAt: string | null; usageTotalUsd?: number }) {
  const finished = { finished_at: run.finishedAt ?? new Date().toISOString(), cost_usd: run.usageTotalUsd ?? 0 };
  if (run.status !== 'SUCCEEDED') {
    await db.from('scrape_runs').update({ status: run.status, ...finished, error: `Run ended: ${run.status}` }).eq('id', runRow.id);
    await logJob(db, 'outreach', `Agency search run ${runRow.apify_run_id} ended with ${run.status}`, 'error', runRow.id);
    return { kind: 'agencies' as const, status: run.status, inserted: 0 };
  }
  const pages = await getDatasetItems(run.defaultDatasetId, 500);
  const found = new Map<string, { query: string; country: string | null }>();
  const removed = await suppressionSet(db);
  for (const page of pages) {
    const sq = page?.searchQuery ?? {};
    let query = String(sq.term ?? '');
    let country = sq.countryCode ? String(sq.countryCode).toLowerCase() : null;
    try {
      const u = new URL(String(sq.url ?? query));
      query = u.searchParams.get('q') ?? query;
      country = u.searchParams.get('gl') ?? country;
    } catch {}
    for (const r of page?.organicResults ?? []) {
      const d = rootDomain(String(r?.url ?? ''));
      if (d && !isBlocked(d) && !isSuppressed(d, removed) && !found.has(d)) found.set(d, { query, country });
    }
  }
  const rows = [...found].map(([domain, m]) => ({ domain, website: `https://${domain}`, source_query: m.query || null, country: m.country, status: 'pending' }));
  let added = 0;
  if (rows.length) {
    const { data, error } = await db.from('prospects').upsert(rows, { onConflict: 'domain', ignoreDuplicates: true }).select('id');
    if (error) throw new Error(`Saving agencies failed: ${error.message}`);
    added = data?.length ?? 0;
  }
  await db.from('scrape_runs').update({ status: 'SUCCEEDED', ...finished, result_count: added }).eq('id', runRow.id);
  await logJob(db, 'outreach', `Agency search ${runRow.apify_run_id}: ${pages.length} Google pages, ${found.size} websites, ${added} new to check`, 'info', runRow.id);
  return { kind: 'agencies' as const, status: 'SUCCEEDED', inserted: added };
}

// ---------- Checking an agency's website ----------

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

async function fetchHtml(url: string, ms = 8000): Promise<{ url: string; html: string } | null> {
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml', 'accept-language': 'en' }, redirect: 'follow', signal: AbortSignal.timeout(ms), cache: 'no-store' });
    if (!res.ok || !/html/i.test(res.headers.get('content-type') ?? '')) return null;
    return { url: res.url || url, html: (await res.text()).slice(0, 1_500_000) };
  } catch {
    return null;
  }
}

const fromCode = (n: number) => (n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '');
export const decodeEntities = (s: string) =>
  s.replace(/&#(\d+);/g, (_, n) => fromCode(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, h) => fromCode(parseInt(h, 16)))
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');

export const htmlToText = (html: string) =>
  decodeEntities(html.replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

const EMAIL_RE = /[a-z0-9][a-z0-9._%+-]{0,63}@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,12}(?![a-z0-9-])/gi;
const JUNK_LOCAL = new Set(['name', 'user', 'test', 'you', 'your', 'yourname', 'youremail', 'email', 'example', 'noreply', 'no-reply', 'donotreply', 'privacy', 'legal', 'abuse', 'postmaster', 'careers', 'jobs', 'hr', 'dpo', 'gdpr', 'webmaster', 'wordpress', 'unsubscribe', 'recruitment', 'recruiting', 'talent', 'john', 'jane', 'johndoe']);
const JUNK_DOMAIN = /(^|\.)(example\.|sentry|wixpress|domain\.com$|email\.com$|yourdomain|yoursite|godaddy)|\.(png|jpe?g|gif|webp|svg|css|js)$|@2x/;

function cfDecode(hex: string) {
  const key = parseInt(hex.slice(0, 2), 16);
  let out = '';
  for (let i = 2; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
  return out;
}

export function extractEmails(html: string): string[] {
  const found = new Set<string>();
  const add = (raw: string) => {
    let e = raw.trim().toLowerCase().replace(/^mailto:/, '').split('?')[0];
    try { e = decodeURIComponent(e); } catch {}
    const [local, domain] = e.split('@');
    if (!local || !domain || !/^[^@\s]+@[a-z0-9.-]+\.[a-z]{2,12}$/.test(e)) return;
    if (JUNK_LOCAL.has(local) || JUNK_DOMAIN.test(domain) || JUNK_DOMAIN.test(e)) return;
    found.add(e);
  };
  for (const m of html.matchAll(/href=["']mailto:([^"']+)["']/gi)) add(decodeEntities(m[1]));
  for (const m of html.matchAll(/data-cfemail=["']([0-9a-f]+)["']/gi)) add(cfDecode(m[1])); // Cloudflare email protection
  for (const m of html.matchAll(/\/cdn-cgi\/l\/email-protection#([0-9a-f]+)/gi)) add(cfDecode(m[1]));
  const text = htmlToText(html);
  for (const m of text.matchAll(EMAIL_RE)) add(m[0]);
  for (const m of text.matchAll(/([a-z0-9._-]+)\s*[[(]\s*at\s*[\])]\s*([a-z0-9-]+)\s*[[(]\s*dot\s*[\])]\s*([a-z]{2,10})/gi)) add(`${m[1]}@${m[2]}.${m[3]}`);
  return [...found];
}

const WEBMAIL = new Set(['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'icloud.com', 'proton.me', 'protonmail.com']);
const baseName = (d: string) => d.split('.')[0].replace(/[^a-z0-9]/g, '');
const ENTRY = new Set(['hello', 'hi', 'hey', 'contact', 'info', 'team', 'sales', 'partnerships', 'partners', 'growth', 'work', 'projects', 'start', 'newbusiness', 'new', 'enquiries', 'inquiries', 'enquiry', 'studio', 'office', 'talk', 'business', 'letstalk', 'collab']);
const LOW = new Set(['support', 'help', 'billing', 'accounts', 'admin', 'finance', 'invoices', 'press', 'media', 'marketing', 'service', 'customerservice']);

/** Best address to write to: the agency's own domain, a matching first name, then hello@/contact@ style inboxes. */
export function pickEmail(emails: string[], domain: string, firstName: string | null) {
  const score = (e: string) => {
    const [local, d] = e.split('@');
    const root = rootDomain(d) ?? d;
    const own = root === domain || (baseName(root).length >= 4 && (baseName(root).includes(baseName(domain)) || baseName(domain).includes(baseName(root))));
    if (!own && !WEBMAIL.has(d)) return 99; // someone else's address (a client, a tool vendor)
    let s = firstName && local.startsWith(firstName.toLowerCase()) ? 0 : ENTRY.has(local.replace(/[^a-z]/g, '')) ? 1 : LOW.has(local.replace(/[^a-z]/g, '')) ? 3 : 2;
    if (!own) s += 4;
    return s;
  };
  const ranked = emails.map((e) => ({ e, s: score(e) })).filter((x) => x.s < 99).sort((a, b) => a.s - b.s);
  return { best: ranked[0]?.e ?? null, others: ranked.slice(1).map((x) => x.e).slice(0, 4) };
}

const NOT_NAME = new Set(['Our', 'The', 'Meet', 'About', 'Shopify', 'Klaviyo', 'Email', 'Get', 'Book', 'Contact', 'Agency', 'Team', 'Founder', 'Read', 'Learn', 'View', 'Case', 'Studio', 'Hello', 'Hi', 'Hey', 'Home', 'Services', 'Work', 'Why', 'How', 'What', 'We', 'You', 'Your', 'Free', 'Growth', 'Marketing', 'Digital', 'Brand', 'Brands', 'Ecommerce', 'Meta', 'Facebook', 'Google', 'Tiktok', 'TikTok', 'Partner', 'Partners', 'Client', 'Clients', 'Senior', 'Head', 'Lead', 'Chief', 'Director', 'Managing', 'Creative', 'Strategy', 'Account', 'Manager', 'Ads', 'Media', 'Paid', 'Social', 'Retention', 'Lifecycle', 'Results', 'Privacy', 'Terms', 'Cookie', 'All', 'Rights', 'Inc', 'Ltd', 'LLC', 'Excited', 'Here', 'Not', 'Happy', 'So', 'Looking', 'Available', 'Based', 'Glad', 'Proud', 'Sure', 'Also', 'Currently', 'Story', 'Mission', 'Vision', 'Company', 'Agencies', 'Amazon', 'Instagram', 'Linkedin', 'LinkedIn', 'Founders', 'Owner', 'Owners', 'CEO', 'Co', 'Technical', 'Operations', 'Sales', 'Executive', 'Junior', 'Project', 'Product', 'Design', 'Content', 'Business', 'General', 'Customer', 'Success', 'Paid', 'Performance', 'Email', 'Web', 'Development', 'Shopify', 'Commerce', 'Founding', 'Global', 'Group', 'Agency', 'Marketing', 'Media']);

/** A founder's first name when the site states it plainly ("Sarah Lee, Founder", "Founder: Sarah Lee", "I'm Sarah"). */
export function findFounderName(text: string): string | null {
  const patterns = [
    /\b([A-Z][a-z]{1,14})\s+[A-Z][a-zA-Z'-]{1,20}\s*[,|·•\-–—]?\s*(?:Co-?[Ff]ounder|Founder|CEO|Owner|Managing Director|Principal)\b/g,
    /\b(?:Co-?[Ff]ounder|Founder|CEO|Owner)(?:\s*(?:&|and)\s*(?:CEO|Founder|Director|Strategist))?\s*[,:|·•\-–—]?\s*([A-Z][a-z]{1,14})\s+[A-Z][a-zA-Z'-]{1,20}\b/g,
  ];
  // Two-letter matches ("De", "Al") are almost always a fragment of a longer word, not a first name.
  for (const re of patterns) for (const m of text.matchAll(re)) if (!NOT_NAME.has(m[1]) && m[1].length >= 3) return m[1];
  if (/founder|owner|\bceo\b/i.test(text)) {
    for (const m of text.matchAll(/\b(?:I'm|I am)\s+([A-Z][a-z]{2,14})\b/g)) if (!NOT_NAME.has(m[1])) return m[1];
  }
  return null;
}

const TYPE_WORDS: Record<Exclude<AgencyType, 'other'>, RegExp> = {
  email: /klaviyo|email marketing|e-?mail flows?|sms marketing|retention|lifecycle|postscript|omnisend|attentive|email (and|&) sms/g,
  ads: /meta ads|facebook ads|paid social|media buy|\bppc\b|performance marketing|paid (media|ads|advertising)|tiktok ads|google ads|ad creative|\broas\b/g,
  ugc: /\bugc\b|user[- ]generated|creators?\b|influencer|video ads|testimonial/g,
  cro: /\bcro\b|conversion rate|shopify (development|developer|plus|experts?)|web design|landing pages?|site speed/g,
};

const NICHE_WORDS: [string, RegExp][] = [
  ['skincare', /skin ?care|beauty|cosmetic/g],
  ['candles', /candle/g],
  ['fashion', /fashion|apparel|clothing/g],
  ['supplements', /supplement|wellness|nutrition/g],
  ['pet', /\bpets?\b/g],
  ['food', /\bfood\b|beverage|coffee|snack/g],
  ['jewelry', /jewel/g],
  ['home', /home ?decor|furniture|homeware/g],
  ['fitness', /fitness|activewear/g],
];

const count = (text: string, re: RegExp) => (text.match(re) ?? []).length;

function companyName(html: string, domain: string) {
  const meta = (prop: string) =>
    html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']{2,80})["']`, 'i'))?.[1] ??
    html.match(new RegExp(`<meta[^>]+content=["']([^"']{2,80})["'][^>]+(?:property|name)=["']${prop}["']`, 'i'))?.[1];
  const og = meta('og:site_name');
  // Some sites set og:site_name to a generic word like "Agency" or "Home"; fall through to the title or domain then.
  const GENERIC = /^(agency|home|homepage|welcome|website|shop|store|blog|marketing|digital agency)$/i;
  if (og && decodeEntities(og).trim().length <= 40 && !GENERIC.test(decodeEntities(og).trim())) return decodeEntities(og).trim();
  const base = baseName(domain);
  const title = decodeEntities(html.match(/<title[^>]*>([\s\S]{1,200}?)<\/title>/i)?.[1] ?? '').replace(/\s+/g, ' ').trim();
  const parts = title.split(/\s+[|\-–—:·•]\s+/).map((p) => p.trim()).filter((p) => p && p.length <= 40 && !/^home( ?page)?$/i.test(p));
  const norm = (p: string) => p.toLowerCase().replace(/[^a-z0-9]/g, '');
  const match = parts.find((p) => norm(p) && (norm(p).includes(base) || base.includes(norm(p))));
  if (match) return match;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export interface Inspection {
  ok: boolean;
  reason?: string;
  company?: string;
  description?: string | null;
  email?: string | null;
  otherEmails?: string[];
  contactName?: string | null;
  agencyType?: AgencyType;
  nicheHint?: string | null;
}

/** Visit an agency's homepage plus its contact/about pages and decide whether it's worth emailing. */
export async function inspectAgency(domain: string): Promise<Inspection> {
  const home = (await fetchHtml(`https://${domain}/`)) ?? (await fetchHtml(`https://www.${domain}/`));
  if (!home) return { ok: false, reason: 'Website did not load' };
  const host = new URL(home.url).hostname.replace(/^www\./, '');

  const links = new Set<string>();
  for (const m of home.html.matchAll(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,300}?)<\/a>/gi)) {
    const label = `${m[1]} ${htmlToText(m[2])}`.toLowerCase();
    if (!/contact|about|team|get in touch|work with us|let'?s talk|founder|who we are/.test(label)) continue;
    try {
      const u = new URL(decodeEntities(m[1]), home.url);
      if (u.hostname.replace(/^www\./, '') !== host || /\.(pdf|jpe?g|png|zip)$/i.test(u.pathname)) continue;
      u.hash = '';
      links.add(u.toString());
    } catch {}
  }
  const extra = [...links].sort((a, b) => Number(/contact/i.test(b)) - Number(/contact/i.test(a))).slice(0, 3);
  if (!extra.length) extra.push(new URL('/contact', home.url).toString(), new URL('/about', home.url).toString());
  const pages = [home, ...(await Promise.all(extra.map((u) => fetchHtml(u)))).filter((p): p is { url: string; html: string } => !!p)];

  const text = pages.map((p) => htmlToText(p.html)).join(' ');
  const lower = text.toLowerCase();
  const homeLower = htmlToText(home.html).toLowerCase();

  if (!/shopify|e-?commerce|\bdtc\b|\bd2c\b|direct[- ]to[- ]consumer|online (stores?|brands?|retail)|\becom\b/.test(lower)) return { ok: false, reason: 'Not focused on ecommerce' };
  const agencyish = /\bagency\b|\bstudio\b|our clients|case stud|we help|we work with|book a (call|strategy|discovery|free)|free audit|consult|freelanc|our services|our work|portfolio/.test(lower);
  if (!agencyish) return { ok: false, reason: 'Does not look like an agency or freelancer' };
  if (/start (your )?free trial|pricing plans|sign up (for )?free|install (our|the) app|request a demo/.test(homeLower) && !/\bagency\b/.test(homeLower)) return { ok: false, reason: 'Software company, not an agency' };
  const big = lower.match(/\b([1-9]\d{2,4})\+?\s*(employees|team members|specialists|experts|people|staff)\b/);
  if (big && Number(big[1]) >= 150) return { ok: false, reason: `Large agency (${big[1]}+ people)` };

  const scores = (Object.keys(TYPE_WORDS) as Exclude<AgencyType, 'other'>[]).map((t) => [t, count(lower, TYPE_WORDS[t])] as const).sort((a, b) => b[1] - a[1]);
  const agencyType: AgencyType = scores[0][1] >= 2 ? scores[0][0] : 'other';
  const niches = NICHE_WORDS.map(([n, re]) => [n, count(lower, re)] as const).filter((x) => x[1] >= 2).sort((a, b) => b[1] - a[1]);

  const contactName = findFounderName(text);
  const { best, others } = pickEmail(pages.flatMap((p) => extractEmails(p.html)), domain, contactName);
  const metaDesc = home.html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{10,400})["']/i)?.[1]
    ?? home.html.match(/<meta[^>]+content=["']([^"']{10,400})["'][^>]+name=["']description["']/i)?.[1];

  return {
    ok: true,
    company: companyName(home.html, domain),
    description: metaDesc ? decodeEntities(metaDesc).trim().slice(0, 300) : null,
    email: best,
    otherEmails: others,
    // Only greet by name when the email is theirs or a shared inbox; never put a name on someone else's address.
    contactName: contactName && (!best || best.startsWith(contactName.toLowerCase()) || ENTRY.has(best.split('@')[0])) ? contactName : null,
    agencyType,
    nicheHint: niches[0]?.[0] ?? null,
  };
}

/** Emails and domains that must never get a cold email: existing clients and agencies already in the list. */
async function knownContacts(db: SupabaseClient) {
  const [{ data: clients }, { data: prospects }] = await Promise.all([
    db.from('clients').select('email'),
    db.from('prospects').select('email').neq('status', 'pending').not('email', 'is', null),
  ]);
  const emails = new Set<string>();
  const domains = new Set<string>();
  for (const c of clients ?? []) {
    const e = String(c.email).toLowerCase();
    emails.add(e);
    const d = rootDomain(e.split('@')[1] ?? '');
    if (d && !WEBMAIL.has(d)) domains.add(d);
  }
  for (const p of prospects ?? []) emails.add(String(p.email).toLowerCase());
  return { emails, domains };
}

async function processProspect(db: SupabaseClient, p: any, stats: NicheStat[], s: OutreachSettings, known: { emails: Set<string>; domains: Set<string> }, forcedEmail?: string | null) {
  const now = new Date().toISOString();
  if (known.domains.has(p.domain)) {
    await db.from('prospects').update({ status: 'skipped', skip_reason: 'Already a client', updated_at: now }).eq('id', p.id);
    return 'skipped';
  }
  const ins = await inspectAgency(p.domain);
  if (!ins.ok && !forcedEmail) {
    await db.from('prospects').update({ status: 'skipped', skip_reason: ins.reason, updated_at: now }).eq('id', p.id);
    return 'skipped';
  }
  const email = forcedEmail?.trim().toLowerCase() || ins.email || null;
  const fields = {
    company: ins.company ?? p.company ?? p.domain,
    description: ins.description ?? null,
    contact_name: ins.contactName ?? null,
    other_emails: ins.otherEmails ?? [],
    agency_type: ins.agencyType ?? 'other',
    niche_hint: ins.nicheHint ?? null,
    email,
    updated_at: now,
  };
  if (!email) {
    await db.from('prospects').update({ ...fields, status: 'no_email' }).eq('id', p.id);
    return 'no_email';
  }
  if (known.emails.has(email)) {
    await db.from('prospects').update({ ...fields, status: 'skipped', skip_reason: 'Same email as another agency or client' }).eq('id', p.id);
    return 'skipped';
  }
  known.emails.add(email);
  await db.from('prospects').update({ ...fields, status: 'new', skip_reason: null, ...draftFirst(fields, stats, s) }).eq('id', p.id);
  return 'new';
}

/** Check waiting websites, 4 at a time, until the time budget runs out. */
export async function crawlPending(db: SupabaseClient, { budgetMs = 45_000, limit = 24 }: { budgetMs?: number; limit?: number } = {}) {
  const started = Date.now();
  const { data: rows } = await db.from('prospects').select('*').eq('status', 'pending').order('created_at').limit(limit);
  const tally = { checked: 0, ready: 0, noEmail: 0, skipped: 0, remaining: 0 };
  if (rows?.length) {
    const [stats, s, known] = await Promise.all([nicheStats(db), getSettings(db), knownContacts(db)]);
    const queue = [...rows];
    const worker = async () => {
      while (queue.length && Date.now() - started < budgetMs) {
        const p = queue.shift()!;
        try {
          const r = await processProspect(db, p, stats, s, known);
          tally.checked++;
          if (r === 'new') tally.ready++;
          else if (r === 'no_email') tally.noEmail++;
          else tally.skipped++;
        } catch (err) {
          await db.from('prospects').update({ status: 'skipped', skip_reason: `Check failed: ${(err as Error).message.slice(0, 120)}` }).eq('id', p.id);
          tally.checked++;
          tally.skipped++;
        }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (tally.checked) await logJob(db, 'outreach', `Checked ${tally.checked} agency websites: ${tally.ready} ready to email, ${tally.noEmail} without a public email, ${tally.skipped} skipped`);
  }
  const { count: left } = await db.from('prospects').select('id', { count: 'exact', head: true }).eq('status', 'pending');
  tally.remaining = left ?? 0;
  return tally;
}

/** Add one agency by hand (e.g. found on LinkedIn). Checks the site right away. */
export async function addAgency(db: SupabaseClient, website: string, email?: string | null) {
  const domain = rootDomain(website);
  if (!domain) return { ok: false as const, error: 'That website address does not look right.' };
  const { data: existing } = await db.from('prospects').select('id, status').eq('domain', domain).maybeSingle();
  if (existing && existing.status !== 'pending') return { ok: false as const, error: `${domain} is already in your list (${existing.status.replace('_', ' ')}).` };
  const row = existing ?? (await db.from('prospects').insert({ domain, website: `https://${domain}`, source_query: 'Added by hand', status: 'pending' }).select().single()).data;
  if (!row) return { ok: false as const, error: 'Could not save it.' };
  const [stats, s, known] = await Promise.all([nicheStats(db), getSettings(db), knownContacts(db)]);
  const result = await processProspect(db, { ...row, domain }, stats, s, known, email);
  return { ok: true as const, result, domain };
}

/** Rewrite the first email for agencies that haven't been emailed yet (e.g. after new leads or new settings). */
export async function redraftReady(db: SupabaseClient, ids?: string[]) {
  const [stats, s] = await Promise.all([nicheStats(db), getSettings(db)]);
  let q = db.from('prospects').select('id, company, contact_name, agency_type, niche_hint').eq('status', 'new');
  if (ids?.length) q = q.in('id', ids);
  const { data } = await q;
  for (const p of data ?? []) await db.from('prospects').update({ ...draftFirst(p, stats, s), updated_at: new Date().toISOString() }).eq('id', p.id);
  return data?.length ?? 0;
}
