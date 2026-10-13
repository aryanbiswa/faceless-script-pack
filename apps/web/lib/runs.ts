import type { SupabaseClient } from '@supabase/supabase-js';
import { generateOpener } from '@shp/enrichment';
import { getDatasetItems, getRun, startActorRun } from './apify';
import { logJob } from './log';

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

const ACTIVE = ['trial', 'active'];

// The Ad Library returns mostly the same advertisers for the same search, so each run searches a different
// variation of every niche keyword. Every variation contains the base keyword, so client matching still works.
const VARIANTS = ['{k}', '{k} sale', 'new {k}', '{k} gift', 'handmade {k}', 'best {k}', '{k} shop', 'organic {k}', '{k} brand', 'luxury {k}'];
export const keywordVariant = (keyword: string, runIndex: number) => VARIANTS[runIndex % VARIANTS.length].replace('{k}', keyword);

/** Start one scraper on Apify. Keywords = every active client's niche keywords, rotated through search variations. */
export async function startScraper(db: SupabaseClient, scraper: any) {
  const { data: clients } = await db.from('clients').select('niche_config').in('status', ACTIVE);
  const clientKeywords = new Set<string>();
  for (const c of clients ?? []) for (const k of (c.niche_config?.keywords ?? []) as string[]) if (k?.trim()) clientKeywords.add(k.trim().toLowerCase());
  const defaults = scraper.input_defaults ?? {};
  const base: string[] = clientKeywords.size ? [...clientKeywords] : (defaults.keywords ?? ['skincare']);
  const { count: previousRuns } = await db.from('scrape_runs').select('id', { count: 'exact', head: true }).eq('scraper_id', scraper.id);
  const keywords = base.map((k) => keywordVariant(k, previousRuns ?? 0));
  const input = { ...defaults, keywords };

  const webhookUrl = `${siteUrl()}/api/webhooks/apify?secret=${encodeURIComponent(process.env.APIFY_WEBHOOK_SECRET ?? '')}`;
  const run = await startActorRun(scraper.apify_actor_id, input, webhookUrl);
  const { data: row } = await db
    .from('scrape_runs')
    .insert({ scraper_id: scraper.id, apify_run_id: run.id, status: run.status, started_at: run.startedAt })
    .select()
    .single();
  await logJob(db, 'scrape', `Started ${scraper.name} (run ${run.id}) for ${keywords.length} keyword(s): ${keywords.join(', ')}`, 'info', row?.id);
  return row;
}

const lc = (s: unknown) => String(s ?? '').toLowerCase();

function clientMatches(niche: any, item: any): boolean {
  const kws = ((niche?.keywords ?? []) as string[]).map(lc).filter(Boolean);
  if (!kws.length) return true;
  const hay = `${lc(item.keyword)} ${lc(item.brand)} ${lc(item.domain)}`;
  return kws.some((k) => lc(item.keyword) === k || hay.includes(k));
}

function toLeadRow(item: any, runId: string | null, clientId: string | null, opener: string) {
  return {
    run_id: runId,
    client_id: clientId,
    dedup_key: lc(item.domain || item.website || item.brand),
    company: item.brand ?? item.domain,
    website: item.website ?? (item.domain ? `https://${item.domain}` : null),
    email: item.primaryEmail ?? null,
    linkedin: null,
    signal: item.signal ?? null,
    signal_date: item.signalDate ?? null,
    personalized_opener: opener,
    keyword: item.keyword ?? null,
    raw: item,
  };
}

