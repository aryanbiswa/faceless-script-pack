import nodemailer, { type Transporter } from 'nodemailer';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logJob } from './log';
import { decryptSecret } from './crypto';

// Outreach goes out from the admin's own mailbox (usually Gmail with an app password), not through Resend:
// Resend doesn't allow cold email, and the daure.in domain must stay clean for client logins and digests.
// The mailbox is saved in Admin > Outreach (password encrypted with APP_ENCRYPTION_KEY); GMAIL_USER and
// GMAIL_APP_PASSWORD env vars still work as a fallback.

export interface Mailbox {
  email: string;
  password: string;
  provider: string;
  smtpHost: string;
  smtpPort: number;
  imapHost: string;
  imapPort: number;
}

export const PROVIDERS: Record<string, { label: string; smtpHost: string; smtpPort: number; imapHost: string; imapPort: number }> = {
  gmail: { label: 'Gmail or Google Workspace', smtpHost: 'smtp.gmail.com', smtpPort: 465, imapHost: 'imap.gmail.com', imapPort: 993 },
  zoho: { label: 'Zoho Mail', smtpHost: 'smtp.zoho.com', smtpPort: 465, imapHost: 'imap.zoho.com', imapPort: 993 },
  zoho_in: { label: 'Zoho Mail (India account)', smtpHost: 'smtp.zoho.in', smtpPort: 465, imapHost: 'imap.zoho.in', imapPort: 993 },
};

/** The connected outreach mailbox, or null. Only ever used on the server. */
export async function loadMailbox(db: SupabaseClient): Promise<Mailbox | null> {
  const { data } = await db.from('outreach_mailbox').select('*').eq('id', 1).maybeSingle();
  if (data?.email && data.password_enc) {
    try {
      return { email: data.email, password: decryptSecret(data.password_enc), provider: data.provider, smtpHost: data.smtp_host, smtpPort: data.smtp_port, imapHost: data.imap_host, imapPort: data.imap_port };
    } catch {
      return null; // encryption key changed: the password has to be entered again
    }
  }
  const user = (process.env.GMAIL_USER ?? '').trim().toLowerCase();
  const pass = (process.env.GMAIL_APP_PASSWORD ?? '').replace(/\s+/g, '');
  return user && pass ? { email: user, password: pass, provider: 'gmail', ...PROVIDERS.gmail } : null;
}

/** Public facts about the mailbox for the admin page (never the password). */
export async function mailboxInfo(db: SupabaseClient) {
  const { data } = await db.from('outreach_mailbox').select('email, provider, verified_at').eq('id', 1).maybeSingle();
  if (data?.email) return { email: data.email as string, provider: data.provider as string, verifiedAt: data.verified_at as string | null, fromEnv: false };
  const box = await loadMailbox(db);
  return box ? { email: box.email, provider: 'gmail', verifiedAt: null, fromEnv: true } : null;
}

const transports = new Map<string, Transporter>();
function transporter(b: Mailbox) {
  const k = `${b.email}|${b.smtpHost}|${b.smtpPort}|${b.password}`;
  let t = transports.get(k);
  if (!t) {
    transports.clear(); // only one mailbox at a time; drop connections made with an old password
    t = nodemailer.createTransport({ host: b.smtpHost, port: b.smtpPort, secure: b.smtpPort === 465, requireTLS: b.smtpPort !== 465, auth: { user: b.email, pass: b.password } });
    transports.set(k, t);
  }
  return t;
}

function friendlyError(err: unknown, b?: Pick<Mailbox, 'provider'>): string {
  const e = err as { code?: string; responseCode?: number; message?: string; authenticationFailed?: boolean };
  if (e?.code === 'EAUTH' || e?.responseCode === 535 || e?.authenticationFailed) {
    return b?.provider === 'gmail'
      ? 'Gmail said the password is wrong. Use a Gmail app password (16 letters from myaccount.google.com/apppasswords), not your normal Gmail password.'
      : 'The email provider said the email or password is wrong. Some providers need an "app password" instead of your normal password.';
  }
  if (e?.code === 'ENOTFOUND' || e?.code === 'ECONNREFUSED' || e?.code === 'ETIMEDOUT' || e?.code === 'ESOCKET') return `Could not reach the mail server (${e.code}). Check the server names and ports.`;
  if (e?.responseCode === 550 || e?.responseCode === 421 || /daily user sending limit/i.test(e?.message ?? '')) return `Your email provider refused to send right now: ${e?.message ?? 'limit reached'}. Try again tomorrow.`;
  return e?.message ?? String(err);
}

/** Log in to both sending (SMTP) and reading (IMAP) to prove the details work before saving them. */
export async function verifyMailbox(b: Mailbox): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await nodemailer.createTransport({ host: b.smtpHost, port: b.smtpPort, secure: b.smtpPort === 465, requireTLS: b.smtpPort !== 465, auth: { user: b.email, pass: b.password }, connectionTimeout: 15000 }).verify();
  } catch (err) {
    return { ok: false, error: `Sending test failed: ${friendlyError(err, b)}` };
  }
  const client = new ImapFlow({ host: b.imapHost, port: b.imapPort, secure: true, auth: { user: b.email, pass: b.password }, logger: false });
  try {
    await client.connect();
    await client.logout();
  } catch (err) {
    try { client.close(); } catch {}
    return { ok: false, error: `Reading test failed: ${friendlyError(err, b)}${b.provider === 'gmail' ? ' If the password is right, check that IMAP is on in Gmail settings (Forwarding and POP/IMAP).' : ''}` };
  }
  return { ok: true };
}

