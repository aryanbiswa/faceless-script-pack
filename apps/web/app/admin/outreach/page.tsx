import Link from 'next/link';
import { PageHead } from '@/components/shell';
import SubmitButton from '@/components/submit-button';
import { IconExternal, IconMail, IconPlay, IconRefresh, IconSearch, IconUsers } from '@/components/icons';
import { requireAdmin } from '@/lib/auth';
import { PLANS } from '@/lib/plans';
import { getRun } from '@/lib/apify';
import { ingestRun } from '@/lib/runs';
import { logJob } from '@/lib/log';
import { formatDateTime, formatDay, money } from '@/lib/format';
import { PROVIDERS, mailboxInfo } from '@/lib/mailbox';
import { PRICE_PER_SEARCH_PAGE, TYPE_LABEL, getSettings, nicheStats, searchPlan, sentLast24h, type AgencyType } from '@/lib/outreach';
import SendQueue, { type QueueItem } from './send-queue';
import { CrawlRunner, InboxStatus } from './tools';
import MailboxForm from './mailbox-form';
import { addByHand, disconnectMailbox, findNow, makeClient, redraftAll, saveEmail, saveSettings, sendSample, sendTest, setStatus } from './actions';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
export const metadata = { title: 'Outreach' };

const TABS = [
  { key: 'ready', label: 'Ready to send' },
  { key: 'followups', label: 'Follow-ups due' },
  { key: 'waiting', label: 'Waiting' },
  { key: 'replies', label: 'Replies' },
  { key: 'noemail', label: 'No email found' },
  { key: 'closed', label: 'Closed' },
] as const;
type Tab = (typeof TABS)[number]['key'];

const RUN_CLASS: Record<string, string> = { SUCCEEDED: 'ok', FAILED: 'bad', 'TIMED-OUT': 'bad', ABORTED: 'bad', RUNNING: 'warn', READY: 'warn' };
const CLOSED_LABEL: Record<string, string> = { skipped: 'Skipped', not_interested: 'Not interested', do_not_contact: 'Do not contact', bounced: 'Bounced', client: 'Client' };

/** Import agency searches Apify finished but whose webhook never arrived (and local dev, which has no webhook). */
async function syncSearchRuns(db: any) {
  const { data: pending } = await db.from('scrape_runs').select('apify_run_id').eq('kind', 'agencies').in('status', ['READY', 'RUNNING']).limit(3);
  for (const r of pending ?? []) {
    try {
      const run = await getRun(r.apify_run_id);
      if (!['READY', 'RUNNING'].includes(run.status)) await ingestRun(db, r.apify_run_id);
    } catch (err) {
      await logJob(db, 'outreach', `Search sync failed for ${r.apify_run_id}: ${(err as Error).message}`, 'error');
    }
  }
}

const toItem = (p: any): QueueItem => ({
  id: p.id,
  company: p.company || p.domain,
  domain: p.domain,
  website: p.website || `https://${p.domain}`,
  email: p.email ?? '',
  subject: p.subject ?? '',
  body: p.body ?? '',
  typeLabel: TYPE_LABEL[(p.agency_type as AgencyType) ?? 'other'] ?? 'Ecommerce',
  country: p.country,
  contactName: p.contact_name,
  description: p.description,
  source: p.source_query,
  sentOn: p.sent_at ? formatDay(p.sent_at) : null,
});

