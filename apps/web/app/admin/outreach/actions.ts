'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { logJob } from '@/lib/log';
import { esc, leadsTableHtml } from '@/lib/email';
import { pickSampleLeads } from '@/lib/samples';
import { PROVIDERS, checkInbox, mailboxInfo, sendFromMailbox, verifyMailbox } from '@/lib/mailbox';
import { encryptSecret } from '@/lib/crypto';
import { createClientAndInvite } from '@/lib/invite';
import { addAgency, crawlPending, draftFollowup, getSettings, quoteOriginal, redraftReady, sentLast24h, startAgencySearch } from '@/lib/outreach';

const PATH = '/admin/outreach';
const EMAIL_OK = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;

export interface SendResult { ok: boolean; error?: string; stop?: boolean; left: number }

/** Send one first email or follow-up from the connected mailbox. The browser calls this once per selected agency. */
export async function sendOne(input: { id: string; kind: 'first' | 'followup'; email: string; subject: string; body: string }): Promise<SendResult> {
  const { db } = await requireAdmin();
  const s = await getSettings(db);
  const used = await sentLast24h(db);
  const left = Math.max(0, s.daily_limit - used);
  if (!left) return { ok: false, stop: true, left, error: `Daily limit reached (${s.daily_limit} emails in 24 hours). The rest stay here for tomorrow.` };

  const { data: p } = await db.from('prospects').select('*').eq('id', input.id).maybeSingle();
  if (!p) return { ok: false, left, error: 'This agency is no longer in the list.' };
  const name = p.company ?? p.domain;
  const expected = input.kind === 'first' ? 'new' : 'sent';
  if (p.status !== expected) return { ok: false, left, error: `${name} is now "${String(p.status).replace(/_/g, ' ')}", so it was not emailed.` };
  const email = input.email.trim().toLowerCase();
  if (!EMAIL_OK.test(email)) return { ok: false, left, error: `${name}: "${input.email}" is not a valid email address.` };
  const subject = input.subject.trim();
  const body = input.body.replace(/\r\n/g, '\n').trim();
  if (!subject || !body) return { ok: false, left, error: `${name}: subject and message can't be empty.` };

  // CAN-SPAM: every sales email needs a working opt-out and the sender's postal address.
  const address = s.postal_address?.trim();
  if (!address) return { ok: false, stop: true, left, error: 'Add your postal address in Outreach settings first. US law (CAN-SPAM) requires it in every sales email.' };
  let text = body;
  if (!/reply "no"/i.test(text)) text += `\n\nNot relevant? Reply "no" and I won't email you again.`;
  if (!text.includes(address.split('\n')[0])) text += `\n${address}`;
  let inReplyTo: string | null = null;
  if (input.kind === 'followup') {
    if (!p.sent_at || Date.parse(p.sent_at) > Date.now() - s.followup_days * 86_400_000) return { ok: false, left, error: `${name}: the follow-up isn't due yet.` };
    inReplyTo = p.last_message_id ?? null;
    const { data: first } = await db.from('outreach_messages').select('body, sent_at').eq('prospect_id', p.id).eq('kind', 'first').is('error', null).order('sent_at').limit(1).maybeSingle();
    if (first?.body) text += quoteOriginal(first.sent_at, s.sender_name, (await mailboxInfo(db))?.email ?? '', first.body);
  }

  const r = await sendFromMailbox(db, { to: email, fromName: s.sender_name, subject, text, inReplyTo });
  await db.from('outreach_messages').insert({ prospect_id: p.id, kind: input.kind, to_email: email, subject, body: text, message_id: r.ok ? r.messageId : null, error: r.ok ? null : r.error });
  if (!r.ok) {
    await logJob(db, 'outreach', `Email to ${email} failed: ${r.error}`, 'error');
    return { ok: false, stop: true, left, error: r.error };
  }

  const now = new Date().toISOString();
  if (input.kind === 'first') {
    const next = draftFollowup({ ...p, thread_subject: subject }, s);
    await db.from('prospects').update({ status: 'sent', email, sent_at: now, thread_subject: subject, last_message_id: r.messageId, subject: next.subject, body: next.body, updated_at: now }).eq('id', p.id);
  } else {
    await db.from('prospects').update({ status: 'followed_up', followed_up_at: now, last_message_id: r.messageId, subject, body, updated_at: now }).eq('id', p.id);
  }
  return { ok: true, left: left - 1 };
}

