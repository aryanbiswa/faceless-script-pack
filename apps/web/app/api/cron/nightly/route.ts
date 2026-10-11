import { NextResponse, type NextRequest } from 'next/server';
import { isCronAuthorized } from '@/lib/cron';
import { createAdminClient } from '@/lib/supabase';
import { logJob } from '@/lib/log';
import { startScraper } from '@/lib/runs';

// Nightly: start every enabled scraper. Results arrive later via the Apify webhook.
// To protect the free Apify credit, scans only run once at least one client is paying (status "active"),
// unless NIGHTLY_ALWAYS=1 is set. Manual "Run now" in the admin always works.
export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const db = createAdminClient();

  const { count: paying } = await db.from('clients').select('id', { count: 'exact', head: true }).eq('status', 'active');
  if (!paying && process.env.NIGHTLY_ALWAYS !== '1') {
    await logJob(db, 'scrape', 'Nightly scan skipped: no active (paying) clients yet. Use Run now for manual scans.');
    return NextResponse.json({ ok: true, skipped: 'no active clients' });
  }

  const { data: scrapers } = await db.from('scrapers').select('*').eq('enabled', true);
  const started: string[] = [];
  for (const s of scrapers ?? []) {
    try {
      await startScraper(db, s);
      started.push(s.name);
    } catch (err) {
      await logJob(db, 'scrape', `Nightly start failed for ${s.name}: ${(err as Error).message}`, 'error');
    }
  }
  return NextResponse.json({ ok: true, started });
}