export default async function OutreachPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { db } = await requireAdmin();
  const asked = (await searchParams).tab;
  const tab: Tab = TABS.find((t) => t.key === asked)?.key ?? 'ready';
  if (process.env.APIFY_TOKEN) await syncSearchRuns(db);

  const [s, used, stats, prospectsRes, pendingRes, runsRes, mailbox] = await Promise.all([
    getSettings(db),
    sentLast24h(db),
    nicheStats(db),
    db.from('prospects').select('*').neq('status', 'pending').order('updated_at', { ascending: false }).limit(3000),
    db.from('prospects').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    db.from('scrape_runs').select('*').eq('kind', 'agencies').order('started_at', { ascending: false }).limit(5),
    mailboxInfo(db),
  ]);
  const all = prospectsRes.data ?? [];
  const pending = pendingRes.count ?? 0;
  const gmailReady = !!mailbox;
  const fromEmail = mailbox?.email ?? '';
  const providerList = Object.entries(PROVIDERS).map(([key, p]) => ({ key, label: p.label }));
  const left = Math.max(0, s.daily_limit - used);
  const dueBefore = Date.now() - s.followup_days * 86_400_000;

  const groups: Record<Tab, any[]> = {
    ready: all.filter((p) => p.status === 'new').sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))),
    followups: all.filter((p) => p.status === 'sent' && p.sent_at && Date.parse(p.sent_at) <= dueBefore).sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at))),
    waiting: all.filter((p) => (p.status === 'sent' && p.sent_at && Date.parse(p.sent_at) > dueBefore) || p.status === 'followed_up').sort((a, b) => String(b.sent_at).localeCompare(String(a.sent_at))),
    replies: all.filter((p) => p.status === 'replied' || p.status === 'interested').sort((a, b) => String(b.replied_at).localeCompare(String(a.replied_at))),
    noemail: all.filter((p) => p.status === 'no_email'),
    closed: all.filter((p) => ['skipped', 'not_interested', 'do_not_contact', 'bounced', 'client'].includes(p.status)),
  };
  const contacted = all.filter((p) => p.sent_at).length;
  const answered = all.filter((p) => p.replied_at).length;
  const plan = searchPlan(s);
  const monthly = s.finder_pages_per_night * PRICE_PER_SEARCH_PAGE * 30;
  const running = (runsRes.data ?? []).some((r: any) => r.status === 'RUNNING' || r.status === 'READY');

  const kpis = [
    { label: 'Ready to send', value: String(groups.ready.length), hint: 'First emails written' },
    { label: 'Sent today', value: `${used} / ${s.daily_limit}`, hint: 'Last 24 hours, your limit' },
    { label: 'Follow-ups due', value: String(groups.followups.length), hint: `No reply after ${s.followup_days} days` },
    { label: 'Replies', value: String(answered), hint: contacted ? `${Math.round((answered / contacted) * 100)}% of ${contacted} emailed` : 'Nobody emailed yet' },
    { label: 'Agencies found', value: String(all.length + pending), hint: `${pending} still to check` },
  ];

  return (
    <>
      <PageHead title="Outreach" sub="Agencies that sell to Shopify brands, each with an email ready. Review, tick, and send from your own email.">
        <InboxStatus lastCheck={s.last_inbox_check} ready={gmailReady} />
      </PageHead>
      {!s.postal_address?.trim() && (
        <div className="card card-body" style={{ marginBottom: 16, borderColor: 'var(--accent)', background: 'var(--accent-soft)' }}>
          <b>Add your postal address before sending.</b> US law (CAN-SPAM) requires a real postal address in every sales email, so sending and sample follow-ups are paused until it is set.
          {' '}Add it under <a href="/admin/outreach#settings">Outreach settings</a>. Any address where you receive mail works, including a PO box or virtual mailbox.
        </div>
      )}

      {!gmailReady && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-head">
            <div className="icon-box"><IconMail /></div>
            <div><h2>Your sending email</h2><div className="sub">Add the email Daure should send from. Replies come back to that inbox, and Daure reads them to see who answered.</div></div>
          </div>
          <div className="card-body"><MailboxForm providers={providerList} replacing={false} /></div>
        </div>
      )}
      <div className="kpis" style={{ marginBottom: 16 }}>
        {kpis.map((k) => (
          <div key={k.label} className="card kpi">
            <div className="label">{k.label}</div>
            <div className="value">{k.value}</div>
            <div className="hint">{k.hint}</div>
          </div>
        ))}
      </div>

      <div className="stack">
        <CrawlRunner pending={pending} />

        <nav className="tabs" aria-label="Outreach lists">
          {TABS.map((t) => (
            <Link key={t.key} href={`/admin/outreach?tab=${t.key}`} className={`tab${tab === t.key ? ' active' : ''}`} aria-current={tab === t.key ? 'page' : undefined}>
              {t.label}<span className="tab-count">{groups[t.key].length}</span>
            </Link>
          ))}
        </nav>

        {tab === 'ready' && (groups.ready.length ? (
          <>
            <div className="row small muted">
              Numbers in the emails come from stores found in the last 30 days{stats.length ? ` (${stats.map((n) => `${n.niche}: ${n.total}`).join(', ')})` : ', and none were found yet, so the emails leave numbers out'}.
              <form action={redraftAll}><SubmitButton className="ghost sm" pending="Rewriting..."><IconRefresh />Rewrite all with latest numbers</SubmitButton></form>
            </div>
            <SendQueue items={groups.ready.map(toItem)} kind="first" left={left} gmailReady={gmailReady} gmailUser={fromEmail} />
          </>
        ) : <Empty text={pending ? 'Agencies are waiting to be checked. Click "Check them now" above.' : 'No agencies ready yet. Click "Find agencies now" below, or add one by hand.'} />)}

        {tab === 'followups' && (groups.followups.length
          ? <SendQueue items={groups.followups.map(toItem)} kind="followup" left={left} gmailReady={gmailReady} gmailUser={fromEmail} />
          : <Empty text={`Nothing due. Agencies that haven't replied ${s.followup_days} days after your first email show up here, once.`} />)}

        {tab === 'waiting' && (
          <div className="card"><div className="table-wrap"><table>
            <thead><tr><th>Agency</th><th>Email</th><th>First email</th><th>Next step</th></tr></thead>
            <tbody>
              {groups.waiting.map((p) => (
                <tr key={p.id}>
                  <td><div className="cell-title">{p.company || p.domain}</div><div className="cell-sub">{p.domain}</div></td>
                  <td className="text-2">{p.email}</td>
                  <td className="nowrap">{formatDay(p.sent_at)}</td>
                  <td className="small text-2">{p.status === 'followed_up' ? `Follow-up sent ${formatDay(p.followed_up_at)}. No more emails unless they reply.` : `Follow-up due ${formatDay(new Date(Date.parse(p.sent_at) + s.followup_days * 86_400_000).toISOString())}`}</td>
                </tr>
              ))}
              {!groups.waiting.length && <tr><td colSpan={4} className="empty">Nobody waiting.</td></tr>}
            </tbody>
          </table></div></div>
        )}

        {tab === 'replies' && (groups.replies.length ? groups.replies.map((p) => (
          <div key={p.id} className="card">
            <div className="card-head">
              <div><h3>{p.company || p.domain}</h3><div className="sub">{p.email} · replied {formatDay(p.replied_at)}{p.status === 'interested' ? ' · sample sent' : ''}</div></div>
              <span className="spacer" />
              {mailbox?.provider === 'gmail' && (
                <a className="btn secondary sm" href={`https://mail.google.com/mail/u/0/#search/${encodeURIComponent(`from:${p.email} OR to:${p.email}`)}`} target="_blank" rel="noreferrer"><IconExternal />Open in Gmail</a>
              )}
            </div>
            <div className="card-body stack" style={{ gap: 12 }}>
              {p.reply_snippet && <blockquote className="reply">{p.reply_snippet}</blockquote>}
              <div className="row">
                <form action={sendSample} className="row" style={{ gap: 6 }}>
                  <input type="hidden" name="id" value={p.id} />
                  <NicheSelect stats={stats} value={p.pitch_niche} />
                  <SubmitButton className="sm" pending="Sending...">{p.status === 'interested' ? 'Send another sample' : 'Send 10 free leads'}</SubmitButton>
                </form>
                <form action={makeClient} className="row" style={{ gap: 6 }}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="niche" value={p.pitch_niche ?? ''} />
                  <select name="plan" defaultValue="starter" aria-label="Plan" style={{ height: 30, width: 'auto' }}>
                    {PLANS.map((p) => <option key={p.id} value={p.id}>{p.name} ${p.price}</option>)}
                  </select>
                  <SubmitButton className="secondary sm" pending="Adding..."><IconUsers />Make client</SubmitButton>
                </form>
                <QuickStatus id={p.id} status="not_interested" label="Not interested" />
              </div>
              <div className="small muted">The sample goes out as a reply in the same email thread. When they say yes to a plan, pick it and click Make client: they're added to Clients and get their login email straight away. Invoice them, then set them to active on Clients once paid.</div>
            </div>
          </div>
        )) : <Empty text="No replies yet. Replies are picked up from your inbox automatically." />)}

        {tab === 'noemail' && (
          <div className="card"><div className="table-wrap"><table>
            <thead><tr><th>Agency</th><th>Type</th><th>Add an email you found (contact form, LinkedIn)</th><th></th></tr></thead>
            <tbody>
              {groups.noemail.map((p) => (
                <tr key={p.id}>
                  <td><div className="cell-title">{p.company || p.domain}</div><a className="ext small" href={p.website || `https://${p.domain}`} target="_blank" rel="noreferrer">{p.domain}<IconExternal /></a></td>
                  <td className="text-2 nowrap">{TYPE_LABEL[(p.agency_type as AgencyType) ?? 'other']}</td>
                  <td>
                    <form action={saveEmail} className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                      <input type="hidden" name="id" value={p.id} />
                      <input name="email" type="email" placeholder="name@agency.com" required style={{ height: 30, minWidth: 180 }} />
                      <SubmitButton className="secondary sm" pending="Saving...">Save</SubmitButton>
                    </form>
                  </td>
                  <td className="num"><QuickStatus id={p.id} status="skipped" label="Skip" reason="Skipped by hand" /></td>
                </tr>
              ))}
              {!groups.noemail.length && <tr><td colSpan={4} className="empty">None.</td></tr>}
            </tbody>
          </table></div></div>
        )}

        {tab === 'closed' && (
          <div className="card"><div className="table-wrap"><table>
            <thead><tr><th>Agency</th><th>Status</th><th>Why</th><th></th></tr></thead>
            <tbody>
              {groups.closed.slice(0, 300).map((p) => (
                <tr key={p.id}>
                  <td><div className="cell-title">{p.company || p.domain}</div><a className="ext small" href={p.website || `https://${p.domain}`} target="_blank" rel="noreferrer">{p.domain}<IconExternal /></a></td>
                  <td className="nowrap"><span className={`status ${p.status === 'client' ? 'ok' : p.status === 'bounced' || p.status === 'do_not_contact' ? 'bad' : 'idle'}`}>{CLOSED_LABEL[p.status]}</span></td>
                  <td className="small text-2">{p.reply_snippet ? `"${p.reply_snippet.slice(0, 140)}"` : p.skip_reason ?? ''}</td>
                  <td className="num">{['skipped', 'bounced'].includes(p.status) && <QuickStatus id={p.id} status="restore" label="Restore" />}</td>
                </tr>
              ))}
              {!groups.closed.length && <tr><td colSpan={4} className="empty">None.</td></tr>}
            </tbody>
          </table></div></div>
        )}

        <div className="cols-2">
          <div className="card">
            <div className="card-head">
              <div className="icon-box"><IconSearch /></div>
              <div><h2>Agency finder</h2><div className="sub">Searches Google for small agencies, then checks each website for a public email.</div></div>
              <span className="spacer" />
              <form action={findNow}><SubmitButton pending="Starting..." className={running ? 'secondary' : undefined}><IconPlay />Find agencies now</SubmitButton></form>
            </div>
            <div className="card-body stack" style={{ gap: 8 }}>
              <div className="row small">
                <span className={`status ${s.finder_enabled ? 'ok' : 'idle'}`}>{s.finder_enabled ? 'Runs every night' : 'Nightly run off'}</span>
                <span className="text-2">{s.finder_pages_per_night} Google pages per run, about {money(s.finder_pages_per_night * PRICE_PER_SEARCH_PAGE)} each ({money(monthly)} a month if nightly)</span>
              </div>
              <div className="small text-2">Searches done: {Math.min(s.query_cursor, plan.length)} of {plan.length}. {s.query_cursor >= plan.length ? 'All done. Add new search phrases in settings to keep finding agencies.' : ''}</div>
              {!process.env.APIFY_TOKEN && <div className="notice error">APIFY_TOKEN is not set, so searches cannot start.</div>}
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Started</th><th>Status</th><th className="num">New agencies</th><th className="num">Cost</th></tr></thead>
                <tbody>
                  {(runsRes.data ?? []).map((r: any) => (
                    <tr key={r.id}>
                      <td className="nowrap">{formatDateTime(r.started_at)}</td>
                      <td><span className={`status ${RUN_CLASS[r.status] ?? 'idle'}`}>{String(r.status).toLowerCase()}</span></td>
                      <td className="num">{r.result_count ?? 0}</td>
                      <td className="num">{money(Number(r.cost_usd ?? 0))}</td>
                    </tr>
                  ))}
                  {!runsRes.data?.length && <tr><td colSpan={4} className="empty">No searches yet.</td></tr>}
                </tbody>
              </table>
            </div>
            {running && <div className="card-foot">A search is running. New agencies appear here in a few minutes; refresh the page.</div>}
          </div>

          <div className="stack">
            <div className="card">
              <div className="card-head"><div><h2>Add an agency yourself</h2><div className="sub">Found one on LinkedIn or Clutch? Paste the website. Daure checks it and writes the email.</div></div></div>
              <div className="card-body">
                <form action={addByHand} className="stack" style={{ gap: 10 }}>
                  <div><label className="field">Website</label><input name="website" required placeholder="agencyname.com" /></div>
                  <div><label className="field">Email (optional, if you already have it)</label><input name="email" type="email" placeholder="name@agencyname.com" /></div>
                  <div><SubmitButton pending="Checking the website...">Add agency</SubmitButton></div>
                </form>
              </div>
            </div>
            <div className="card">
              <div className="card-head">
                <div className="icon-box"><IconMail /></div>
                <div><h2>Your sending email</h2><div className="sub">{mailbox ? `Sending from ${mailbox.email}${mailbox.verifiedAt ? `, connected ${formatDay(mailbox.verifiedAt)}` : ''}. Sent emails show in that inbox's Sent folder.` : 'Not connected yet (see the box at the top).'}</div></div>
              </div>
              {mailbox && (
                <div className="card-body stack" style={{ gap: 12 }}>
                  <div className="row">
                    <form action={sendTest}><SubmitButton className="secondary sm" pending="Sending..."><IconMail />Send a test email to myself</SubmitButton></form>
                    {!mailbox.fromEnv && <form action={disconnectMailbox}><SubmitButton className="ghost sm" pending="Removing...">Disconnect</SubmitButton></form>}
                  </div>
                  <details>
                    <summary className="small" style={{ cursor: 'pointer', color: 'var(--accent-strong)', fontWeight: 600 }}>Use a different email</summary>
                    <div style={{ marginTop: 12 }}><MailboxForm providers={providerList} replacing /></div>
                  </details>
                </div>
              )}
            </div>          </div>
        </div>

        <details className="card" id="settings" open={!s.postal_address?.trim()}>
          <summary className="card-head" style={{ cursor: 'pointer', borderBottom: 0 }}><h2>Outreach settings</h2></summary>
          <div className="card-body" style={{ borderTop: '1px solid var(--border)' }}>
            <form action={saveSettings} className="stack" style={{ gap: 14 }}>
              <div className="form-grid">
                <div><label className="field">Your name (shown as the sender)</label><input name="sender_name" defaultValue={s.sender_name} /></div>
                <div><label className="field">Emails per day (max 50)</label><input name="daily_limit" type="number" min={1} max={50} defaultValue={s.daily_limit} /></div>
                <div><label className="field">Follow up after (days)</label><input name="followup_days" type="number" min={2} max={14} defaultValue={s.followup_days} /></div>
                <div><label className="field">Google pages per search run</label><input name="finder_pages_per_night" type="number" min={2} max={20} defaultValue={s.finder_pages_per_night} /></div>
              </div>
              <label className="check"><input type="checkbox" name="finder_enabled" defaultChecked={s.finder_enabled} />Find new agencies every night (uses Apify credit, about {money(monthly)} a month)</label>
              <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
                <div><label className="field">Sign-off (end of every email)</label><textarea className="plain" name="signoff" rows={3} defaultValue={s.signoff} /></div>
                <div><label className="field">Business postal address (required: US law needs one in every sales email)</label><textarea className="plain" name="postal_address" rows={3} defaultValue={s.postal_address ?? ''} /></div>
              </div>
              <div className="form-grid" style={{ gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 1fr)' }}>
                <div><label className="field">Google searches, one per line</label><textarea className="plain" name="queries" rows={10} defaultValue={s.queries.join('\n')} /></div>
                <div><label className="field">Countries (2-letter codes, one per line)</label><textarea className="plain" name="countries" rows={10} defaultValue={s.countries.join('\n')} /></div>
              </div>
              <div className="small muted">Changing the searches or countries starts them again from the top. Saving also rewrites the emails that haven&apos;t been sent.</div>
              <div><SubmitButton pending="Saving...">Save settings</SubmitButton></div>
            </form>
          </div>
        </details>
      </div>
    </>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="card"><div className="empty">{text}</div></div>;
}

function QuickStatus({ id, status, label, reason }: { id: string; status: string; label: string; reason?: string }) {
  return (
    <form action={setStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      {reason && <input type="hidden" name="reason" value={reason} />}
      <SubmitButton className="ghost sm" pending="Saving...">{label}</SubmitButton>
    </form>
  );
}

function NicheSelect({ stats, value }: { stats: { niche: string; total: number }[]; value: string | null }) {
  const names = [...new Set([...(value ? [value] : []), ...stats.map((n) => n.niche)])];
  if (!names.length) return <input name="niche" placeholder="niche" defaultValue={value ?? ''} style={{ height: 30, width: 130 }} />;
  return (
    <select name="niche" defaultValue={value ?? names[0]} style={{ height: 30, width: 'auto' }} aria-label="Niche for the sample">
      {names.map((n) => <option key={n} value={n}>{n}{stats.find((st) => st.niche === n) ? ` (${stats.find((st) => st.niche === n)!.total})` : ''}</option>)}
    </select>
  );
}