export interface OutgoingMail {
  to: string;
  fromName: string;
  subject: string;
  text: string;
  html?: string;
  inReplyTo?: string | null; // Message-ID of our earlier email, so Gmail keeps one thread
}

export type SendOutcome = { ok: true; messageId: string; from: string } | { ok: false; error: string };

export async function sendFromMailbox(db: SupabaseClient, m: OutgoingMail): Promise<SendOutcome> {
  const b = await loadMailbox(db);
  if (!b) return { ok: false, error: 'No email connected yet. Add your email and app password in Outreach, under "Your sending email".' };
  try {
    const info = await transporter(b).sendMail({
      from: { name: m.fromName, address: b.email },
      to: m.to,
      subject: m.subject,
      text: m.text,
      html: m.html,
      ...(m.inReplyTo ? { inReplyTo: m.inReplyTo, references: [m.inReplyTo] } : {}),
    });
    return { ok: true, messageId: info.messageId, from: b.email };
  } catch (err) {
    transports.clear(); // rebuild the connection next time
    return { ok: false, error: friendlyError(err, b) };
  }
}

// ---------- Reading replies ----------

const WEBMAIL = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com']);
const BOUNCE_FROM = /mailer-daemon|postmaster/i;
const AUTO_REPLY = /auto(matic)?[- ]?reply|out of (the )?office|away from (the|my) office|on (vacation|holiday|leave)|thanks for (your|reaching)|we('ve| have) received your/i;
const REMOVE_ME = /\b(unsubscribe|remove me|take me off|stop (emailing|contacting|sending)|do not (email|contact)|don'?t (email|contact)|opt[- ]?out)\b/i;
// Whole-message "no" only: "No problem, send it" must stay a normal reply.
const NOT_INTERESTED = /^(no|nope|no thanks?|no thank you|not interested|not for us|not a fit|pass|we'?re good)[\s.!,]*(thanks?|thank you|cheers)?[\s.!,]*$/i;

/** The part of a reply the person actually wrote (drops the quoted thread below it). */
export function freshText(text: string): string {
  const cut = text.search(/^(On .{5,200}wrote:|-{2,}\s*Original Message|From: .+)$/im);
  const own = (cut >= 0 ? text.slice(0, cut) : text).split(/\r?\n/).filter((l) => !l.startsWith('>')).join('\n');
  return own.replace(/\s+/g, ' ').trim();
}

export function classifyReply(text: string): 'do_not_contact' | 'not_interested' | 'replied' {
  if (REMOVE_ME.test(text)) return 'do_not_contact';
  if (NOT_INTERESTED.test(text)) return 'not_interested';
  if (/\bnot interested\b/i.test(text)) return 'not_interested';
  return 'replied';
}

const domainOf = (email: string) => email.split('@')[1]?.toLowerCase() ?? '';

/**
 * Look through recent Gmail for answers to our outreach: replies move the agency to "replied" (or "not interested" /
 * "do not contact"), bounces to "bounced". Out-of-office replies are ignored, so the follow-up still goes out.
 */
export async function checkInbox(db: SupabaseClient): Promise<{ ok: boolean; replies: number; bounces: number; error?: string }> {
  const box = await loadMailbox(db);
  if (!box) return { ok: false, replies: 0, bounces: 0, error: 'No email connected yet.' };
  const { data: waiting } = await db.from('prospects').select('id, domain, email, other_emails, status, sent_at, last_message_id').in('status', ['sent', 'followed_up']);
  const { data: settings } = await db.from('outreach_settings').select('last_inbox_check').eq('id', 1).maybeSingle();
  // People who asked for free samples (their follow-ups come from support@daure.in, which forwards replies here).
  const { data: samples } = await db.from('sample_requests').select('id, email, status, created_at').in('status', ['following_up', 'done']);
  const sampleByEmail = new Map<string, any>();
  for (const r of samples ?? []) sampleByEmail.set(String(r.email).toLowerCase(), r);
  if (!waiting?.length && !sampleByEmail.size) {
    await db.from('outreach_settings').update({ last_inbox_check: new Date().toISOString() }).eq('id', 1);
    return { ok: true, replies: 0, bounces: 0 };
  }

  const byEmail = new Map<string, any>();
  const byDomain = new Map<string, any>();
  for (const p of waiting ?? []) {
    for (const e of [p.email, ...(p.other_emails ?? [])]) if (e) byEmail.set(String(e).toLowerCase(), p);
    byDomain.set(p.domain, p);
  }
  const { data: msgs } = await db.from('outreach_messages').select('prospect_id, message_id').in('prospect_id', (waiting ?? []).map((p) => p.id)).not('message_id', 'is', null);
  const byMessageId = new Map<string, any>();
  for (const m of msgs ?? []) {
    const p = (waiting ?? []).find((w) => w.id === m.prospect_id);
    if (p && m.message_id) byMessageId.set(m.message_id, p);
  }

  // Look back to 1 day before the last check (IMAP dates are whole days), at most 21 days.
  const oldestSent = [...(waiting ?? []).map((p) => p.sent_at), ...(samples ?? []).map((r) => r.created_at)].reduce((min: string, t: string | null) => (t && t < min ? t : min), new Date().toISOString());
  const last = settings?.last_inbox_check ? Date.parse(settings.last_inbox_check) - 86_400_000 : Date.parse(oldestSent);
  const since = new Date(Math.max(last, Date.now() - 21 * 86_400_000, Date.parse(oldestSent) - 86_400_000));

  const client = new ImapFlow({ host: box.imapHost, port: box.imapPort, secure: true, auth: { user: box.email, pass: box.password }, logger: false });
  let replies = 0;
  let bounces = 0;
  try {
    await client.connect();
    // "All Mail" also catches replies that were archived or labelled before we looked.
    const boxes = await client.list();
    const mailbox = boxes.find((b: any) => b.specialUse === '\\All')?.path ?? 'INBOX';
    const lock = await client.getMailboxLock(mailbox);
    try {
      const uids = ((await client.search({ since }, { uid: true })) || []).slice(-1500);
      if (uids.length) {
        const list = await client.fetchAll(uids, { uid: true, envelope: true, internalDate: true }, { uid: true });
        const me = box.email.toLowerCase();
        for (const msg of list) {
          const from = msg.envelope?.from?.[0]?.address?.toLowerCase() ?? '';
          if (!from || from === me) continue;
          const when = new Date(msg.internalDate ?? msg.envelope?.date ?? Date.now()).toISOString();

          if (BOUNCE_FROM.test(from)) {
            const full = await client.fetchOne(String(msg.uid), { source: true }, { uid: true });
            const src = full && full.source ? full.source.toString('utf8').toLowerCase() : '';
            for (const p of waiting ?? []) {
              if (p.status === 'bounced' || !p.email || !p.sent_at || when < p.sent_at) continue;
              if (src.includes(String(p.email).toLowerCase())) {
                await db.from('prospects').update({ status: 'bounced', skip_reason: 'Email bounced', updated_at: new Date().toISOString() }).eq('id', p.id);
                p.status = 'bounced';
                bounces++;
              }
            }
            continue;
          }

          const fromDomain = domainOf(from);
          const p =
            (msg.envelope?.inReplyTo && byMessageId.get(msg.envelope.inReplyTo)) ||
            byEmail.get(from) ||
            (!WEBMAIL.has(fromDomain) ? byDomain.get(fromDomain) ?? byDomain.get(fromDomain.split('.').slice(-2).join('.')) : undefined);
          const prospectHit = p && ['sent', 'followed_up'].includes(p.status) && p.sent_at && when >= p.sent_at;
          const sr = sampleByEmail.get(from);
          const sampleHit = sr && ['following_up', 'done'].includes(sr.status) && when >= sr.created_at;
          if (!prospectHit && !sampleHit) continue;

          const full = await client.fetchOne(String(msg.uid), { source: true }, { uid: true });
          if (!full || !full.source) continue;
          const parsed = await simpleParser(full.source);
          const autoHeader = String(parsed.headers.get('auto-submitted') ?? '').toLowerCase();
          if ((autoHeader && autoHeader !== 'no') || AUTO_REPLY.test(parsed.subject ?? '')) continue;
          const text = freshText(parsed.text ?? '');
          const status = classifyReply(text);
          if (sampleHit) {
            const sampleStatus = status === 'do_not_contact' ? 'unsubscribed' : status === 'not_interested' ? 'stopped' : 'replied';
            await db.from('sample_requests').update({ status: sampleStatus, replied_at: when, reply_snippet: text.slice(0, 500) || '(empty reply)', next_followup_at: null }).eq('id', sr.id);
            sr.status = sampleStatus;
            replies++;
          }
          if (!prospectHit) continue;
          await db.from('prospects').update({
            status,
            replied_at: when,
            reply_snippet: text.slice(0, 500) || '(empty reply)',
            ...(status === 'do_not_contact' ? { skip_reason: 'Asked not to be contacted' } : {}),
            updated_at: new Date().toISOString(),
          }).eq('id', p.id);
          p.status = status;
          replies++;
        }
      }
    } finally {
      lock.release();
    }
    await client.logout();
  } catch (err) {
    try { client.close(); } catch {}
    const msg = friendlyError(err, box);
    await logJob(db, 'outreach', `Inbox check failed: ${msg}`, 'error');
    return { ok: false, replies, bounces, error: msg };
  }

  await db.from('outreach_settings').update({ last_inbox_check: new Date().toISOString() }).eq('id', 1);
  if (replies || bounces) await logJob(db, 'outreach', `Inbox check: ${replies} new repl${replies === 1 ? 'y' : 'ies'}, ${bounces} bounce${bounces === 1 ? '' : 's'}`);
  return { ok: true, replies, bounces };
}
