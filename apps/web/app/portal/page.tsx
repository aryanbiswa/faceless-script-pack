import Link from 'next/link';
import { requireClient } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const SIGNAL_LABEL: Record<string, string> = {
  new_advertiser: 'new advertiser',
  launched_new_ads: 'new ads this fortnight',
  running_ads: 'running ads',
};

export default async function PortalLeads({ searchParams }: { searchParams: Promise<{ q?: string; new?: string; page?: string }> }) {
  const { supabase, client, viewer } = await requireClient();
  const { q, new: onlyNew, page } = await searchParams;

  if (!client) {
    return (
      <div className="card">
        <h1>Welcome!</h1>
        <p>Your account ({viewer.email}) isn’t linked to a lead subscription yet. If you just signed up for a sample, reply to our email and we’ll set you up.</p>
      </div>
    );
  }

  const pageNum = Math.max(1, Number(page ?? 1));
  const perPage = 50;
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();

  let query = supabase.from('leads').select('*', { count: 'exact' }).eq('client_id', client.id).order('created_at', { ascending: false });
  if (q) query = query.or(`company.ilike.%${q.replace(/[%,()]/g, '')}%,website.ilike.%${q.replace(/[%,()]/g, '')}%,email.ilike.%${q.replace(/[%,()]/g, '')}%`);
  if (onlyNew) query = query.gte('created_at', weekAgo);
  const { data: leads, count } = await query.range((pageNum - 1) * perPage, pageNum * perPage - 1);
  const { count: newCount } = await supabase.from('leads').select('id', { count: 'exact', head: true }).eq('client_id', client.id).gte('created_at', weekAgo);

  const exportHref = `/api/leads/export?${new URLSearchParams({ ...(q ? { q } : {}), ...(onlyNew ? { new: '1' } : {}) })}`;
  const pages = Math.max(1, Math.ceil((count ?? 0) / perPage));

  return (
    <>
      <div className="row">
        <h1 style={{ margin: 0 }}>Your leads</h1>
        <span className="badge new">{newCount ?? 0} new this week</span>
        <span className="spacer" />
        <a className="btn" href={exportHref}>Export CSV</a>
      </div>
      <p className="muted">Niches: {(client.niche_config?.keywords ?? []).join(', ') || 'all'} · Plan: {client.plan} · Status: {client.status}</p>
      <form className="row card" method="get">
        <input name="q" defaultValue={q ?? ''} placeholder="Search brand, website or email" style={{ minWidth: 240 }} />
        <label style={{ margin: 0 }}><input type="checkbox" name="new" value="1" defaultChecked={!!onlyNew} /> New this week only</label>
        <button>Filter</button>
        {(q || onlyNew) && <Link href="/portal">Clear</Link>}
      </form>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Brand</th><th>Meta ads</th><th>Missing</th><th>Contact</th><th>Opener</th><th>Added</th></tr></thead>
          <tbody>
            {(leads ?? []).map((l: any) => {
              const r = l.raw ?? {};
              const isNew = l.created_at >= weekAgo;
              return (
                <tr key={l.id}>
                  <td>
                    <b>{l.company}</b> {isNew && <span className="badge new">new</span>}{' '}
                    {SIGNAL_LABEL[l.signal] && <span className={`badge ${l.signal === 'running_ads' ? '' : 'active'}`}>{SIGNAL_LABEL[l.signal]}</span>}
                    <br /><a href={l.website} target="_blank" rel="noreferrer">{(l.website ?? '').replace(/^https?:\/\//, '')}</a>
                    {r.adLibraryUrl && <><br /><a href={r.adLibraryUrl} target="_blank" rel="noreferrer">See live ads ↗</a></>}
                  </td>
                  <td>{r.adsCount ?? '—'}{r.firstAdSeen ? <><br /><span className="muted">since {r.firstAdSeen}</span></> : null}</td>
                  <td>{(r.missingApps ?? []).join(', ') || '—'}</td>
                  <td>
                    {l.email ?? '—'}
                    {r.instagram && <><br /><a href={r.instagram} target="_blank" rel="noreferrer">Instagram</a></>}
                  </td>
                  <td className="opener">{l.personalized_opener}</td>
                  <td className="muted">{new Date(l.created_at).toLocaleDateString()}</td>
                </tr>
              );
            })}
            {!leads?.length && <tr><td colSpan={6} className="muted">No leads yet. Your first batch arrives after the next nightly scan.</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="row">
          {pageNum > 1 && <Link className="btn ghost" href={`?${new URLSearchParams({ ...(q ? { q } : {}), ...(onlyNew ? { new: '1' } : {}), page: String(pageNum - 1) })}`}>← Prev</Link>}
          <span className="muted">Page {pageNum} of {pages}</span>
          {pageNum < pages && <Link className="btn ghost" href={`?${new URLSearchParams({ ...(q ? { q } : {}), ...(onlyNew ? { new: '1' } : {}), page: String(pageNum + 1) })}`}>Next →</Link>}
        </div>
      )}
    </>
  );
}
