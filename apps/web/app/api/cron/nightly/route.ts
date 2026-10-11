import { NextResponse, type NextRequest } from 'next/server';
import { isCronAuthorized } from '@/lib/cron';
import { createAdminClient } from '@/lib/supabase';
import { logJob } from '@/lib/log';
import { startScraper } from '@/lib/runs';

// Nightly: start every enabled scraper. Results arrive later via the Apify webhook.
export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const db = createAdminClient();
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
