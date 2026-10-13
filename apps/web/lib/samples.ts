import type { SupabaseClient } from '@supabase/supabase-js';

/** Up to n leads from the shared pool for a niche, most recently active advertisers first. Falls back to the newest leads. */
export async function pickSampleLeads(db: SupabaseClient, niche: string, n = 10): Promise<{ leads: any[]; matched: boolean }> {
  const safe = niche.replace(/[%,()]/g, '');
  const freshest = (rows: any[] | null) =>
    (rows ?? []).sort((a, b) => String(b.raw?.lastAdSeen ?? '').localeCompare(String(a.raw?.lastAdSeen ?? ''))).slice(0, n);
  const { data: hits } = await db.from('leads').select('*').is('client_id', null)
    .or(`keyword.ilike.%${safe}%,company.ilike.%${safe}%,website.ilike.%${safe}%`)
    .order('created_at', { ascending: false }).limit(100);
  const leads = freshest(hits);
  if (leads.length) return { leads, matched: true };
  const { data: recent } = await db.from('leads').select('*').is('client_id', null).order('created_at', { ascending: false }).limit(100);
  return { leads: freshest(recent), matched: false };
}
