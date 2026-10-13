import nodemailer, { type Transporter } from 'nodemailer';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logJob } from './log';

// Outreach goes out from the admin's own Gmail (SMTP + an app password), not through Resend:
// Resend doesn't allow cold email, and the daure.in domain must stay clean for client logins and digests.

export const gmailUser = () => (process.env.GMAIL_USER ?? '').trim().toLowerCase();
const appPassword = () => (process.env.GMAIL_APP_PASSWORD ?? '').replace(/\s+/g, ''); // Google shows it as 4 groups
export const gmailConfigured = () => !!(gmailUser() && appPassword());

let transport: Transporter | null = null;
const transporter = () =>
  (transport ??= nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: gmailUser(), pass: appPassword() } }));

function friendlyError(err: unknown): string {
  const e = err as { code?: string; responseCode?: number; message?: string };
  if (e?.code === 'EAUTH' || e?.responseCode === 535) return 'Gmail rejected the login. Make a new app password and update GMAIL_APP_PASSWORD (GUIDE.md, section 14).';
  if (e?.responseCode === 550 || e?.responseCode === 421 || /daily user sending limit/i.test(e?.message ?? '')) return `Gmail refused to send right now: ${e?.message ?? 'limit reached'}. Try again tomorrow.`;
  return e?.message ?? String(err);
}

export interface OutgoingMail {
  to: string;
  fromName: string;
  subject: string;
  text: string;
  html?: string;
  inReplyTo?: string | null; // Message-ID of our earlier email, so Gmail keeps one thread
}

export async function sendGmail(m: OutgoingMail): Promise<{ ok: true; messageId: string } | { ok: false; error: string }> {
  if (!gmailConfigured()) return { ok: false, error: 'Gmail is not connected yet (GMAIL_USER and GMAIL_APP_PASSWORD).' };
  try {
    const info = await transporter().sendMail({
      from: { name: m.fromName, address: gmailUser() },
      to: m.to,
      subject: m.subject,
      text: m.text,
      html: m.html,
      ...(m.inReplyTo ? { inReplyTo: m.inReplyTo, references: [m.inReplyTo] } : {}),
    });
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    transport = null; // rebuild the connection next time (e.g. after a password change)
    return { ok: false, error: friendlyError(err) };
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
  if (!gmailConfigured()) return { ok: false, replies: 0, bounces: 0, error: 'Gmail is not connected yet.' };
  const { data: waiting } = await db.from('prospects').select('id, domain, email, other_emails, status, sent_at, last_message_id').in('status', ['sent', 'followed_up']);
  const { data: settings } = await db.from('outreach_settings').select('last_inbox_check').eq('id', 1).maybeSingle();
  if (!waiting?.length) {
    await db.from('outreach_settings').update({ last_inbox_check: new Date().toISOString() }).eq('id', 1);
    return { ok: true, replies: 0, bounces: 0 };
  }

  const byEmail = new Map<string, any>();
  const byDomain = new Map<string, any>();
  for (const p of waiting) {
    for (const e of [p.email, ...(p.other_emails ?? [])]) if (e) byEmail.set(String(e).toLowerCase(), p);
    byDomain.set(p.domain, p);
  }
  const { data: msgs } = await db.from('outreach_messages').select('prospect_id, message_id').in('prospect_id', waiting.map((p) => p.id)).not('message_id', 'is', null);
  const byMessageId = new Map<string, any>();
  for (const m of msgs ?? []) {
    const p = waiting.find((w) => w.id === m.prospect_id);
    if (p && m.message_id) byMessageId.set(m.message_id, p);
  }

  // Look back to 1 day before the last check (IMAP dates are whole days), at most 21 days.
  const oldestSent = waiting.reduce((min, p) => (p.sent_at && p.sent_at < min ? p.sent_at : min), new Date().toISOString());
  const last = settings?.last_inbox_check ? Date.parse(settings.last_inbox_check) - 86_400_000 : Date.parse(oldestSent);
  const since = new Date(Math.max(last, Date.now() - 21 * 86_400_000, Date.parse(oldestSent) - 86_400_000));

  const client = new ImapFlow({ host: 'imap.gmail.com', port: 993, secure: true, auth: { user: gmailUser(), pass: appPassword() }, logger: false });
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
        const me = gmailUser();
        for (const msg of list) {
          const from = msg.envelope?.from?.[0]?.address?.toLowerCase() ?? '';
          if (!from || from === me) continue;
          const when = new Date(msg.internalDate ?? msg.envelope?.date ?? Date.now()).toISOString();

          if (BOUNCE_FROM.test(from)) {
            const full = await client.fetchOne(String(msg.uid), { source: true }, { uid: true });
            const src = full && full.source ? full.source.toString('utf8').toLowerCase() : '';
            for (const p of waiting) {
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
          if (!p || !['sent', 'followed_up'].includes(p.status) || !p.sent_at || when < p.sent_at) continue;

          const full = await client.fetchOne(String(msg.uid), { source: true }, { uid: true });
          if (!full || !full.source) continue;
          const parsed = await simpleParser(full.source);
          const autoHeader = String(parsed.headers.get('auto-submitted') ?? '').toLowerCase();
          if ((autoHeader && autoHeader !== 'no') || AUTO_REPLY.test(parsed.subject ?? '')) continue;
          const text = freshText(parsed.text ?? '');
          const status = classifyReply(text);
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
    const msg = (err as any)?.authenticationFailed ? 'Gmail rejected the login. Check GMAIL_APP_PASSWORD.' : (err as Error).message;
    await logJob(db, 'outreach', `Inbox check failed: ${msg}`, 'error');
    return { ok: false, replies, bounces, error: msg };
  }

  await db.from('outreach_settings').update({ last_inbox_check: new Date().toISOString() }).eq('id', 1);
  if (replies || bounces) await logJob(db, 'outreach', `Inbox check: ${replies} new repl${replies === 1 ? 'y' : 'ies'}, ${bounces} bounce${bounces === 1 ? '' : 's'}`);
  return { ok: true, replies, bounces };
}
