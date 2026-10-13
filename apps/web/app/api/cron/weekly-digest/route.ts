import { NextResponse, type NextRequest } from 'next/server';
import { isCronAuthorized } from '@/lib/cron';
import { createAdminClient } from '@/lib/supabase';
import { emailButton, esc, leadsTableHtml, sendEmail } from '@/lib/email';
import { logJob } from '@/lib/log';
import { siteUrl } from '@/lib/runs';
import { planOf } from '@/lib/plans';

export const maxDuration = 300;

// Lead digest (cron: every day 13:00 UTC, which is 8 to 9am US Eastern/Central).
// Mondays: every client gets their undelivered leads. Other days: only plans with daily delivery (Agency).
// Marks the emailed leads delivered.
export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const db = createAdminClient();
  const { data: clients } = await db.from('clients').select('*').in('status', ['trial', 'active']);
  const results: Record<string, string> = {};
  const monday = new Date().getUTCDay() === 1 || request.nextUrl.searchParams.get('all') === '1';

  for (const c of clients ?? []) {
    const daily = planOf(c.plan).daily;
    if (!monday && !daily) continue;
    const { data: leads } = await db.from('leads').select('*').eq('client_id', c.id).is('delivered_at', null).order('created_at', { ascending: false }).limit(2000);
    if (!leads?.length) {
      results[c.email] = 'no new leads';
      continue;
    }
    const portal = `${siteUrl()}/portal?new=1`;
    const niches = (c.niche_config?.keywords ?? []) as string[];
    const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#1b1a18;font-size:15px;line-height:1.5">
<p>Hi ${esc(c.name || 'there')},</p>
<p>We added <b>${leads.length} brand${leads.length === 1 ? '' : 's'}</b> running Meta ads${niches.length ? ` in ${esc(niches.join(', '))}` : ''} to your list ${daily && !monday ? 'since yesterday' : 'this week'}. ${leads.length > 10 ? 'The first 10 are below.' : 'Here they are.'}</p>
${leadsTableHtml(leads.slice(0, 10))}
<p style="margin-top:18px">${emailButton(portal, `See all ${leads.length} and download CSV`)}</p>
<p style="color:#858079;font-size:12px">Reply to this email to change your niches.</p></div>`;
    const sent = await sendEmail(c.email, `${leads.length} new brand${leads.length === 1 ? '' : 's'} running Meta ads in your list`, html);
    if (sent.ok) {
      await db.from('leads').update({ delivered_at: new Date().toISOString() }).in('id', leads.map((l: any) => l.id));
      results[c.email] = `sent ${leads.length}`;
      await logJob(db, 'digest', `Digest sent to ${c.email}: ${leads.length} leads`);
    } else {
      results[c.email] = `failed: ${sent.error}`;
      await logJob(db, 'digest', `Digest to ${c.email} failed: ${sent.error}`, 'error');
    }
  }
  return NextResponse.json({ ok: true, results });
}
