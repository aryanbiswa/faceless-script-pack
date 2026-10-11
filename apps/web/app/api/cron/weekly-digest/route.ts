import { NextResponse, type NextRequest } from 'next/server';
import { isCronAuthorized } from '@/lib/cron';
import { createAdminClient } from '@/lib/supabase';
import { esc, leadsTableHtml, sendEmail } from '@/lib/email';
import { logJob } from '@/lib/log';
import { siteUrl } from '@/lib/runs';

export const maxDuration = 300;

// Monday digest (cron: Mondays 13:00 UTC = 8–9am US Eastern/Central).
// Emails every active client their undelivered leads, then marks them delivered.
export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const db = createAdminClient();
  const { data: clients } = await db.from('clients').select('*').in('status', ['trial', 'active']);
  const results: Record<string, string> = {};

  for (const c of clients ?? []) {
    const { data: leads } = await db.from('leads').select('*').eq('client_id', c.id).is('delivered_at', null).order('created_at', { ascending: false }).limit(2000);
    if (!leads?.length) {
      results[c.email] = 'no new leads';
      continue;
    }
    const portal = `${siteUrl()}/portal?new=1`;
    const html = `<div style="font-family:Arial,sans-serif">
<p>Hi ${esc(c.name || 'there')},</p>
<p><b>${leads.length} new brands</b> started running Meta ads in your niche${(c.niche_config?.keywords ?? []).length ? ` (${esc((c.niche_config.keywords as string[]).join(', '))})` : ''} this week. Top 10 below.</p>
${leadsTableHtml(leads.slice(0, 10))}
<p><a href="${portal}" style="background:#1f6f5c;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;display:inline-block">See all ${leads.length} leads + download CSV</a></p>
<p style="color:#888;font-size:12px">Reply to change your niches.</p></div>`;
    const sent = await sendEmail(c.email, `${leads.length} new brands running ads this week`, html);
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
