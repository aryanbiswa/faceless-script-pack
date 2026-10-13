import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient, isConfigured } from '@/lib/supabase';
import { esc, sendEmail } from '@/lib/email';
import { logJob } from '@/lib/log';
import { ipHash, isBot, sameOrigin } from '@/lib/abuse';
import { domainOf, removeBusiness } from '@/lib/suppressions';

// Public "remove my business" form: deletes the business from all lead lists and adds it to the do-not-collect list.
export async function POST(request: NextRequest) {
  if (!isConfigured()) return NextResponse.json({ error: 'Not available yet. Email us instead.' }, { status: 503 });
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  if (isBot(body)) return NextResponse.json({ ok: true });
  const domain = domainOf(String(body.site ?? ''));
  const email = String(body.email ?? '').trim().toLowerCase().slice(0, 200);
  if (!domain) return NextResponse.json({ error: 'Enter your website address, for example yourbrand.com.' }, { status: 400 });
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: 'That email address does not look right.' }, { status: 400 });

  const db = createAdminClient();
  const ip = ipHash(request);
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await db.from('suppressions').select('domain', { count: 'exact', head: true }).eq('ip_hash', ip).gte('created_at', dayAgo);
  if ((count ?? 0) >= 10) return NextResponse.json({ error: 'Too many requests today. Email us and we will handle it.' }, { status: 429 });

  await db.from('suppressions').upsert({ domain, email: email || null, reason: String(body.note ?? '').slice(0, 500) || 'Removal form', ip_hash: ip }, { onConflict: 'domain' });
  const removed = await removeBusiness(db, domain);
  await logJob(db, 'privacy', `Removal request for ${domain}: ${removed} lead record(s) deleted, added to do-not-collect list`);
  if (process.env.ADMIN_EMAIL) {
    await sendEmail(process.env.ADMIN_EMAIL, `Removal request: ${domain}`, `<p>${esc(domain)} asked to be removed${email ? ` (${esc(email)})` : ''}. ${removed} record(s) were deleted automatically and future scans will skip it. Nothing else to do.</p>`);
  }
  // Confirm only to an inbox at that business, so the form can't be used to send our email to strangers.
  if (email && (email.endsWith(`@${domain}`) || email.endsWith(`.${domain}`))) {
    await sendEmail(email, `${domain} has been removed`, `<div style="font-family:Arial,Helvetica,sans-serif;color:#1b1a18;font-size:15px;line-height:1.5"><p>We have removed <b>${esc(domain)}</b> from our data and added it to our do-not-collect list, so it will not appear in future lists.</p><p>If you have questions, reply to this email.</p></div>`);
  }
  return NextResponse.json({ ok: true, domain });
}
