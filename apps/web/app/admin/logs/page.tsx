import { PageHead } from '@/components/shell';
import { requireAdmin } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';

export const dynamic = 'force-dynamic';

const LEVEL_CLASS: Record<string, string> = { info: 'idle', warn: 'warn', error: 'bad' };
const TYPES = ['scrape', 'ingest', 'digest', 'billing', 'sample', 'admin'];

export default async function LogsPage({ searchParams }: { searchParams: Promise<{ level?: string; type?: string }> }) {
  const { db } = await requireAdmin();
  const { level, type } = await searchParams;
  let q = db.from('job_logs').select('*').order('created_at', { ascending: false }).limit(200);
  if (level) q = q.eq('level', level);
  if (type) q = q.eq('job_type', type);
  const { data: logs } = await q;

  return (
    <>
      <PageHead title="Logs" sub="The last 200 events from scrapes, imports, emails, billing and admin actions." />
      <div className="card">
        <form className="card-head" method="get">
          <select name="level" defaultValue={level ?? ''} style={{ width: 150 }} aria-label="Level">
            <option value="">All levels</option>
            <option value="info">Info</option>
            <option value="warn">Warning</option>
            <option value="error">Error</option>
          </select>
          <select name="type" defaultValue={type ?? ''} style={{ width: 150 }} aria-label="Job type">
            <option value="">All jobs</option>
            {TYPES.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
          </select>
          <button type="submit" className="secondary">Filter</button>
        </form>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Time</th><th>Level</th><th>Job</th><th>Message</th></tr></thead>
            <tbody>
              {(logs ?? []).map((l: any) => (
                <tr key={l.id}>
                  <td className="nowrap text-2">{formatDateTime(l.created_at)}</td>
                  <td><span className={`status ${LEVEL_CLASS[l.level] ?? 'idle'}`}>{l.level}</span></td>
                  <td className="text-2">{l.job_type}</td>
                  <td style={{ overflowWrap: 'anywhere' }}>{l.message}</td>
                </tr>
              ))}
              {!logs?.length && <tr><td colSpan={4} className="empty">No log entries match.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
