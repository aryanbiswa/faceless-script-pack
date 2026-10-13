import type { SupabaseClient } from '@supabase/supabase-js';
import { planOf } from './plans';
import { emailButton, esc, sendEmail } from './email';
import { BRAND } from './brand';
import { logJob } from './log';
import { siteUrl } from './runs';

/**
 * Email someone a one-click login to their client portal.
 * Supabase's own invite email links return tokens in a URL fragment our server callback can't read,
 * so mint the one-time token here and send a token_hash link through Resend instead.
 */
export async function sendPortalInvite(db: SupabaseClient, rawEmail: string): Promise<{ ok: boolean; error?: string }> {
  const email = rawEmail.trim().toLowerCase();
  let link = await db.auth.admin.generateLink({ type: 'invite', email });
  if (link.error) link = await db.auth.admin.generateLink({ type: 'magiclink', email }); // already has a login
  const props = link.data?.properties;
  if (link.error || !props?.hashed_token) {
    const error = link.error?.message ?? 'no token returned';
    await logJob(db, 'admin', `Invite to ${email} failed: ${error}`, 'error');
    return { ok: false, error };
  }
  const url = `${siteUrl()}/auth/callback?token_hash=${encodeURIComponent(props.hashed_token)}&type=${props.verification_type}&next=/portal`;
  const sent = await sendEmail(
    email,
    `Your ${BRAND} lead list is ready`,
    `<div style="font-family:Arial,Helvetica,sans-serif;color:#1b1a18;font-size:15px;line-height:1.5"><p>Your ${esc(BRAND)} account is set up. Click below to open your lead list. No password needed.</p><p>${emailButton(url, 'Open my leads')}</p><p style="color:#57534e;font-size:13px">This button works once and expires in 1 hour. After that, log in any time at <a href="${esc(siteUrl())}/login" style="color:#c04e0b">${esc(siteUrl().replace(/^https?:\/\//, ''))}/login</a> with this email address.</p></div>`,
  );
  await logJob(db, 'admin', sent.ok ? `Portal invite sent to ${email}` : `Invite to ${email} failed: ${sent.error}`, sent.ok ? 'info' : 'error');
  return sent;
}

/**
 * Add (or update) a client in one step and send their portal login. Status starts as "trial": they get leads in the
 * portal and on Mondays straight away; set them to "active" on the Clients page once they've paid.
 */
export async function createClientAndInvite(db: SupabaseClient, c: { email: string; name?: string | null; company?: string | null; plan: string; niche?: string | null; notes: string }) {
  const email = c.email.trim().toLowerCase();
  const plan = planOf(c.plan).id;
  const keywords = c.niche ? [c.niche.trim().toLowerCase()] : [];
  const { data: existing } = await db.from('clients').select('id, niche_config').eq('email', email).maybeSingle();
  const row = { email, name: c.name ?? '', company: c.company ?? '', plan, niche_config: { keywords: existing ? [...new Set([...(existing.niche_config?.keywords ?? []), ...keywords])] : keywords }, notes: c.notes };
  const { error } = existing ? await db.from('clients').update(row).eq('id', existing.id) : await db.from('clients').insert(row);
  if (error) return { ok: false as const, error: error.message };
  // Link an existing login now (the signup trigger only links new users).
  const { data: profile } = await db.from('profiles').select('id').ilike('email', email).maybeSingle();
  if (profile) await db.from('clients').update({ profile_id: profile.id }).eq('email', email).is('profile_id', null);
  await db.from('sample_requests').update({ status: 'client' }).ilike('email', email).in('status', ['following_up', 'replied', 'done', 'stopped']);
  await logJob(db, 'admin', `${existing ? 'Updated' : 'Added'} client ${email} (${plan})`);
  const invite = await sendPortalInvite(db, email);
  return { ok: true as const, invited: invite.ok, inviteError: invite.error };
}
