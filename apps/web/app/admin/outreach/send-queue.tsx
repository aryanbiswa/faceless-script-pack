'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { IconExternal, IconMail } from '@/components/icons';
import { prepareFollowups, sendOne, setStatus } from './actions';

export interface QueueItem {
  id: string;
  company: string;
  domain: string;
  website: string;
  email: string;
  subject: string;
  body: string;
  typeLabel: string;
  country: string | null;
  contactName: string | null;
  description: string | null;
  source: string | null;
  sentOn?: string | null;
}

type RowState = 'idle' | 'sending' | 'sent' | 'failed' | 'skipped';

// Short random pause between emails so a batch reads like a person sending, not a blast.
const pause = () => 8000 + Math.floor(Math.random() * 12000);

export default function SendQueue({ items, kind, left, gmailReady, gmailUser }: { items: QueueItem[]; kind: 'first' | 'followup'; left: number; gmailReady: boolean; gmailUser: string }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [edits, setEdits] = useState<Record<string, { email: string; subject: string; body: string }>>({});
  const [rows, setRows] = useState<Record<string, { state: RowState; note?: string }>>({});
  const [running, setRunning] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [status, setStatusText] = useState('');
  const [countdown, setCountdown] = useState(0);
  const stopRef = useRef(false);
  const [, startTransition] = useTransition();

  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), 6000);
    return () => clearTimeout(t);
  }, [confirming]);

  const open = items.filter((i) => !['sent', 'skipped'].includes(rows[i.id]?.state ?? ''));
  const value = (i: QueueItem) => edits[i.id] ?? { email: i.email, subject: i.subject, body: i.body };
  const edit = (i: QueueItem, patch: Partial<{ email: string; subject: string; body: string }>) => setEdits((e) => ({ ...e, [i.id]: { ...value(i), ...patch } }));
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const chosen = open.filter((i) => selected.has(i.id));
  const allOn = open.length > 0 && chosen.length === open.length;
  const willSend = Math.min(chosen.length, left);

  async function wait(ms: number) {
    const end = Date.now() + ms;
    while (Date.now() < end && !stopRef.current) {
      setCountdown(Math.ceil((end - Date.now()) / 1000));
      await new Promise((r) => setTimeout(r, 250));
    }
    setCountdown(0);
  }

  async function run() {
    setConfirming(false);
    setRunning(true);
    stopRef.current = false;
    const batch = chosen.slice(0, left);
    let sent = 0;
    let failed = 0;
    let stopMsg = '';
    if (kind === 'followup') {
      setStatusText('Checking your inbox for replies first...');
      const r = await prepareFollowups();
      if (!r.ok) {
        setStatusText(`Could not check your inbox for replies: ${r.error}. Nothing was sent.`);
        setRunning(false);
        return;
      }
    }
    for (let k = 0; k < batch.length; k++) {
      if (stopRef.current) break;
      const i = batch[k];
      const v = value(i);
      setRows((r) => ({ ...r, [i.id]: { state: 'sending' } }));
      setStatusText(`Sending ${k + 1} of ${batch.length}: ${i.company}`);
      const res = await sendOne({ id: i.id, kind, email: v.email, subject: v.subject, body: v.body });
      if (res.ok) {
        sent++;
        setRows((r) => ({ ...r, [i.id]: { state: 'sent' } }));
        setSelected((s) => { const n = new Set(s); n.delete(i.id); return n; });
      } else {
        failed++;
        setRows((r) => ({ ...r, [i.id]: { state: 'failed', note: res.error } }));
        if (res.stop) {
          stopMsg = res.error ?? '';
          break;
        }
      }
      if (k < batch.length - 1 && !stopRef.current) await wait(pause());
    }
    setRunning(false);
    setStatusText(`${stopRef.current ? 'Stopped. ' : ''}${sent} sent${failed ? `, ${failed} not sent (see the red notes)` : ''}.${stopMsg ? ` ${stopMsg}` : ''}`);
    router.refresh();
  }

  function quick(i: QueueItem, statusValue: string, reason: string) {
    const fd = new FormData();
    fd.set('id', i.id);
    fd.set('status', statusValue);
    fd.set('reason', reason);
    setRows((r) => ({ ...r, [i.id]: { state: 'skipped', note: reason } }));
    setSelected((s) => { const n = new Set(s); n.delete(i.id); return n; });
    startTransition(() => setStatus(fd));
  }

  if (!items.length) return null;

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="card queue-bar">
        <label className="check"><input type="checkbox" checked={allOn} disabled={running} onChange={() => setSelected(allOn ? new Set() : new Set(open.map((i) => i.id)))} />Select all ({open.length})</label>
        <span className="small muted">{left} of today&apos;s emails left</span>
        <span className="spacer" />
        {running ? (
          <>
            <span className="small text-2">{status}{countdown ? `. Next in ${countdown}s` : ''}</span>
            <button className="secondary sm" type="button" onClick={() => { stopRef.current = true; }}>Stop</button>
          </>
        ) : confirming ? (
          <button type="button" onClick={run}><IconMail />Confirm: send {willSend} from {gmailUser}</button>
        ) : (
          <>
            {status && <span className="small text-2">{status}</span>}
            <button type="button" disabled={!gmailReady || !willSend} onClick={() => setConfirming(true)} title={!gmailReady ? 'Add your sending email first (box at the top)' : undefined}>
              <IconMail />Send {willSend || ''} {kind === 'followup' ? 'follow-up' : 'email'}{willSend === 1 ? '' : 's'}
            </button>
          </>
        )}
      </div>
      {chosen.length > left && !running && <div className="notice">You selected {chosen.length}, but only {left} more can go out today. The first {left} will be sent; the rest stay here.</div>}
      {running && <div className="small muted">Keep this tab open while it sends. Emails go out one at a time, a few seconds apart.</div>}

      {items.map((i) => {
        const v = value(i);
        const row = rows[i.id];
        const done = row?.state === 'sent' || row?.state === 'skipped';
        return (
          <div key={i.id} className={`card prospect${done ? ' done' : ''}`}>
            <div className="prospect-head">
              <input type="checkbox" aria-label={`Select ${i.company}`} checked={selected.has(i.id)} disabled={running || done} onChange={() => toggle(i.id)} />
              <div style={{ minWidth: 0 }}>
                <div className="cell-title">{i.company}</div>
                <div className="cell-sub">
                  <a className="ext" href={i.website} target="_blank" rel="noreferrer">{i.domain}<IconExternal /></a>
                  {' · '}{i.typeLabel}{i.country ? ` · ${i.country.toUpperCase()}` : ''}{i.contactName ? ` · ${i.contactName}` : ''}{i.sentOn ? ` · first email ${i.sentOn}` : ''}
                </div>
              </div>
              <span className="spacer" />
              {row?.state === 'sent' && <span className="status ok">Sent</span>}
              {row?.state === 'sending' && <span className="status warn">Sending</span>}
              {row?.state === 'skipped' && <span className="status idle">{row.note}</span>}
              {!done && !running && (
                <div className="row" style={{ gap: 6 }}>
                  <button type="button" className="ghost sm" onClick={() => quick(i, 'skipped', 'Skipped by hand')}>Skip</button>
                  <button type="button" className="ghost sm" onClick={() => quick(i, 'do_not_contact', 'Never contact')}>Never contact</button>
                </div>
              )}
            </div>
            {row?.state === 'failed' && <div className="notice error" style={{ margin: '0 16px 12px' }}>{row.note}</div>}
            {!done && (
              <div className="prospect-body">
                {i.description && <div className="small muted" style={{ marginBottom: 10 }}>{i.description}</div>}
                <div className="form-grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 2fr)', gap: 10 }}>
                  <div><label className="field">To</label><input value={v.email} disabled={running} onChange={(e) => edit(i, { email: e.target.value })} /></div>
                  <div><label className="field">Subject</label><input value={v.subject} disabled={running} onChange={(e) => edit(i, { subject: e.target.value })} /></div>
                </div>
                <label className="field" style={{ marginTop: 10 }}>Message</label>
                <textarea className="plain" rows={kind === 'first' ? 13 : 7} value={v.body} disabled={running} onChange={(e) => edit(i, { body: e.target.value })} />
                {kind === 'followup' && <div className="small muted" style={{ marginTop: 6 }}>Goes out as a reply in the same email thread, with your first email quoted below it.</div>}
                {i.source && kind === 'first' && <div className="small muted" style={{ marginTop: 6 }}>Found by searching &quot;{i.source}&quot;</div>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
