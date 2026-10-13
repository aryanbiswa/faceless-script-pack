import type { SupabaseClient } from '@supabase/supabase-js';
import { logJob } from './log';

// The scanner only reads a store's homepage and contact page, so about half the brands came back without an email.
// Shopify stores almost always print their inbox on the built-in policy pages (contact information, privacy,
// refunds), so this pass reads those for every lead that is still missing an email. Free: plain page fetches.

const PATHS = [
  '/policies/contact-information',
  '/policies/privacy-policy',
  '/policies/refund-policy',
  '/policies/terms-of-service',
  '/policies/shipping-policy',
  '/pages/contact',
  '/pages/contact-us',
  '/pages/about',
  '/pages/about-us',
  '/pages/faq',
];

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,10}(?![a-z])/gi;
const JUNK = /(example\.|sentry|wixpress|shopify\.com|domain\.com|email\.com|yourstore|yourdomain|@2x|u003e)/i;
const FILE_TLD = /\.(css|js|png|jpe?g|gif|webp|svg|woff2?|ttf|ico|json|map)$/i;
// Addresses that exist for legal reasons and nobody reads for sales.
const ROLE_SKIP = /^(\w*privacy\w*|unsubscribe\w*|dmca|copyright|trademark|gdpr|dpo|legal|compliance|no-?reply|donotreply|do-not-reply|abuse|postmaster|careers|jobs|accessibility|ccpa|dataprotection|data\.protection)@/i;
const GOOD_LOCAL = /^(hello|hi|hey|info|support|contact|help|care|team|sales|orders|service|customerservice|customer\.service|customercare|shop|founder|owner)@/i;
const WEBMAIL = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'zoho.com']);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

const baseName = (host: string) => host.toLowerCase().replace(/^www\./, '').replace(/^(shop|store|try|get)\./, '').split('.')[0].replace(/[^a-z0-9]/g, '');

/** Same brand as the store (domain or brand name), or the founder's webmail. */
function ownership(email: string, host: string, brand: string): 'own' | 'webmail' | 'other' {
  const domain = email.split('@')[1] ?? '';
  if (WEBMAIL.has(domain)) return 'webmail';
  const a = baseName(domain);
  const b = baseName(host);
  const k = brand.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (a && b && (a === b || a.includes(b) || b.includes(a))) return 'own';
  if (k.length >= 4 && a && (a.includes(k) || k.includes(a))) return 'own';
  return 'other';
}

function emailsIn(html: string): string[] {
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const out = new Set<string>();
  for (const m of text.matchAll(/mailto:([^"'?\s>]+)/gi)) out.add(decodeURIComponent(m[1]).toLowerCase());
  for (const m of text.matchAll(EMAIL_RE)) out.add(m[0].toLowerCase());
  return [...out].filter((e) => !JUNK.test(e) && !FILE_TLD.test(e) && !ROLE_SKIP.test(e) && /^[a-z0-9]/.test(e));
}

const score = (e: string, host: string, brand: string) => {
  const o = ownership(e, host, brand);
  return (o === 'own' ? 4 : o === 'webmail' ? 3 : 1) + (GOOD_LOCAL.test(e) ? 1 : 0);
};

/** Best inbox for a store, read from its policy and contact pages. Stops early once it finds the brand's own address. */
export async function findStoreEmail(website: string, brand = ''): Promise<{ email: string | null; emails: string[]; source: string | null }> {
  let origin: string;
  try { origin = new URL(website).origin; } catch { return { email: null, emails: [], source: null }; }
  const host = new URL(origin).hostname;
  const found = new Map<string, string>();
  for (const path of PATHS) {
    try {
      const res = await fetch(origin + path, { headers: { 'user-agent': UA, accept: 'text/html' }, signal: AbortSignal.timeout(8000), redirect: 'follow' });
      if (!res.ok) continue;
      for (const e of emailsIn(await res.text())) if (!found.has(e)) found.set(e, path);
      if ([...found.keys()].some((e) => ownership(e, host, brand) !== 'other')) break;
    } catch { /* page missing or slow: try the next one */ }
  }
  const emails = [...found.keys()].sort((x, y) => score(y, host, brand) - score(x, host, brand)).slice(0, 5);
  return { email: emails[0] ?? null, emails, source: emails[0] ? found.get(emails[0]) ?? null : null };
}

/**
 * Find emails for leads that don't have one yet. Each brand is checked once (raw.emailCheckedAt), and the result is
 * written to every copy of that lead: the shared pool and each client's list.
 */
export async function fillMissingEmails(db: SupabaseClient, opts: { budgetMs?: number; limit?: number } = {}) {
  const deadline = Date.now() + (opts.budgetMs ?? 120_000);
  const { data } = await db.from('leads').select('dedup_key, company, website, raw').is('client_id', null).is('email', null)
    .is('raw->emailCheckedAt', null).order('created_at', { ascending: false }).limit(opts.limit ?? 200);
  const queue = [...(data ?? [])];
  const tally = { checked: 0, found: 0, left: 0 };

  async function apply(lead: any) {
    const r = await findStoreEmail(lead.website ?? `https://${lead.dedup_key}`, lead.company ?? '');
    const { data: copies } = await db.from('leads').select('id, raw').eq('dedup_key', lead.dedup_key).is('email', null);
    const checkedAt = new Date().toISOString();
    for (const c of copies ?? []) {
      const raw = { ...(c.raw ?? {}), emailCheckedAt: checkedAt };
      if (r.email) Object.assign(raw, { primaryEmail: r.email, emails: r.emails, emailSource: r.source });
      await db.from('leads').update(r.email ? { email: r.email, raw } : { raw }).eq('id', c.id);
    }
    tally.checked++;
    if (r.email) tally.found++;
  }

  await Promise.all(Array.from({ length: 8 }, async () => {
    while (queue.length && Date.now() < deadline - 10_000) await apply(queue.shift());
  }));
  tally.left = queue.length;
  if (tally.checked) await logJob(db, 'enrich', `Email finder: ${tally.found} of ${tally.checked} brands now have an email${tally.left ? `, ${tally.left} left for next time` : ''}`);
  return tally;
}