/** Before follow-ups go out: look for replies first, so nobody who answered gets chased. */
export async function prepareFollowups() {
  const { db } = await requireAdmin();
  return checkInbox(db);
}

export async function checkInboxNow() {
  const { db } = await requireAdmin();
  const r = await checkInbox(db);
  revalidatePath(PATH);
  return r;
}

export async function crawlBatch() {
  const { db } = await requireAdmin();
  return crawlPending(db, { budgetMs: 40_000, limit: 12 });
}

export async function findNow() {
  const { db } = await requireAdmin();
  try {
    await startAgencySearch(db);
  } catch (err) {
    await logJob(db, 'outreach', `Agency finder could not start: ${(err as Error).message}`, 'error');
  }
  revalidatePath(PATH);
}

export async function setStatus(formData: FormData) {
  const { db } = await requireAdmin();
  const id = String(formData.get('id'));
  const status = String(formData.get('status'));
  const reason = String(formData.get('reason') ?? '') || null;
  const { data: p } = await db.from('prospects').select('email, status').eq('id', id).maybeSingle();
  if (!p) return revalidatePath(PATH);
  if (status === 'restore') {
    await db.from('prospects').update({ status: p.email ? 'new' : 'no_email', skip_reason: null, updated_at: new Date().toISOString() }).eq('id', id);
    if (p.email) await redraftReady(db, [id]);
  } else if (['skipped', 'do_not_contact', 'not_interested', 'interested', 'replied'].includes(status)) {
    await db.from('prospects').update({ status, skip_reason: reason, updated_at: new Date().toISOString() }).eq('id', id);
  }
  revalidatePath(PATH);
}

export async function saveEmail(formData: FormData) {
  const { db } = await requireAdmin();
  const id = String(formData.get('id'));
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  if (!EMAIL_OK.test(email)) return revalidatePath(PATH);
  await db.from('prospects').update({ email, status: 'new', skip_reason: null, updated_at: new Date().toISOString() }).eq('id', id);
  await redraftReady(db, [id]);
  revalidatePath(PATH);
}

export async function addByHand(formData: FormData) {
  const { db } = await requireAdmin();
  const email = String(formData.get('email') ?? '').trim();
  const r = await addAgency(db, String(formData.get('website') ?? ''), EMAIL_OK.test(email) ? email : null);
  await logJob(db, 'outreach', r.ok ? `Added ${r.domain} by hand: ${r.result.replace('_', ' ')}` : `Add agency failed: ${r.error}`, r.ok ? 'info' : 'warn');
  revalidatePath(PATH);
}

export async function redraftAll() {
  const { db } = await requireAdmin();
  const n = await redraftReady(db);
  await logJob(db, 'outreach', `Rewrote ${n} first email${n === 1 ? '' : 's'} with the latest numbers`);
  revalidatePath(PATH);
}

export async function saveSettings(formData: FormData) {
  const { db } = await requireAdmin();
  const lines = (k: string) => String(formData.get(k) ?? '').split(/\r?\n|,/).map((l) => l.trim()).filter(Boolean);
  const int = (k: string, min: number, max: number, dflt: number) => Math.min(max, Math.max(min, Number(formData.get(k)) || dflt));
  const before = await getSettings(db);
  const queries = lines('queries').map((q) => q.toLowerCase()).slice(0, 40);
  const countries = lines('countries').map((c) => c.toLowerCase().replace(/^uk$/, 'gb')).filter((c) => /^[a-z]{2}$/.test(c)).slice(0, 10);
  const searchesChanged = queries.join('|') !== before.queries.join('|') || countries.join('|') !== before.countries.join('|');
  await db.from('outreach_settings').update({
    sender_name: String(formData.get('sender_name') ?? '').trim() || before.sender_name,
    signoff: String(formData.get('signoff') ?? '').replace(/\r\n/g, '\n').trim() || before.signoff,
    postal_address: String(formData.get('postal_address') ?? '').trim() || null,
    daily_limit: int('daily_limit', 1, 50, 20),
    followup_days: int('followup_days', 2, 14, 4),
    finder_enabled: formData.get('finder_enabled') === 'on',
    finder_pages_per_night: int('finder_pages_per_night', 2, 20, 8),
    queries,
    countries: countries.length ? countries : before.countries,
    // New search phrases start from the top; unchanged ones keep their place.
    ...(searchesChanged ? { query_cursor: 0 } : {}),
    updated_at: new Date().toISOString(),
  }).eq('id', 1);
  await redraftReady(db); // sign-off and footer live in the drafts
  revalidatePath(PATH);
}

