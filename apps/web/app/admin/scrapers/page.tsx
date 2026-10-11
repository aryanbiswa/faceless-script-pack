import { revalidatePath } from 'next/cache';
import { PageHead } from '@/components/shell';
import SubmitButton from '@/components/submit-button';
import { IconPlay, IconRadar, IconRefresh } from '@/components/icons';
import { requireAdmin } from '@/lib/auth';
import { getRun } from '@/lib/apify';
import { formatDateTime, money } from '@/lib/format';
import { logJob } from '@/lib/log';
import { ingestRun, startScraper } from '@/lib/runs';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const RUN_CLASS: Record<string, string> = { SUCCEEDED: 'ok', FAILED: 'bad', 'TIMED-OUT': 'bad', ABORTED: 'bad', RUNNING: 'warn', READY: 'warn' };

async function runNow(formData: FormData) {
  'use server';
  const { db } = await requireAdmin();
  const { data: scraper } = await db.from('scrapers').select('*').eq('id', String(formData.get('id'))).single();
  try {
    await startScraper(db, scraper);
  } catch (err) {
    await logJob(db, 'scrape', `Run now failed for ${scraper?.name}: ${(err as Error).message}`, 'error');
  }
  revalidatePath('/admin/scrapers');
}

async function saveScraper(formData: FormData) {
  'use server';
  const { db } = await requireAdmin();
  const id = String(formData.get('id') ?? '');
  let inputDefaults: unknown = {};
  try {
    inputDefaults = JSON.parse(String(formData.get('input_defaults') || '{}'));
  } catch {
    await logJob(db, 'admin', 'Scraper not saved: input defaults are not valid JSON', 'error');
    revalidatePath('/admin/scrapers');
    return;
  }
  const row = {
    name: String(formData.get('name')),
    apify_actor_id: String(formData.get('apify_actor_id')).trim(),
    schedule_cron: String(formData.get('schedule_cron') || '0 3 * * *'),
    input_defaults: inputDefaults,
    enabled: formData.get('enabled') === 'on',
  };
  if (id) await db.from('scrapers').update(row).eq('id', id);
  else await db.from('scrapers').insert(row);
  revalidatePath('/admin/scrapers');
}

async function reingest(formData: FormData) {
  'use server';
  const { db } = await requireAdmin();
  try {
    await ingestRun(db, String(formData.get('apify_run_id')));
  } catch (err) {
    await logJob(db, 'ingest', `Re-import failed: ${(err as Error).message}`, 'error');
  }
  revalidatePath('/admin/scrapers');
}

/** Import any run Apify has finished but we haven't (local dev has no webhook; also covers missed webhooks). */
async function syncPendingRuns(db: any) {
  const { data: pending } = await db.from('scrape_runs').select('apify_run_id').in('status', ['READY', 'RUNNING']).limit(5);
  for (const r of pending ?? []) {
    try {
      const run = await getRun(r.apify_run_id);
      if (!['READY', 'RUNNING'].includes(run.status)) await ingestRun(db, r.apify_run_id);
    } catch (err) {
      await logJob(db, 'ingest', `Sync failed for ${r.apify_run_id}: ${(err as Error).message}`, 'error');
    }
  }
}

