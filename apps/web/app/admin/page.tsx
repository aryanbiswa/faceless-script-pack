import { requireAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const money = (n: number) => `$${n.toFixed(2)}`;

export default async function AdminOverview() {
  const { db } = await requireAdmin();
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();

  const [revenue, clients, runsToday, delivered, spend, failedRuns, errorLogs, recentLogs] = await Promise.all([
    db.from('revenue_events').select('amount_usd').gte('occurred_at', monthStart),
    db.from('clients').select('plan, status'),
    db.from('scrape_runs').select('id', { count: 'exact', head: true }).gte('started_at', dayStart),
    db.from('leads').select('id', { count: 'exact', head: true }).not('client_id', 'is', null).gte('delivered_at', monthStart),
    db.from('scrape_runs').select('cost_usd').gte('started_at', monthStart),
    db.from('scrape_runs').select('id', { count: 'exact', head: true }).in('status', ['FAILED', 'TIMED-OUT', 'ABORTED']).gte('started_at', weekAgo),
    db.from('job_logs').select('id', { count: 'exact', head: true }).eq('level', 'error').gte('created_at', dayStart),
    db.from('job_logs').select('*').order('created_at', { ascending: false }).limit(8),
  ]);

  const revenueMonth = (revenue.data ?? []).reduce((s, r: any) => s + Number(r.amount_usd), 0);
  const spendMonth = (spend.data ?? []).reduce((s, r: any) => s + Number(r.cost_usd ?? 0), 0);
  const active = (clients.data ?? []).filter((c: any) => c.status === 'active');
  const mrr = active.reduce((s: number, c: any) => s + (c.plan === 'pro' ? 129 : 49), 0);

  const stats = [
    { l: 'Revenue this month', n: money(revenueMonth) },
    { l: 'MRR (active clients)', n: money(mrr) },
    { l: 'Active clients', n: `${active.length} / ${(clients.data ?? []).length}` },
    { l: 'Runs today', n: String(runsToday.count ?? 0) },
    { l: 'Leads delivered (month)', n: String(delivered.count ?? 0) },
    { l: 'API spend (month)', n: money(spendMonth) },
    { l: 'Profit (month)', n: money(revenueMonth - spendMonth) },
    { l: 'Failed jobs (7d runs / today logs)', n: `${failedRuns.count ?? 0} / ${errorLogs.count ?? 0}` },
  ];

  return (
    <>
      <h1>Overview</h1>
      <div className="grid" style={{ marginBottom: 16 }}>
        {stats.map((s) => (
          <div key={s.l} className="card stat"><div className="n">{s.n}</div><div className="l">{s.l}</div></div>
        ))}
      </div>
      <div className="card">
        <h2>Recent activity</h2>
        <div className="table-wrap">
          <table>
            <tbody>
              {(recentLogs.data ?? []).map((l: any) => (
                <tr key={l.id}>
                  <td className="muted" style={{ whiteSpace: 'nowrap' }}>{new Date(l.created_at).toLocaleString()}</td>
                  <td><span className={`badge ${l.level}`}>{l.level}</span></td>
                  <td>{l.job_type}</td>
                  <td>{l.message}</td>
                </tr>
              ))}
              {!recentLogs.data?.length && <tr><td className="muted">No activity yet. Go to Scrapers → Run now.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