export async function sendTest() {
  const { db } = await requireAdmin();
  const s = await getSettings(db);
  const me = (await mailboxInfo(db))?.email;
  if (!me) return revalidatePath(PATH);
  const { data: sample } = await db.from('prospects').select('subject, body').eq('status', 'new').limit(1).maybeSingle();
  const r = await sendFromMailbox(db, {
    to: me,
    fromName: s.sender_name,
    subject: `Test: ${sample?.subject ?? 'Daure outreach is connected'}`,
    text: sample?.body ?? `Your email is connected. Outreach emails will come from this address.\n\n${s.signoff}`,
  });
  await db.from('outreach_messages').insert({ kind: 'test', to_email: me, subject: 'Test', message_id: r.ok ? r.messageId : null, error: r.ok ? null : r.error });
  await logJob(db, 'outreach', r.ok ? `Test email sent to ${me}` : `Test email failed: ${r.error}`, r.ok ? 'info' : 'error');
  revalidatePath(PATH);
}

export interface ConnectState { ok?: boolean; error?: string }

/** Save the sending email + password, but only after logging in to send and read mail with them. */
export async function connectMailbox(_prev: ConnectState, formData: FormData): Promise<ConnectState> {
  const { db } = await requireAdmin();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const provider = String(formData.get('provider') ?? 'gmail');
  // Google shows app passwords as 4 groups of 4 letters; spaces aren't part of the password.
  const raw = String(formData.get('password') ?? '');
  const password = provider === 'gmail' ? raw.replace(/\s+/g, '') : raw.trim();
  if (!EMAIL_OK.test(email)) return { error: 'Enter a valid email address.' };
  if (!password) return { error: 'Enter the password.' };
  const preset = PROVIDERS[provider];
  const custom = {
    smtpHost: String(formData.get('smtp_host') ?? '').trim(),
    smtpPort: Number(formData.get('smtp_port')) || 465,
    imapHost: String(formData.get('imap_host') ?? '').trim(),
    imapPort: Number(formData.get('imap_port')) || 993,
  };
  const servers = preset ?? custom;
  if (!servers.smtpHost || !servers.imapHost) return { error: 'For "Other provider", fill in the sending (SMTP) and reading (IMAP) server names.' };
  if (provider === 'gmail' && password.length !== 16) return { error: 'A Gmail app password is exactly 16 letters. Your normal Gmail password will not work here. Create one at myaccount.google.com/apppasswords.' };

  const box = { email, password, provider: preset ? provider : 'other', ...servers };
  const check = await verifyMailbox(box);
  if (!check.ok) {
    await logJob(db, 'outreach', `Connecting ${email} failed: ${check.error}`, 'warn');
    return { error: check.error };
  }
  const { error } = await db.from('outreach_mailbox').upsert({
    id: 1, email, provider: box.provider, password_enc: encryptSecret(password),
    smtp_host: box.smtpHost, smtp_port: box.smtpPort, imap_host: box.imapHost, imap_port: box.imapPort,
    verified_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  });
  if (error) return { error: `Could not save: ${error.message}` };
  // Replies are matched from the moment this mailbox is connected.
  await db.from('outreach_settings').update({ last_inbox_check: null }).eq('id', 1);
  await logJob(db, 'outreach', `Sending email connected: ${email}`);
  revalidatePath(PATH);
  return { ok: true };
}

