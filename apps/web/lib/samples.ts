import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Up to n leads from the shared pool for a niche. Brands with an email come first (a sample has to be usable), then
 * ones reachable on Instagram; most recently active advertisers first within each group. Falls back to the newest leads.
 */
export async function pickSampleLeads(db: SupabaseClient, niche: string, n = 10): Promise<{ leads: any[]; matched: boolean }> {
  const safe = niche.replace(/[%,()]/g, '');
  const reach = (l: any) => (l.email ? 2 : l.raw?.instagram ? 1 : 0);
  const best = (rows: any[] | null) =>
    (rows ?? []).sort((a, b) => reach(b) - reach(a) || String(b.raw?.lastAdSeen ?? '').localeCompare(String(a.raw?.lastAdSeen ?? ''))).slice(0, n);
  const { data: hits } = await db.from('leads').select('*').is('client_id', null)
    .or(`keyword.ilike.%${safe}%,company.ilike.%${safe}%,website.ilike.%${safe}%`)
    .order('created_at', { ascending: false }).limit(300);
  const leads = best(hits);
  if (leads.length) return { leads, matched: true };
  const { data: recent } = await db.from('leads').select('*').is('client_id', null).not('email', 'is', null).order('created_at', { ascending: false }).limit(300);
  return { leads: best(recent), matched: false };
}
