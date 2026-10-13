import Link from 'next/link';
import { PageHead } from '@/components/shell';
import SubmitButton from '@/components/submit-button';
import { IconMail, IconUsers } from '@/components/icons';
import { requireAdmin } from '@/lib/auth';
import { PLANS } from '@/lib/plans';
import { formatDay } from '@/lib/format';
import { getSettings } from '@/lib/outreach';
import { draftSampleFollowup } from '@/lib/sample-followups';
import { makeSampleClient, resendSample, saveSampleSettings, sendNextNow, setSampleStatus } from './actions';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;
export const metadata = { title: 'Samples' };

const STATUS: Record<string, { label: string; cls: string }> = {
  following_up: { label: 'Following up', cls: 'accent' },
  replied: { label: 'Replied', cls: 'ok' },
  client: { label: 'Client', cls: 'ok' },
  stopped: { label: 'Stopped', cls: 'idle' },
  unsubscribed: { label: 'Unsubscribed', cls: 'bad' },
  done: { label: 'All follow-ups sent', cls: 'idle' },
};

export default async function SamplesPage() {
  const { db } = await requireAdmin();
  const [s, { data }] = await Promise.all([
    getSettings(db),
    db.from('sample_requests').select('*').neq('status', 'merged').order('created_at', { ascending: false }).limit(500),
  ]);
  const rows = data ?? [];
  const replied = rows.filter((r) => r.status === 'replied');
  const previews = new Map<string, string>();
  for (const r of rows.filter((x) => x.status === 'following_up' && x.emailed_at).slice(0, 40)) {
    const d = await draftSampleFollowup(db, r, r.followups_sent + 1, s);
    previews.set(r.id, d.text.split('\n--\n')[0]);
  }

  const kpis = [
    { label: 'People who asked', value: rows.length, hint: 'Free sample requests' },
    { label: 'Sample emailed', value: rows.filter((r) => r.emailed_at).length, hint: 'Delivered to their inbox' },
    { label: 'Following up', value: rows.filter((r) => r.status === 'following_up').length, hint: `Every ${s.sample_followup_days} days, up to ${s.sample_followup_max} emails` },
    { label: 'Replied', value: replied.length, hint: 'Waiting for you' },
    { label: 'Became clients', value: rows.filter((r) => r.status === 'client').length, hint: 'From a free sample' },
  ];

  return (
    <>
      <PageHead title="Samples" sub="Everyone who asked for 10 free leads on the website: did they get them, what Daure sends next, and one click to make them a client." />
      {!s.postal_address?.trim() && (
        <div className="card card-body" style={{ marginBottom: 16, borderColor: 'var(--accent)', background: 'var(--accent-soft)' }}>
          <b>Add your postal address before sending.</b> US law (CAN-SPAM) requires a real postal address in every sales email, so sending and sample follow-ups are paused until it is set.
          {' '}Add it under <a href="/admin/outreach#settings">Outreach settings</a>. Any address where you receive mail works, including a PO box or virtual mailbox.
        </div>
      )}

      <div className="kpis" style={{ marginBottom: 16 }}>
        {kpis.map((k) => (
          <div key={k.label} className="card kpi"><div className="label">{k.label}</div><div className="value">{k.value}</div><div className="hint">{k.hint}</div></div>
        ))}
      </div>

      <div className="stack">
        {replied.map((r) => (
          <div key={r.id} className="card">
            <div className="card-head">
              <div><h3>{r.email} replied</h3><div className="sub">{r.niche} sample on {formatDay(r.created_at)} · replied {formatDay(r.replied_at)}</div></div>
            </div>
            <div className="card-body stack" style={{ gap: 12 }}>
              {r.reply_snippet && <blockquote className="reply">{r.reply_snippet}</blockquote>}
              <div className="row">
                <MakeClient id={r.id} />
                <form action={setSampleStatus}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="stopped" /><SubmitButton className="ghost sm" pending="Saving...">Not interested</SubmitButton></form>
              </div>
            </div>
          </div>
        ))}

        <div className="card">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Person</th><th>Sample email</th><th>Follow-ups</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const st = STATUS[r.status] ?? { label: r.status, cls: 'idle' };
                  return (
                    <tr key={r.id}>
                      <td>
                        <div className="cell-title">{r.email}</div>
                        <div className="cell-sub">{r.niche} · asked {formatDay(r.created_at)}</div>
                        {previews.has(r.id) && (
                          <details style={{ marginTop: 6 }}>
                            <summary className="small" style={{ cursor: 'pointer', color: 'var(--accent-strong)' }}>See the next email</summary>
                            <pre className="preview-mail">{previews.get(r.id)}</pre>
                          </details>
                        )}
                      </td>
                      <td className="small">
                        {r.emailed_at ? <span className="status ok">Sent {formatDay(r.emailed_at)}</span> : <span className="status bad">Not sent</span>}
                        {r.email_error && <div className="small" style={{ color: 'var(--red)', marginTop: 4, maxWidth: 260 }}>{r.email_error}</div>}
                        {!r.emailed_at && (
                          <form action={resendSample} style={{ marginTop: 6 }}><input type="hidden" name="id" value={r.id} /><SubmitButton className="secondary sm" pending="Sending..."><IconMail />Send the 10 leads</SubmitButton></form>
                        )}
                      </td>
                      <td className="small text-2 nowrap">
                        {r.followups_sent} of {s.sample_followup_max} sent
                        {r.status === 'following_up' && r.next_followup_at && <div>Next: {formatDay(r.next_followup_at)}</div>}
                        {r.last_followup_at && <div className="muted">Last: {formatDay(r.last_followup_at)}</div>}
                      </td>
                      <td><span className={`status ${st.cls}`}>{st.label}</span></td>
                      <td>
                        <div className="stack" style={{ gap: 6, alignItems: 'flex-end' }}>
                          {r.status !== 'client' && r.status !== 'unsubscribed' && <MakeClient id={r.id} />}
                          <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                            {r.status === 'following_up' && r.emailed_at && (
                              <form action={sendNextNow}><input type="hidden" name="id" value={r.id} /><SubmitButton className="ghost sm" pending="Sending...">Send next now</SubmitButton></form>
                            )}
                            {r.status === 'following_up' && (
                              <form action={setSampleStatus}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="stopped" /><SubmitButton className="ghost sm" pending="Saving...">Stop</SubmitButton></form>
                            )}
                            {['stopped', 'done', 'replied'].includes(r.status) && (
                              <form action={setSampleStatus}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="following_up" /><SubmitButton className="ghost sm" pending="Saving...">Restart follow-ups</SubmitButton></form>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!rows.length && <tr><td colSpan={5} className="empty">Nobody has asked for a sample yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="card-foot">
            Samples are emailed instantly from support@daure.in when someone fills in the form on daure.in. Follow-ups go out at 14:00 UTC (7:30 pm India time, morning in the US).
            They stop on their own when the person replies (if your sending email is connected in <Link href="/admin/outreach">Outreach</Link>), unsubscribes, or becomes a client.
          </div>
        </div>

        <details className="card">
          <summary className="card-head" style={{ cursor: 'pointer', borderBottom: 0 }}><h2>Follow-up settings</h2></summary>
          <div className="card-body" style={{ borderTop: '1px solid var(--border)' }}>
            <form action={saveSampleSettings} className="stack" style={{ gap: 14 }}>
              <label className="check"><input type="checkbox" name="enabled" defaultChecked={s.sample_followups_enabled} />Follow up automatically with people who asked for a sample</label>
              <div className="form-grid">
                <div><label className="field">Send a follow-up every (days)</label><input name="days" type="number" min={1} max={14} defaultValue={s.sample_followup_days} /></div>
                <div><label className="field">Stop after this many follow-ups (max 8)</label><input name="max" type="number" min={1} max={8} defaultValue={s.sample_followup_max} /></div>
              </div>
              <div className="small muted">
                The emails, in order: 1) did the leads help, with both plans and prices; 2) three more real brands from their niche they haven&apos;t seen; 3) which niches do your clients sell in; the last one) a short goodbye.
                Emailing someone forever gets you marked as spam, so it always stops after the number above.
              </div>
              <div><SubmitButton pending="Saving...">Save</SubmitButton></div>
            </form>
          </div>
        </details>
      </div>
    </>
  );
}

function MakeClient({ id }: { id: string }) {
  return (
    <form action={makeSampleClient} className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
      <input type="hidden" name="id" value={id} />
      <select name="plan" defaultValue="starter" aria-label="Plan" style={{ height: 30, width: 'auto' }}>
        {PLANS.map((p) => <option key={p.id} value={p.id}>{p.name} ${p.price}</option>)}
      </select>
      <SubmitButton className="sm" pending="Adding..."><IconUsers />Make client</SubmitButton>
    </form>
  );
}