export async function disconnectMailbox() {
  const { db } = await requireAdmin();
  await db.from('outreach_mailbox').delete().eq('id', 1);
  await logJob(db, 'outreach', 'Sending email disconnected (password deleted)');
  revalidatePath(PATH);
}
/** Reply in the same Gmail thread with 10 real stores from their niche. */
export async function sendSample(formData: FormData) {
  const { db } = await requireAdmin();
  const s = await getSettings(db);
  const { data: p } = await db.from('prospects').select('*').eq('id', String(formData.get('id'))).maybeSingle();
  const niche = String(formData.get('niche') ?? '').trim().toLowerCase() || p?.pitch_niche || 'skincare';
  if (!p?.email) return revalidatePath(PATH);
  const { leads, matched } = await pickSampleLeads(db, niche);
  if (!leads.length) {
    await logJob(db, 'outreach', `No leads to send ${p.email} yet. Run a scan first.`, 'warn');
    return revalidatePath(PATH);
  }
  const what = matched ? `${leads.length} ${niche} brands` : `${leads.length} brands from our latest scan (no ${niche} brands in it yet)`;
  const hi = p.contact_name ? `Hi ${p.contact_name},` : 'Hi,';
  const signoffHtml = esc(s.signoff).replace(/\n/g, '<br>');
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#1b1a18;font-size:14px;line-height:1.5"><p>${esc(hi)}</p><p>Here are ${esc(what)} running Meta ads right now. For each one: the store, how many ads they're running, their contact email, and a first line you could send them.</p>${leadsTableHtml(leads)}<p>I send a fresh list like this every Monday, matched to the niches you pick, every brand with a contact email. Plans start at $49 a month. Want me to set you up?</p><p>${signoffHtml}</p></div>`;
  const text = `${hi}\n\nHere are ${what} running Meta ads right now:\n\n${leads.map((l: any, i: number) => `${i + 1}. ${l.company} (${String(l.website ?? '').replace(/^https?:\/\//, '')}): ${l.raw?.adsCount ?? 0} ${l.raw?.adsCount === 1 ? 'ad' : 'ads'}, ${l.email ?? (l.raw?.instagram ? `Instagram ${l.raw.instagram}` : 'contact form on their site')}`).join('\n')}\n\nI send a fresh list like this every Monday, matched to the niches you pick, every brand with a contact email. Plans start at $49 a month. Want me to set you up?\n\n${s.signoff}`;
  const subject = `Re: ${p.thread_subject ?? 'Shopify brands running Meta ads'}`.replace(/^(Re:\s*)+/i, 'Re: ');
  const r = await sendFromMailbox(db, { to: p.email, fromName: s.sender_name, subject, text, html, inReplyTo: p.last_message_id });
  await db.from('outreach_messages').insert({ prospect_id: p.id, kind: 'sample', to_email: p.email, subject, body: text, message_id: r.ok ? r.messageId : null, error: r.ok ? null : r.error });
  if (r.ok) await db.from('prospects').update({ status: 'interested', pitch_niche: niche, last_message_id: r.messageId, updated_at: new Date().toISOString() }).eq('id', p.id);
  await logJob(db, 'outreach', r.ok ? `Sent ${leads.length} sample leads (${niche}) to ${p.email}` : `Sample to ${p.email} failed: ${r.error}`, r.ok ? 'info' : 'error');
  revalidatePath(PATH);
}

/** One click: add the agency as a client on the plan they picked and email their portal login. */
export async function makeClient(formData: FormData) {
  const { db } = await requireAdmin();
  const { data: p } = await db.from('prospects').select('*').eq('id', String(formData.get('id'))).maybeSingle();
  if (!p?.email) return revalidatePath(PATH);
  const niche = String(formData.get('niche') ?? '').trim().toLowerCase() || p.pitch_niche;
  const res = await createClientAndInvite(db, {
    email: p.email,
    name: p.contact_name,
    company: p.company ?? p.domain,
    plan: String(formData.get('plan') ?? 'starter'),
    niche,
    notes: `From outreach (${p.domain}).`,
  });
  if (!res.ok) {
    await logJob(db, 'outreach', `Make client failed for ${p.email}: ${res.error}`, 'error');
    return revalidatePath(PATH);
  }
  await db.from('prospects').update({ status: 'client', updated_at: new Date().toISOString() }).eq('id', p.id);
  await logJob(db, 'outreach', `${p.company ?? p.domain} is now a client${res.invited ? ' and got their login email' : ''}`);
  revalidatePath(PATH);
  revalidatePath('/admin/clients');
}