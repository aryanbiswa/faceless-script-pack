import Link from 'next/link';
import { PageHead } from '@/components/shell';
import { IconClock, IconList, IconRadar, IconUsers } from '@/components/icons';
import { getMonthlyUsageUsd } from '@/lib/apify';
import { requireAdmin } from '@/lib/auth';
import { planOf } from '@/lib/plans';
import { formatDateTime, money } from '@/lib/format';

export const dynamic = 'force-dynamic';

const RUN_CLASS: Record<string, string> = { SUCCEEDED: 'ok', FAILED: 'bad', 'TIMED-OUT': 'bad', ABORTED: 'bad', RUNNING: 'warn', READY: 'warn' };
const LEVEL_CLASS: Record<string, string> = { info: 'idle', warn: 'warn', error: 'bad' };

export default async function AdminOverview() {
  const { db } = await requireAdmin();
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
  const twoWeeksAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 13)).toISOString();

  const [revenue, clients, runsToday, delivered, spend, poolLeads, runs, logs] = await Promise.all([
    db.from('revenue_events').select('amount_usd').gte('occurred_at', monthStart),
    db.from('clients').select('plan, status'),
    db.from('scrape_runs').select('id', { count: 'exact', head: true }).gte('started_at', dayStart),
    db.from('leads').select('id', { count: 'exact', head: true }).not('client_id', 'is', null).gte('delivered_at', monthStart),
    db.from('scrape_runs').select('cost_usd').gte('started_at', monthStart),
    db.from('leads').select('created_at').is('client_id', null).gte('created_at', twoWeeksAgo).limit(10000),
    db.from('scrape_runs').select('*').order('started_at', { ascending: false }).limit(5),
    db.from('job_logs').select('*').order('created_at', { ascending: false }).limit(6),
  ]);

  const revenueMonth = (revenue.data ?? []).reduce((s, r: any) => s + Number(r.amount_usd), 0);
  // Prefer the real Apify account total (includes the paid Ad Library actor we call); fall back to our own run costs.
  const accountSpend = process.env.APIFY_TOKEN ? await getMonthlyUsageUsd() : null;
  const spendMonth = accountSpend ?? (spend.data ?? []).reduce((s, r: any) => s + Number(r.cost_usd ?? 0), 0);
  const allClients = clients.data ?? [];
  const active = allClients.filter((c: any) => c.status === 'active');
  const mrr = active.reduce((s: number, c: any) => s + planOf(c.plan).price, 0);
  const byStatus = ['active', 'trial', 'paused', 'cancelled'].map((s) => ({ s, n: allClients.filter((c: any) => c.status === s).length }));
  const statusColor: Record<string, string> = { active: 'var(--green)', trial: 'var(--accent)', paused: 'var(--blue)', cancelled: 'var(--border-strong)' };

  // Leads found per day (UTC), last 14 days.
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 13 + i));
    return d.toISOString().slice(0, 10);
  });
  const perDay = new Map(days.map((d) => [d, 0]));
  for (const l of poolLeads.data ?? []) {
    const k = String(l.created_at).slice(0, 10);
    if (perDay.has(k)) perDay.set(k, (perDay.get(k) ?? 0) + 1);
  }
  const maxDay = Math.max(1, ...perDay.values());
  const total14 = [...perDay.values()].reduce((a, b) => a + b, 0);

  const kpis = [
    { label: 'Revenue this month', value: money(revenueMonth), hint: 'Recorded payments' },
    { label: 'MRR', value: money(mrr), hint: `${active.length} active client${active.length === 1 ? '' : 's'}` },
    { label: 'API spend this month', value: money(spendMonth), hint: accountSpend != null ? 'Apify account, this billing month' : 'Apify usage on our runs' },
    { label: 'Profit this month', value: money(revenueMonth - spendMonth), hint: 'Revenue minus API spend' },
    { label: 'Runs today', value: String(runsToday.count ?? 0), hint: 'Started since 00:00 UTC' },
    { label: 'Leads delivered', value: String(delivered.count ?? 0), hint: 'Sent in digests this month' },
  ];

  return (
    <>
      <PageHead title="Overview" sub={now.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })} />

      <div className="kpis" style={{ marginBottom: 16 }}>
        {kpis.map((k) => (
          <div key={k.label} className="card kpi">
            <div className="label">{k.label}</div>
            <div className="value">{k.value}</div>
            <div className="hint">{k.hint}</div>
          </div>
        ))}
      </div>

      <div className="cols-2" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-head">
            <div className="icon-box"><IconRadar /></div>
            <div><h2>Leads found</h2><div className="sub">New stores added to the lead pool, last 14 days</div></div>
            <span className="spacer" />
            <div style={{ textAlign: 'right' }}><div style={{ fontSize: 20, fontWeight: 600 }}>{total14}</div><div className="small muted">total</div></div>
          </div>
          <div className="card-body">
            <div className="bars" role="img" aria-label={`Leads found per day, ${total14} total in the last 14 days`}>
              {days.map((d) => {
                const n = perDay.get(d) ?? 0;
                return (
                  <div key={d} className={`bar${n ? ' has' : ''}`} title={`${d}: ${n} lead${n === 1 ? '' : 's'}`}>
                    <span style={{ height: `${(n / maxDay) * 100}%` }} />
                  </div>
                );
              })}
            </div>
            <div className="bar-labels">{days.map((d, i) => <span key={d}>{(days.length - 1 - i) % 2 === 0 ? d.slice(8) : ''}</span>)}</div>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div className="icon-box"><IconUsers /></div>
            <div><h2>Clients</h2><div className="sub">By subscription status</div></div>
          </div>
          <div className="card-body">
            {allClients.length ? (
              <>
                <div className="split">
                  {byStatus.filter((b) => b.n).map((b) => <div key={b.s} style={{ flex: b.n, background: statusColor[b.s] }} />)}
                </div>
                <div className="legend">
                  {byStatus.map((b) => (
                    <div key={b.s} className="legend-row"><span className="swatch" style={{ background: statusColor[b.s] }} />{b.s[0].toUpperCase() + b.s.slice(1)}<b>{b.n}</b></div>
                  ))}
                </div>
              </>
            ) : (
              <div className="empty">No clients yet. <Link href="/admin/clients">Add one</Link></div>
            )}
          </div>
          <div className="card-foot"><Link href="/admin/clients">Manage clients</Link></div>
        </div>
      </div>

      <div className="cols-2">
        <div className="card">
          <div className="card-head">
            <div className="icon-box"><IconClock /></div>
            <div><h2>Recent runs</h2><div className="sub">Latest scraper runs on Apify</div></div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Started</th><th>Status</th><th className="num">Results</th><th className="num">Compute</th></tr></thead>
              <tbody>
                {(runs.data ?? []).map((r: any) => (
                  <tr key={r.id}>
                    <td className="nowrap">{formatDateTime(r.started_at)}</td>
                    <td><span className={`status ${RUN_CLASS[r.status] ?? 'idle'}`}>{r.status.toLowerCase()}</span></td>
                    <td className="num">{r.result_count ?? 0}</td>
                    <td className="num">{money(Number(r.cost_usd ?? 0))}</td>
                  </tr>
                ))}
                {!runs.data?.length && <tr><td colSpan={4} className="empty">No runs yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="card-foot"><Link href="/admin/scrapers">Open scrapers</Link></div>
        </div>

        <div className="card">
          <div className="card-head">
            <div className="icon-box"><IconList /></div>
            <div><h2>Activity</h2><div className="sub">Latest log entries</div></div>
          </div>
          <div className="card-body stack" style={{ gap: 12 }}>
            {(logs.data ?? []).map((l: any) => (
              <div key={l.id}>
                <div className="row" style={{ gap: 8 }}>
                  <span className={`status ${LEVEL_CLASS[l.level] ?? 'idle'}`}>{l.job_type}</span>
                  <span className="spacer" />
                  <span className="small muted nowrap">{formatDateTime(l.created_at)}</span>
                </div>
                <div className="small text-2" style={{ marginTop: 2, overflowWrap: 'anywhere' }}>{l.message.length > 160 ? `${l.message.slice(0, 157)}...` : l.message}</div>
              </div>
            ))}
            {!logs.data?.length && <div className="empty">No activity yet.</div>}
          </div>
          <div className="card-foot"><Link href="/admin/logs">All logs</Link></div>
        </div>
      </div>
    </>
  );
}
