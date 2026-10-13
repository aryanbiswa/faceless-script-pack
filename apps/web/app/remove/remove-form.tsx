'use client';

import { useState } from 'react';

export default function RemoveForm() {
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setState('sending');
    const res = await fetch('/api/remove', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ site: form.get('site'), email: form.get('email'), note: form.get('note'), website_url: form.get('website_url') }),
    }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    if (res?.ok) {
      setState('done');
      setMessage(`Done. ${data?.domain ?? 'Your business'} has been removed and will not be collected again.`);
    } else {
      setState('error');
      setMessage(data?.error ?? 'Something went wrong. Please email us instead.');
    }
  }

  if (state === 'done') return <p style={{ margin: 0 }}><b>{message}</b></p>;
  return (
    <form onSubmit={submit} className="stack" style={{ gap: 12 }}>
      <div>
        <label className="field" htmlFor="rm-site">Your website</label>
        <input id="rm-site" name="site" required placeholder="yourbrand.com" maxLength={200} />
      </div>
      <div>
        <label className="field" htmlFor="rm-email">Email at that business (optional, for a confirmation)</label>
        <input id="rm-email" name="email" type="email" placeholder="you@yourbrand.com" maxLength={200} autoComplete="email" />
      </div>
      <div>
        <label className="field" htmlFor="rm-note">Anything else (optional)</label>
        <input id="rm-note" name="note" maxLength={500} />
      </div>
      <input name="website_url" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />
      <div><button type="submit" disabled={state === 'sending'}>{state === 'sending' ? 'Removing...' : 'Remove my business'}</button></div>
      {state === 'error' && <div className="small" style={{ color: 'var(--red)' }}>{message}</div>}
    </form>
  );
}
