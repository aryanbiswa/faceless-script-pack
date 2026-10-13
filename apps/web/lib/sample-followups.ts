import { createHmac } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { BRAND } from './brand';
import { esc, sendEmail } from './email';
import { logJob } from './log';
import { siteUrl } from './runs';
import { getSettings, type OutreachSettings } from './outreach';
import { checkInbox, loadMailbox } from './mailbox';
import { PLANS } from './plans';

// People who asked for 10 free leads on the website opted in, so their follow-ups go out from support@daure.in
// through Resend (with a one-click unsubscribe). The sequence stops on a reply, an unsubscribe, or becoming a client.

const secret = () => process.env.APP_ENCRYPTION_KEY || process.env.CRON_SECRET || 'unset';
export const unsubscribeToken = (email: string) => createHmac('sha256', secret()).update(`unsub:${email.toLowerCase()}`).digest('base64url').slice(0, 32);
export const unsubscribeUrl = (email: string) => `${siteUrl()}/unsubscribe?e=${encodeURIComponent(email.toLowerCase())}&t=${unsubscribeToken(email)}`;

/** Our own test requests never get follow-ups. */
export const isOwnAddress = (email: string) => {
  const e = email.toLowerCase();
  return e === (process.env.ADMIN_EMAIL ?? '').toLowerCase() || e.endsWith('@daure.in');
};

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Leads from the pool for this niche that the person hasn't been sent yet, most recently active first. */
async function freshLeads(db: SupabaseClient, niche: string, exclude: string[], n: number) {
  const safe = niche.replace(/[%,()]/g, '');
  const { data } = await db.from('leads').select('dedup_key, company, website, email, raw').is('client_id', null)
    .or(`keyword.ilike.%${safe}%,company.ilike.%${safe}%,website.ilike.%${safe}%`).order('created_at', { ascending: false }).limit(300);
  const skip = new Set(exclude);
  const rows = (data ?? []).filter((l) => !skip.has(l.dedup_key))
    .sort((a, b) => String(b.raw?.lastAdSeen ?? '').localeCompare(String(a.raw?.lastAdSeen ?? '')));
  return { total: rows.length, picked: rows.slice(0, n) };
}

export interface FollowupDraft { subject: string; text: string; html: string; leadKeys: string[] }