/** Pull a finished Apify run's dataset into the lead pool and into each matching client's leads. */
export async function ingestRun(db: SupabaseClient, apifyRunId: string) {
  const run = await getRun(apifyRunId);
  let { data: runRow } = await db.from('scrape_runs').select('*').eq('apify_run_id', apifyRunId).maybeSingle();
  if (!runRow) {
    ({ data: runRow } = await db.from('scrape_runs').insert({ apify_run_id: apifyRunId, status: run.status }).select().single());
  }
  const runId = runRow?.id ?? null;

  // Agency searches (Daure's own outreach) share this table and webhook; they're handled separately.
  if (runRow?.kind === 'agencies') {
    const { ingestAgencyRun } = await import('./outreach');
    return ingestAgencyRun(db, runRow, run);
  }

  if (run.status !== 'SUCCEEDED') {
    await db.from('scrape_runs').update({ status: run.status, finished_at: run.finishedAt ?? new Date().toISOString(), cost_usd: run.usageTotalUsd ?? 0, error: `Run ended: ${run.status}` }).eq('id', runId);
    await logJob(db, 'scrape', `Run ${apifyRunId} ended with ${run.status}`, 'error', runId ?? undefined);
    await alertIfRepeatedFailure(db, runRow?.scraper_id);
    return { kind: 'stores' as const, inserted: 0, status: run.status };
  }

  const items = (await getDatasetItems(run.defaultDatasetId)).filter((i) => i && (i.domain || i.website));

  // 1) Shared pool (client_id = null). Only brand-new rows come back from the upsert.
  const poolRows = items.map((i) => toLeadRow(i, runId, null, i.opener ?? ''));
  const { data: newPool, error: poolErr } = await db
    .from('leads')
    .upsert(poolRows, { onConflict: 'client_id,dedup_key', ignoreDuplicates: true })
    .select('id, dedup_key, raw');
  if (poolErr) throw new Error(`Pool insert failed: ${poolErr.message}`);

  // 2) Upgrade openers with the LLM for new leads (capped per run to bound cost and time).
  const openers = new Map<string, string>();
  for (const i of items) openers.set(lc(i.domain || i.website || i.brand), i.opener ?? '');
  const toUpgrade = (newPool ?? []).slice(0, Number(process.env.LLM_MAX_PER_RUN ?? 60));
  if ((process.env.LLM_PROVIDER ?? 'template') !== 'template') {
    for (let k = 0; k < toUpgrade.length; k += 4) {
      await Promise.all(
        toUpgrade.slice(k, k + 4).map(async (row: any) => {
          const { text, provider } = await generateOpener(row.raw);
          if (provider !== 'template') {
            openers.set(row.dedup_key, text);
            await db.from('leads').update({ personalized_opener: text }).eq('id', row.id);
          }
        }),
      );
    }
  }

  // 3) Copy into every active client whose niche matches.
  const { data: clients } = await db.from('clients').select('id, niche_config').in('status', ACTIVE);
  let delivered = 0;
  for (const c of clients ?? []) {
    const rows = items.filter((i) => clientMatches(c.niche_config, i)).map((i) => toLeadRow(i, runId, c.id, openers.get(lc(i.domain || i.website || i.brand)) ?? i.opener ?? ''));
    if (!rows.length) continue;
    const { data: ins, error } = await db.from('leads').upsert(rows, { onConflict: 'client_id,dedup_key', ignoreDuplicates: true }).select('id');
    if (error) await logJob(db, 'ingest', `Client ${c.id} insert failed: ${error.message}`, 'error', runId ?? undefined);
    delivered += ins?.length ?? 0;
  }

  await db.from('scrape_runs').update({
    status: 'SUCCEEDED',
    finished_at: run.finishedAt ?? new Date().toISOString(),
    result_count: items.length,
    cost_usd: run.usageTotalUsd ?? 0,
  }).eq('id', runId);
  await logJob(db, 'ingest', `Run ${apifyRunId}: ${items.length} items, ${newPool?.length ?? 0} new in pool, ${delivered} client leads added`, 'info', runId ?? undefined);
  return { kind: 'stores' as const, inserted: newPool?.length ?? 0, delivered, status: 'SUCCEEDED' };
}

/** Email the admin when the same scraper fails twice in a row. */
async function alertIfRepeatedFailure(db: SupabaseClient, scraperId?: string | null) {
  if (!scraperId) return;
  const { data } = await db.from('scrape_runs').select('status').eq('scraper_id', scraperId).order('started_at', { ascending: false }).limit(2);
  if (data?.length === 2 && data.every((r) => r.status !== 'SUCCEEDED' && r.status !== 'RUNNING' && r.status !== 'READY')) {
    const { sendEmail } = await import('./email');
    if (process.env.ADMIN_EMAIL) await sendEmail(process.env.ADMIN_EMAIL, 'Scraper failed twice in a row', `<p>Scraper ${scraperId} failed on its last 2 runs. Open the admin dashboard and check Logs.</p>`);
  }
}
