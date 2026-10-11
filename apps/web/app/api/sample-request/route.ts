import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient, isConfigured } from '@/lib/supabase';
import { esc, leadsTableHtml, sendEmail } from '@/lib/email';
import { logJob } from '@/lib/log';

// Public "10 free sample leads" endpoint: pulls from the shared lead pool (client_id = null).
export async function POST(request: NextRequest) {
  if (!isConfigured()) return NextResponse.json({ error: 'Samples are not available yet.' }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const email = String(body.email ?? '').trim().toLowerCase();
  const niche = String(body.niche ?? '').trim().toLowerCase().slice(0, 60);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !niche) return NextResponse.json({ error: 'Enter a valid email and a niche.' }, { status: 400 });

  const db = createAdminClient();
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  const { count: recent } = await db.from('sample_requests').select('id', { count: 'exact', head: true }).eq('email', email).gte('created_at', dayAgo);
  if ((recent ?? 0) >= 2) return NextResponse.json({ error: 'You already got samples today. Check your inbox!' }, { status: 429 });

  const safe = niche.replace(/[%,()]/g, '');
  let { data: leads } = await db.from('leads').select('*').is('client_id', null)
    .or(`keyword.ilike.%${safe}%,company.ilike.%${safe}%,website.ilike.%${safe}%`)
    .order('created_at', { ascending: false }).limit(10);
  let matched = true;
  if (!leads?.length) {
    matched = false;
    ({ data: leads } = await db.from('leads').select('*').is('client_id', null).order('created_at', { ascending: false }).limit(10));
  }
  await db.from('sample_requests').insert({ email, niche, lead_count: leads?.length ?? 0 });
  await logJob(db, 'sample', `Sample requested by ${email} for "${niche}" → ${leads?.length ?? 0} leads`);

  if (process.env.ADMIN_EMAIL) {
    await sendEmail(process.env.ADMIN_EMAIL, `New sample request: ${email}`, `<p>${esc(email)} asked for <b>${esc(niche)}</b> leads. Follow up!</p>`);
  }
  if (!leads?.length) {
    return NextResponse.json({ leads: [], message: `We're scanning for "${niche}" brands now. We'll email you 10 leads within 24 hours.` });
  }
  const sent = await sendEmail(
    email,
    `Your 10 sample leads: brands running Meta ads`,
    `<p>Here are ${leads.length} brands from our latest scan${matched ? ` for <b>${esc(niche)}</b>` : ''}, with emails and a ready-to-send opener.</p>${leadsTableHtml(leads)}<p>Want a fresh list like this every Monday? Just reply to this email.</p>`,
  );
  const preview = leads.map((l: any) => ({ company: l.company, website: l.website, raw: { adsCount: l.raw?.adsCount, missingApps: l.raw?.missingApps } }));
  return NextResponse.json({
    leads: preview,
    message: sent.ok ? `Sent to ${email}.` : matched ? 'Here they are!' : `No "${niche}" brands in this week's scan yet. Here are the latest from other niches.`,
  });
}