export default async function ScrapersPage() {
  const { db } = await requireAdmin();
  if (process.env.APIFY_TOKEN) await syncPendingRuns(db);
  const { data: scrapers } = await db.from('scrapers').select('*').order('created_at');
  const { data: runs } = await db.from('scrape_runs').select('*').order('started_at', { ascending: false }).limit(40);
  const configured = !!process.env.APIFY_TOKEN;

  return (
    <>
      <PageHead title="Scrapers" sub="Nightly scans run at 03:00 UTC once at least one client is active (paying). Run now works anytime. Finished runs are imported automatically." />
      {!configured && <div className="notice error" style={{ marginBottom: 16 }}>APIFY_TOKEN is not set, so runs cannot start.</div>}

      <div className="stack">
        {(scrapers ?? []).map((s: any) => {
          const mine = (runs ?? []).filter((r: any) => r.scraper_id === s.id).slice(0, 10);
          return (
            <div className="card" key={s.id}>
              <div className="card-head">
                <div className="icon-box"><IconRadar /></div>
                <div>
                  <h2>{s.name}</h2>
                  <div className="sub"><code>{s.apify_actor_id}</code></div>
                </div>
                <span className={`status ${s.enabled ? 'ok' : 'idle'}`} style={{ marginLeft: 6 }}>{s.enabled ? 'Nightly run on' : 'Nightly run off'}</span>
                <span className="spacer" />
                <form action={runNow}><input type="hidden" name="id" value={s.id} /><SubmitButton pending="Starting..."><IconPlay />Run now</SubmitButton></form>
              </div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Started</th><th>Status</th><th className="num">Leads</th><th className="num">Compute</th><th>Note</th><th></th></tr></thead>
                  <tbody>
                    {mine.map((r: any) => (
                      <tr key={r.id}>
                        <td className="nowrap">{formatDateTime(r.started_at)}</td>
                        <td><span className={`status ${RUN_CLASS[r.status] ?? 'idle'}`}>{r.status.toLowerCase()}</span></td>
                        <td className="num">{r.result_count ?? 0}</td>
                        <td className="num">{money(Number(r.cost_usd ?? 0))}</td>
                        <td className="small muted">{r.error ?? ''}</td>
                        <td className="num">
                          <form action={reingest}><input type="hidden" name="apify_run_id" value={r.apify_run_id} /><SubmitButton className="secondary sm" pending="Importing..."><IconRefresh />Re-import</SubmitButton></form>
                        </td>
                      </tr>
                    ))}
                    {!mine.length && <tr><td colSpan={6} className="empty">No runs yet. Click Run now to start one.</td></tr>}
                  </tbody>
                </table>
              </div>
              <details className="card-foot">
                <summary style={{ cursor: 'pointer', color: 'var(--text-2)', fontWeight: 500 }}>Settings</summary>
                <ScraperForm action={saveScraper} scraper={s} />
              </details>
            </div>
          );
        })}

        <div className="card">
          <div className="card-head"><h2>Add a scraper</h2></div>
          <div className="card-body"><ScraperForm action={saveScraper} /></div>
        </div>
      </div>
    </>
  );
}

function ScraperForm({ action, scraper }: { action: (fd: FormData) => Promise<void>; scraper?: any }) {
  return (
    <form action={action} style={{ marginTop: scraper ? 14 : 0 }}>
      {scraper && <input type="hidden" name="id" value={scraper.id} />}
      <div className="form-grid">
        <div><label className="field">Name</label><input name="name" required defaultValue={scraper?.name} /></div>
        <div><label className="field">Apify actor ID</label><input name="apify_actor_id" required defaultValue={scraper?.apify_actor_id} placeholder="username~actor-name" /></div>
        <div><label className="field">Schedule (cron, UTC, for reference)</label><input name="schedule_cron" defaultValue={scraper?.schedule_cron ?? '0 3 * * *'} /></div>
        <div style={{ alignSelf: 'end', paddingBottom: 8 }}><label className="check"><input type="checkbox" name="enabled" defaultChecked={scraper ? scraper.enabled : true} />Run nightly</label></div>
      </div>
      <label className="field" style={{ marginTop: 14 }}>Input defaults (JSON). Keywords come from active clients&apos; niches.</label>
      <textarea name="input_defaults" defaultValue={JSON.stringify(scraper?.input_defaults ?? {}, null, 2)} />
      <div style={{ marginTop: 12 }}><SubmitButton pending="Saving...">{scraper ? 'Save settings' : 'Add scraper'}</SubmitButton></div>
    </form>
  );
}
