'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { logJob } from '@/lib/log';
import { BRAND } from '@/lib/brand';
import { esc, leadsTableHtml, sendEmail } from '@/lib/email';
import { pickSampleLeads } from '@/lib/samples';
import { createClientAndInvite } from '@/lib/invite';
import { getSettings } from '@/lib/outreach';
import { runSampleFollowups } from '@/lib/sample-followups';

const PATH = '/admin/samples';

/** One click: add them as a client on the plan they picked and email their portal login. */
export async function makeSampleClient(formData: FormData) {
  const { db } = await requireAdmin();
  const { data: r } = await db.from('sample_requests').select('*').eq('id', String(formData.get('id'))).maybeSingle();
  if (!r) return revalidatePath(PATH);
  const res = await createClientAndInvite(db, { email: r.email, plan: String(formData.get('plan') ?? 'starter'), niche: r.niche, notes: `Asked for a free ${r.niche} sample on ${String(r.created_at).slice(0, 10)}.` });
  if (!res.ok) await logJob(db, 'admin', `Make client failed for ${r.email}: ${res.error}`, 'error');
  revalidatePath(PATH);
  revalidatePath('/admin/clients');
}

export async function setSampleStatus(formData: FormData) {
  const { db } = await requireAdmin();
  const id = String(formData.get('id'));
  const status = String(formData.get('status'));
  if (status === 'following_up') {
    const s = await getSettings(db);
    await db.from('sample_requests').update({ status, next_followup_at: new Date(Date.now() + s.sample_followup_days * 86_400_000).toISOString() }).eq('id', id);
  } else if (status === 'stopped') {
    await db.from('sample_requests').update({ status, next_followup_at: null }).eq('id', id);
  }
  revalidatePath(PATH);
}

export async function sendNextNow(formData: FormData) {
  const { db } = await requireAdmin();
  await runSampleFollowups(db, { ids: [String(formData.get('id'))] });
  revalidatePath(PATH);
}

/** Send the 10 sample leads again (for a request whose email failed, or that had no leads at the time). */
export async function resendSample(formData: FormData) {
  const { db } = await requireAdmin();
  const { data: r } = await db.from('sample_requests').select('*').eq('id', String(formData.get('id'))).maybeSingle();
  if (!r) return revalidatePath(PATH);
  const { leads, matched } = await pickSampleLeads(db, r.niche ?? '');
  if (!leads.length) {
    await logJob(db, 'sample', `No leads to send ${r.email} yet. Run a scan first.`, 'warn');
    return revalidatePath(PATH);
  }
  const sent = await sendEmail(
    r.email,
    `Your ${leads.length} sample leads from ${BRAND}`,
    `<div style="font-family:Arial,Helvetica,sans-serif;color:#1b1a18;font-size:15px;line-height:1.5"><p>Here are ${leads.length} brands running Meta ads from our latest scan${matched ? ` for <b>${esc(r.niche)}</b>` : ''}, with contact details and a first line you can send.</p>${leadsTableHtml(leads)}<p>Want a fresh list like this every Monday? Reply to this email.</p></div>`,
  );
  const s = await getSettings(db);
  await db.from('sample_requests').update(sent.ok
    ? { emailed_at: new Date().toISOString(), email_error: null, lead_count: leads.length, sent_lead_keys: leads.map((l: any) => l.dedup_key), next_followup_at: new Date(Date.now() + s.sample_followup_days * 86_400_000).toISOString() }
    : { email_error: sent.error ?? 'send failed' }).eq('id', r.id);
  await logJob(db, 'sample', sent.ok ? `Sample re-sent to ${r.email} (${leads.length} leads)` : `Sample to ${r.email} failed: ${sent.error}`, sent.ok ? 'info' : 'error');
  revalidatePath(PATH);
}

export async function saveSampleSettings(formData: FormData) {
  const { db } = await requireAdmin();
  const int = (k: string, min: number, max: number, d: number) => Math.min(max, Math.max(min, Number(formData.get(k)) || d));
  await db.from('outreach_settings').update({
    sample_followups_enabled: formData.get('enabled') === 'on',
    sample_followup_days: int('days', 1, 14, 2),
    sample_followup_max: int('max', 1, 8, 4),
    updated_at: new Date().toISOString(),
  }).eq('id', 1);
  revalidatePath(PATH);
}
