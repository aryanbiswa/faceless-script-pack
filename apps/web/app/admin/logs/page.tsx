import { requireAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function LogsPage({ searchParams }: { searchParams: Promise<{ level?: string; type?: string }> }) {
  const { db } = await requireAdmin();
  const { level, type } = await searchParams;
  let q = db.from('job_logs').select('*').order('created_at', { ascending: false }).limit(200);
  if (level) q = q.eq('level', level);
  if (type) q = q.eq('job_type', type);
  const { data: logs } = await q;

  return (
    <>
      <h1>Logs</h1>
      <form className="row card" method="get">
        <select name="level" defaultValue={level ?? ''}>
          <option value="">All levels</option>
          <option value="info">info</option>
          <option value="warn">warn</option>
          <option value="error">error</option>
        </select>
        <select name="type" defaultValue={type ?? ''}>
          <option value="">All jobs</option>
          {['scrape', 'ingest', 'digest', 'billing', 'sample', 'admin'].map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <button>Filter</button>
      </form>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Time</th><th>Level</th><th>Job</th><th>Message</th></tr></thead>
          <tbody>
            {(logs ?? []).map((l: any) => (
              <tr key={l.id}>
                <td className="muted" style={{ whiteSpace: 'nowrap' }}>{new Date(l.created_at).toLocaleString()}</td>
                <td><span className={`badge ${l.level}`}>{l.level}</span></td>
                <td>{l.job_type}</td>
                <td>{l.message}</td>
              </tr>
            ))}
            {!logs?.length && <tr><td colSpan={4} className="muted">No logs.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
