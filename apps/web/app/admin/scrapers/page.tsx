import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { logJob } from '@/lib/log';
import { getRun } from '@/lib/apify';
import { ingestRun, startScraper } from '@/lib/runs';

export const dynamic = 'force-dynamic';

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
    await logJob(db, 'ingest', `Re-ingest failed: ${(err as Error).message}`, 'error');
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
  const { data: runs } = await db.from('scrape_runs').select('*').order('started_at', { ascending: false }).limit(30);
  const configured = !!process.env.APIFY_TOKEN;

  return (
    <>
      <h1>Scrapers</h1>
      {!configured && <p className="notice">APIFY_TOKEN is not set, so “Run now” will fail. Add it to .env.local / Vercel.</p>}
      {(scrapers ?? []).map((s: any) => {
        const mine = (runs ?? []).filter((r: any) => r.scraper_id === s.id).slice(0, 8);
        return (
          <div className="card" key={s.id}>
            <div className="row">
              <h2 style={{ margin: 0 }}>{s.name}</h2>
              <span className={`badge ${s.enabled ? 'active' : 'paused'}`}>{s.enabled ? 'enabled' : 'disabled'}</span>
              <span className="spacer" />
              <form action={runNow}><input type="hidden" name="id" value={s.id} /><button>Run now</button></form>
            </div>
            <details style={{ marginTop: 12 }}>
              <summary>Settings</summary>
              <form action={saveScraper} style={{ marginTop: 12 }}>
                <input type="hidden" name="id" value={s.id} />
                <div className="grid">
                  <div><label>Name</label><input name="name" defaultValue={s.name} /></div>
                  <div><label>Apify actor ID (user~actor)</label><input name="apify_actor_id" defaultValue={s.apify_actor_id} /></div>
                  <div><label>Schedule (cron, UTC)</label><input name="schedule_cron" defaultValue={s.schedule_cron ?? ''} /></div>
                  <div><label>&nbsp;</label><label><input type="checkbox" name="enabled" defaultChecked={s.enabled} /> Enabled (nightly run)</label></div>
                </div>
                <label style={{ marginTop: 8 }}>Input defaults (JSON). Keywords come from active clients’ niches.</label>
                <textarea name="input_defaults" defaultValue={JSON.stringify(s.input_defaults ?? {}, null, 2)} />
                <button style={{ marginTop: 8 }}>Save</button>
              </form>
            </details>
            <h3 style={{ marginTop: 16 }}>Last runs</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Started</th><th>Status</th><th>Results</th><th>Cost</th><th>Error</th><th></th></tr></thead>
                <tbody>
                  {mine.map((r: any) => (
                    <tr key={r.id}>
                      <td>{r.started_at ? new Date(r.started_at).toLocaleString() : '—'}</td>
                      <td><span className={`badge ${r.status}`}>{r.status}</span></td>
                      <td>{r.result_count ?? 0}</td>
                      <td>${Number(r.cost_usd ?? 0).toFixed(3)}</td>
                      <td className="muted">{r.error ?? ''}</td>
                      <td>
                        <form action={reingest}><input type="hidden" name="apify_run_id" value={r.apify_run_id} /><button className="ghost">Re-import</button></form>
                      </td>
                    </tr>
                  ))}
                  {!mine.length && <tr><td className="muted" colSpan={6}>No runs yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
      <div className="card">
        <h2>Add scraper</h2>
        <form action={saveScraper}>
          <div className="grid">
            <div><label>Name</label><input name="name" required /></div>
            <div><label>Apify actor ID</label><input name="apify_actor_id" required placeholder="yourname~actor-name" /></div>
            <div><label>Schedule (cron, UTC)</label><input name="schedule_cron" defaultValue="0 3 * * *" /></div>
            <div><label>&nbsp;</label><label><input type="checkbox" name="enabled" defaultChecked /> Enabled</label></div>
          </div>
          <label style={{ marginTop: 8 }}>Input defaults (JSON)</label>
          <textarea name="input_defaults" defaultValue="{}" />
          <button style={{ marginTop: 8 }}>Add</button>
        </form>
      </div>
    </>
  );
}