/** Follow-up number n (1-based) for one sample request. Reads the lead pool but sends nothing. */
export async function draftSampleFollowup(db: SupabaseClient, r: any, n: number, s: OutreachSettings): Promise<FollowupDraft> {
  const niche = String(r.niche || 'Shopify');
  const site = siteUrl().replace(/^https?:\/\//, '');
  const last = n >= s.sample_followup_max;
  let body: string;
  let leadKeys: string[] = [];

  if (last) {
    body = `This is my last email about it. If you'd like a fresh list of Shopify brands running Meta ads every Monday later on, just reply "yes" or visit ${site}.\n\nThanks for trying the sample.`;
  } else if (n === 1) {
    body = [
      `Did the ${r.lead_count || 10} ${niche} brands help? Each one is a Shopify store running Meta ads right now, with a contact and a first line you can send.`,
      '',
      'I can send you a fresh list like that, every brand with a contact email:',
      ...PLANS.map((p) => `- ${p.name}, $${p.price} a month: ${p.summary}`),
      '',
      'Want me to set you up? Just reply with the plan and your niche.',
    ].join('\n');
  } else if (n === 3) {
    body = `Quick question: which niches do your clients sell in? Reply with one or two and I'll pull a fresh list for those, free.`;
  } else {
    const { total, picked } = await freshLeads(db, niche, r.sent_lead_keys ?? [], 3);
    if (picked.length >= 3) {
      leadKeys = picked.map((l) => l.dedup_key);
      const list = picked.map((l, i) => `${i + 1}. ${l.company} (${String(l.website ?? '').replace(/^https?:\/\//, '').replace(/\/$/, '')}): ${l.raw?.adsCount ?? 0} Meta ad${(l.raw?.adsCount ?? 0) === 1 ? '' : 's'} running${(l.raw?.missingApps ?? [])[0] ? `, no ${String(l.raw.missingApps[0]).replace(/^an? /, '').replace(/ like Klaviyo$/, '')}` : ''}`).join('\n');
      body = `Here are 3 more ${niche} brands running Meta ads that weren't in your sample on ${fmtDay(r.created_at)} (${total} more are in the list right now):\n\n${list}\n\nSubscribers get the full list every Monday, with contacts and a first line for each brand. Reply "yes" and I'll set you up.`;
    } else {
      body = `Quick question: which niches do your clients sell in? Reply with one or two and I'll pull a fresh list for those, free.`;
    }
  }

  const unsub = unsubscribeUrl(r.email);
  const address = s.postal_address?.trim() ? `\n${s.postal_address.trim()}` : '';
  const text = `Hi,\n\n${body}\n\n${s.signoff.trim()}\n\n--\nYou asked for free leads on ${site}. Don't want these emails? Unsubscribe: ${unsub}${address}`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#1b1a18;font-size:15px;line-height:1.55">${esc(`Hi,\n\n${body}\n\n${s.signoff.trim()}`).replace(/\n/g, '<br>')}<p style="color:#858079;font-size:12px;margin-top:24px">You asked for free leads on ${esc(site)}. <a href="${esc(unsub)}" style="color:#858079">Unsubscribe</a>${address ? `<br>${esc(address.trim()).replace(/\n/g, '<br>')}` : ''}</p></div>`;
  return { subject: `Re: Your ${r.lead_count || 10} sample leads from ${BRAND}`, text, html, leadKeys };
}

/**
 * Send every follow-up that is due (or the ones in `ids` right now). Checks the inbox for replies first when a
 * mailbox is connected, and skips clients and our own test addresses.
 */
export async function runSampleFollowups(db: SupabaseClient, opts: { ids?: string[] } = {}) {
  const s = await getSettings(db);
  const tally = { sent: 0, failed: 0, stopped: 0 };
  if (!s.sample_followups_enabled && !opts.ids) return tally;
  // CAN-SPAM: no postal address, no marketing email.
  if (!s.postal_address?.trim()) {
    await logJob(db, 'sample', 'Sample follow-ups paused: add your postal address in Outreach settings (US law requires it in every marketing email)', 'warn');
    return tally;
  }
  if (await loadMailbox(db)) await checkInbox(db);

  let q = db.from('sample_requests').select('*').eq('status', 'following_up').not('emailed_at', 'is', null).order('next_followup_at').limit(50);
  q = opts.ids?.length ? q.in('id', opts.ids) : q.lte('next_followup_at', new Date().toISOString());
  const { data: rows } = await q;
  if (!rows?.length) return tally;

  const { data: clients } = await db.from('clients').select('email');
  const clientEmails = new Set((clients ?? []).map((c) => String(c.email).toLowerCase()));

  for (const r of rows) {
    const email = String(r.email).toLowerCase();
    if (clientEmails.has(email)) { await db.from('sample_requests').update({ status: 'client', next_followup_at: null }).eq('id', r.id); tally.stopped++; continue; }
    if (isOwnAddress(email)) { await db.from('sample_requests').update({ status: 'stopped', next_followup_at: null }).eq('id', r.id); tally.stopped++; continue; }
    if (r.followups_sent >= s.sample_followup_max) { await db.from('sample_requests').update({ status: 'done', next_followup_at: null }).eq('id', r.id); continue; }

    const n = r.followups_sent + 1;
    const d = await draftSampleFollowup(db, r, n, s);
    const unsub = unsubscribeUrl(email);
    const sent = await sendEmail(email, d.subject, d.html, {
      text: d.text,
      fromName: `${s.sender_name} from ${BRAND}`,
      headers: { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    });
    const now = new Date();
    if (sent.ok) {
      const done = n >= s.sample_followup_max;
      await db.from('sample_requests').update({
        followups_sent: n,
        last_followup_at: now.toISOString(),
        next_followup_at: done ? null : new Date(now.getTime() + s.sample_followup_days * 86_400_000).toISOString(),
        status: done ? 'done' : 'following_up',
        sent_lead_keys: [...(r.sent_lead_keys ?? []), ...d.leadKeys],
        email_error: null,
      }).eq('id', r.id);
      tally.sent++;
    } else {
      await db.from('sample_requests').update({ email_error: `Follow-up ${n} failed: ${sent.error}` }).eq('id', r.id);
      tally.failed++;
    }
  }
  if (tally.sent || tally.failed) await logJob(db, 'sample', `Sample follow-ups: ${tally.sent} sent, ${tally.failed} failed`, tally.failed ? 'warn' : 'info');
  return tally;
}

/** Stop all follow-ups to an address (unsubscribe link or a "stop" reply). */
export async function unsubscribe(db: SupabaseClient, email: string) {
  await db.from('sample_requests').update({ status: 'unsubscribed', next_followup_at: null }).ilike('email', email).in('status', ['following_up', 'done', 'replied', 'stopped']);
  await db.from('prospects').update({ status: 'do_not_contact', skip_reason: 'Unsubscribed by link' }).ilike('email', email).not('status', 'eq', 'client');
  await logJob(db, 'sample', `${email} unsubscribed`);
}
