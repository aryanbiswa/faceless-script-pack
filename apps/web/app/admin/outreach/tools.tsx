'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { IconRefresh, IconSearch } from '@/components/icons';
import { checkInboxNow, crawlBatch } from './actions';

/** "N websites waiting": checks them in small batches from the browser until none are left. */
export function CrawlRunner({ pending }: { pending: number }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [note, setNote] = useState('');
  const stop = useRef(false);

  async function run() {
    setRunning(true);
    stop.current = false;
    const total = { checked: 0, ready: 0, noEmail: 0, skipped: 0 };
    let remaining = pending;
    while (remaining > 0 && !stop.current) {
      const r = await crawlBatch();
      total.checked += r.checked;
      total.ready += r.ready;
      total.noEmail += r.noEmail;
      total.skipped += r.skipped;
      remaining = r.remaining;
      setNote(`Checked ${total.checked}: ${total.ready} ready to email, ${total.noEmail} with no public email, ${total.skipped} not a fit. ${remaining} left.`);
      if (!r.checked) break;
    }
    setRunning(false);
    router.refresh();
  }

  if (!pending && !note) return null;
  return (
    <div className="notice" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <span>{note || `${pending} agency website${pending === 1 ? '' : 's'} waiting to be checked. The nightly job does this too.`}</span>
      <span className="spacer" />
      {running ? (
        <button type="button" className="secondary sm" onClick={() => { stop.current = true; }}>Stop</button>
      ) : pending > 0 ? (
        <button type="button" className="secondary sm" onClick={run}><IconSearch />Check them now</button>
      ) : null}
    </div>
  );
}

/** Checks the inbox for replies when the page opens (at most every 10 minutes), plus a manual button. */
export function InboxStatus({ lastCheck, ready }: { lastCheck: string | null; ready: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const fired = useRef(false);

  async function check() {
    setBusy(true);
    const r = await checkInboxNow();
    setBusy(false);
    setNote(r.ok ? (r.replies || r.bounces ? `${r.replies} new repl${r.replies === 1 ? 'y' : 'ies'}, ${r.bounces} bounce${r.bounces === 1 ? '' : 's'}` : 'No new replies') : `Inbox check failed: ${r.error}`);
    router.refresh();
  }

  useEffect(() => {
    if (!ready || fired.current) return;
    fired.current = true;
    if (!lastCheck || Date.now() - Date.parse(lastCheck) > 10 * 60_000) void check();
  }, [ready, lastCheck]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return null;
  const ago = lastCheck ? Math.round((Date.now() - Date.parse(lastCheck)) / 60_000) : null;
  return (
    <div className="row" style={{ gap: 8 }}>
      <span className="small muted">{busy ? 'Checking your inbox for replies...' : note || (ago == null ? 'Replies not checked yet' : `Replies checked ${ago < 1 ? 'just now' : ago < 60 ? `${ago} min ago` : `${Math.round(ago / 60)} h ago`}`)}</span>
      <button type="button" className="secondary sm" disabled={busy} onClick={check}><IconRefresh />Check replies</button>
    </div>
  );
}
