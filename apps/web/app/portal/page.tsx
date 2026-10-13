import Link from 'next/link';
import { PageHead } from '@/components/shell';
import { IconDownload, IconExternal, IconSearch } from '@/components/icons';
import { requireClient } from '@/lib/auth';
import { planOf } from '@/lib/plans';
import { SIGNAL_CLASS, SIGNAL_LABEL, formatDay, tidyOpener } from '@/lib/format';

export const dynamic = 'force-dynamic';

const clean = (s: string) => s.replace(/[%,()]/g, '');

export default async function PortalLeads({ searchParams }: { searchParams: Promise<{ q?: string; new?: string; page?: string }> }) {
  const { supabase, client, viewer } = await requireClient();
  const { q, new: onlyNew, page } = await searchParams;

  if (!client) {
    return (
      <>
        <PageHead title="Welcome" />
        <div className="card card-body">
          <p>Your login ({viewer.email}) isn&apos;t linked to a lead subscription yet.</p>
          <p className="text-2" style={{ margin: 0 }}>If you just asked for a sample, reply to that email and we&apos;ll set up your account.</p>
        </div>
      </>
    );
  }

  const pageNum = Math.max(1, Number(page ?? 1) || 1);
  const perPage = 50;
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();

  let query = supabase.from('leads').select('*', { count: 'exact' }).eq('client_id', client.id).order('created_at', { ascending: false });
  if (q) query = query.or(`company.ilike.%${clean(q)}%,website.ilike.%${clean(q)}%,email.ilike.%${clean(q)}%`);
  if (onlyNew) query = query.gte('created_at', weekAgo);
  const { data: leads, count } = await query.range((pageNum - 1) * perPage, pageNum * perPage - 1);

  const [{ count: total }, { count: newCount }, { count: withEmail }] = await Promise.all([
    supabase.from('leads').select('id', { count: 'exact', head: true }).eq('client_id', client.id),
    supabase.from('leads').select('id', { count: 'exact', head: true }).eq('client_id', client.id).gte('created_at', weekAgo),
    supabase.from('leads').select('id', { count: 'exact', head: true }).eq('client_id', client.id).not('email', 'is', null),
  ]);

  const params = (extra: Record<string, string>) => new URLSearchParams({ ...(q ? { q } : {}), ...(onlyNew ? { new: '1' } : {}), ...extra }).toString();
  const pages = Math.max(1, Math.ceil((count ?? 0) / perPage));
  const niches = (client.niche_config?.keywords ?? []) as string[];

  return (
    <>
      <PageHead title="Your leads" sub={`Niches: ${niches.join(', ') || 'all'}. New leads arrive every night and are emailed ${planOf(client.plan).daily ? 'every morning' : 'on Mondays'}.`}>
        <a className="btn" href={`/api/leads/export?${params({})}`}><IconDownload />Export CSV</a>
      </PageHead>

      <div className="kpis" style={{ marginBottom: 16 }}>
        <div className="card kpi"><div className="label">Total leads</div><div className="value">{total ?? 0}</div></div>
        <div className="card kpi"><div className="label">New this week</div><div className="value">{newCount ?? 0}</div></div>
        <div className="card kpi"><div className="label">With an email</div><div className="value">{withEmail ?? 0}</div></div>
        <div className="card kpi"><div className="label">Plan</div><div className="value" style={{ fontSize: 20 }}>{planOf(client.plan).name}</div></div>
      </div>

      <div className="card">
        <form className="card-head" method="get">
          <div className="search">
            <IconSearch />
            <input name="q" defaultValue={q ?? ''} placeholder="Search brand, website or email" aria-label="Search leads" />
          </div>
          <label className="check"><input type="checkbox" name="new" value="1" defaultChecked={!!onlyNew} />New this week only</label>
          <button type="submit" className="secondary">Apply</button>
          {(q || onlyNew) && <Link href="/portal" className="small">Clear filters</Link>}
          <span className="spacer" />
          <span className="small muted">{count ?? 0} result{count === 1 ? '' : 's'}</span>
        </form>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Brand</th><th>Signal</th><th className="num">Ads</th><th>Missing from store</th><th>Contact</th><th>First line</th><th>Added</th></tr>
            </thead>
            <tbody>
              {(leads ?? []).map((l: any) => {
                const r = l.raw ?? {};
                const isNew = l.created_at >= weekAgo;
                return (
                  <tr key={l.id}>
                    <td style={{ minWidth: 190 }}>
                      <div className="cell-title">{l.company} {isNew && <span className="tag">New</span>}</div>
                      <a className="small" href={l.website} target="_blank" rel="noreferrer">{(l.website ?? '').replace(/^https?:\/\//, '')}</a>
                      {r.adLibraryUrl && (
                        <div><a className="small ext" href={r.adLibraryUrl} target="_blank" rel="noreferrer">View live ads<IconExternal /></a></div>
                      )}
                    </td>
                    <td>
                      <span className={`status ${SIGNAL_CLASS[l.signal] ?? 'idle'}`}>{SIGNAL_LABEL[l.signal] ?? l.signal ?? ''}</span>
                      {r.lastAdSeen && <div className="cell-sub">Latest ad {formatDay(r.lastAdSeen)}</div>}
                    </td>
                    <td className="num">{r.adsCount ?? 0}</td>
                    <td className="text-2" style={{ minWidth: 160 }}>{(r.missingApps ?? []).join(', ') || 'Nothing obvious'}</td>
                    <td style={{ minWidth: 170 }}>
                      {l.email
                        ? <a href={`mailto:${l.email}`}>{l.email}</a>
                        : !r.instagram && <a href={`${String(l.website ?? '').replace(/\/$/, '')}/pages/contact`} target="_blank" rel="noreferrer">Contact form</a>}
                      {r.instagram && <div><a className="small" href={r.instagram} target="_blank" rel="noreferrer">Instagram</a></div>}
                    </td>
                    <td className="opener">{tidyOpener(l.personalized_opener)}</td>
                    <td className="nowrap text-2">{formatDay(l.created_at)}</td>
                  </tr>
                );
              })}
              {!leads?.length && (
                <tr><td colSpan={7} className="empty">{q || onlyNew ? 'No leads match these filters.' : 'No leads yet. Your first batch arrives after the next nightly scan.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="card-foot row">
            {pageNum > 1 && <Link className="btn secondary sm" href={`?${params({ page: String(pageNum - 1) })}`}>Previous</Link>}
            <span>Page {pageNum} of {pages}</span>
            {pageNum < pages && <Link className="btn secondary sm" href={`?${params({ page: String(pageNum + 1) })}`}>Next</Link>}
          </div>
        )}
      </div>
    </>
  );
}
