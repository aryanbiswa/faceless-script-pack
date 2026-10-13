import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient, isConfigured } from '@/lib/supabase';
import { esc, leadsTableHtml, sendEmail } from '@/lib/email';
import { logJob } from '@/lib/log';
import { BRAND } from '@/lib/brand';
import { pickSampleLeads } from '@/lib/samples';
import { getSettings } from '@/lib/outreach';
import { isOwnAddress } from '@/lib/sample-followups';
import { ipHash, isBot, sameOrigin } from '@/lib/abuse';

// Public "10 free sample leads" endpoint: pulls from the shared lead pool (client_id = null).
export async function POST(request: NextRequest) {
  if (!isConfigured()) return NextResponse.json({ error: 'Samples are not available yet.' }, { status: 503 });
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  // Bots fill the hidden field: answer as if it worked, but do nothing.
  if (isBot(body)) return NextResponse.json({ leads: [], message: 'Thanks. Check your inbox.' });
  const email = String(body.email ?? '').trim().toLowerCase();
  const niche = String(body.niche ?? '').trim().toLowerCase().slice(0, 60);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !niche) return NextResponse.json({ error: 'Enter a valid email and a niche.' }, { status: 400 });

  const db = createAdminClient();
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  const { count: recent } = await db.from('sample_requests').select('id', { count: 'exact', head: true }).eq('email', email).gte('created_at', dayAgo);
  if ((recent ?? 0) >= 2) return NextResponse.json({ error: 'You have already requested samples today. They are on their way to your inbox.' }, { status: 429 });
  // Per visitor (3 a day) and overall (40 an hour), so nobody can pull our lead list through the free sample.
  const ip = ipHash(request);
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const [{ count: fromIp }, { count: lastHour }] = await Promise.all([
    db.from('sample_requests').select('id', { count: 'exact', head: true }).eq('ip_hash', ip).gte('created_at', dayAgo),
    db.from('sample_requests').select('id', { count: 'exact', head: true }).gte('created_at', hourAgo),
  ]);
  if ((fromIp ?? 0) >= 3) return NextResponse.json({ error: 'You have reached the limit of free samples for today. Reply to your sample email and we will help.' }, { status: 429 });
  if ((lastHour ?? 0) >= 40) {
    await logJob(db, 'sample', 'Sample form paused: more than 40 requests in an hour', 'warn');
    return NextResponse.json({ error: 'We are getting a lot of requests right now. Please try again in an hour.' }, { status: 429 });
  }

  const { leads, matched } = await pickSampleLeads(db, niche);
  // One follow-up sequence per person: the newest request takes over from older ones.
  await db.from('sample_requests').update({ status: 'merged', next_followup_at: null }).ilike('email', email).eq('status', 'following_up');
  const settings = await getSettings(db);
  const { data: row } = await db.from('sample_requests').insert({
    email, niche, lead_count: leads?.length ?? 0, ip_hash: ip,
    status: isOwnAddress(email) ? 'stopped' : 'following_up',
    sent_lead_keys: leads.map((l: any) => l.dedup_key),
    next_followup_at: new Date(Date.now() + settings.sample_followup_days * 86_400_000).toISOString(),
  }).select('id').single();
  await logJob(db, 'sample', `Sample requested by ${email} for "${niche}", ${leads.length} leads shown`);

  if (process.env.ADMIN_EMAIL) {
    await sendEmail(process.env.ADMIN_EMAIL, `New sample request: ${email}`, `<p>${esc(email)} asked for <b>${esc(niche)}</b> leads (${leads?.length ?? 0} shown on the site). Follow up within 24 hours.</p>`);
  }
  if (!leads?.length) {
    return NextResponse.json({ leads: [], message: `Thanks. We'll email 10 ${niche} brands to ${email} within 24 hours.` });
  }
  const sent = await sendEmail(
    email,
    `Your ${leads.length} sample leads from ${BRAND}`,
    `<div style="font-family:Arial,Helvetica,sans-serif;color:#1b1a18;font-size:15px;line-height:1.5"><p>Here are ${leads.length} brands running Meta ads from our latest scan${matched ? ` for <b>${esc(niche)}</b>` : ''}, with contact details and a first line you can send.</p>${leadsTableHtml(leads)}<p>Want a fresh list like this every Monday? Reply to this email.</p></div>`,
  );
  if (row) await db.from('sample_requests').update(sent.ok ? { emailed_at: new Date().toISOString(), email_error: null } : { email_error: sent.error ?? 'send failed' }).eq('id', row.id);
  if (!sent.ok) await logJob(db, 'sample', `Sample email to ${email} failed: ${sent.error}`, 'error');
  const preview = leads.map((l: any) => ({ company: l.company, website: l.website, raw: { adsCount: l.raw?.adsCount, missingApps: l.raw?.missingApps } }));
  const which = matched ? `${leads.length} ${niche} brands` : `the ${leads.length} newest brands from other niches (we don't have ${niche} brands in the latest scan yet)`;
  const delivery = sent.ok ? `The full rows, with emails and first lines, were sent to ${email}.` : `We'll email the full rows, with contact details, to ${email} within 24 hours.`;
  return NextResponse.json({ leads: preview, message: `Here are ${which}. ${delivery}` });
}
