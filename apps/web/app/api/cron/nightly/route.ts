import { NextResponse, type NextRequest } from 'next/server';
import { isCronAuthorized } from '@/lib/cron';
import { createAdminClient } from '@/lib/supabase';
import { logJob } from '@/lib/log';
import { startScraper } from '@/lib/runs';
import { crawlPending, getSettings, startAgencySearch } from '@/lib/outreach';
import { checkInbox, loadMailbox } from '@/lib/mailbox';
import { fillMissingEmails } from '@/lib/store-emails';

export const maxDuration = 300;

// Nightly: start every enabled scraper. Results arrive later via the Apify webhook.
// To protect the free Apify credit, scans only run once at least one client is paying (status "active"),
// unless NIGHTLY_ALWAYS=1 is set. Manual "Run now" in the admin always works.
// Outreach runs regardless (it is how the first clients are found): agency search if switched on, website checks,
// and a Gmail reply check.
export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const db = createAdminClient();
  const outreach = await nightlyOutreach(db);

  const { count: paying } = await db.from('clients').select('id', { count: 'exact', head: true }).eq('status', 'active');
  if (!paying && process.env.NIGHTLY_ALWAYS !== '1') {
    await logJob(db, 'scrape', 'Nightly scan skipped: no active (paying) clients yet. Use Run now for manual scans.');
    return NextResponse.json({ ok: true, skipped: 'no active clients', outreach });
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
  return NextResponse.json({ ok: true, started, outreach });
}

async function nightlyOutreach(db: ReturnType<typeof createAdminClient>) {
  const out: Record<string, unknown> = {};
  try {
    if (await loadMailbox(db)) out.inbox = await checkInbox(db);
    // Websites left over from earlier searches, then tonight's search (its results arrive via the webhook).
    out.crawl = await crawlPending(db, { budgetMs: 110_000, limit: 80 });
    // Brands still missing an email (the webhook pass ran out of time, or older leads).
    out.emails = await fillMissingEmails(db, { budgetMs: 60_000, limit: 120 });
    const s = await getSettings(db);
    if (s.finder_enabled && process.env.APIFY_TOKEN) out.search = (await startAgencySearch(db))?.apify_run_id ?? 'all searches done';
  } catch (err) {
    await logJob(db, 'outreach', `Nightly outreach failed: ${(err as Error).message}`, 'error');
  }
  return out;
}
