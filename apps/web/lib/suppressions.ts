import type { SupabaseClient } from '@supabase/supabase-js';

// Businesses that asked to be removed. Their leads are deleted and future scans skip them.

export function domainOf(input: string): string | null {
  const raw = input.trim().toLowerCase();
  if (!raw) return null;
  try {
    const host = new URL(/^https?:\/\//.test(raw) ? raw : `https://${raw}`).hostname.replace(/^www\./, '');
    return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) ? host : null;
  } catch {
    return null;
  }
}

/** A domain is suppressed if it, or the site it belongs to (shop.brand.com -> brand.com), is on the list. */
export function isSuppressed(domain: string, list: Set<string>): boolean {
  const d = domain.toLowerCase().replace(/^www\./, '');
  if (list.has(d)) return true;
  const parts = d.split('.');
  for (let i = 1; i < parts.length - 1; i++) if (list.has(parts.slice(i).join('.'))) return true;
  return false;
}

export async function suppressionSet(db: SupabaseClient): Promise<Set<string>> {
  const { data } = await db.from('suppressions').select('domain').limit(50000);
  return new Set((data ?? []).map((r) => r.domain));
}

/** Delete every copy of a business's leads (pool and client lists) and stop emailing it from outreach. */
export async function removeBusiness(db: SupabaseClient, domain: string) {
  const { data: rows } = await db.from('leads').select('id, dedup_key').or(`dedup_key.eq.${domain},dedup_key.like.%.${domain}`);
  const ids = (rows ?? []).map((r) => r.id);
  for (let i = 0; i < ids.length; i += 200) await db.from('leads').delete().in('id', ids.slice(i, i + 200));
  await db.from('prospects').update({ status: 'do_not_contact', skip_reason: 'Asked to be removed' }).or(`domain.eq.${domain},domain.like.%.${domain}`);
  return ids.length;
}
