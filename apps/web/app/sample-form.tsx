'use client';

import { useState } from 'react';

export default function SampleForm() {
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [leads, setLeads] = useState<any[]>([]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState('loading');
    const form = new FormData(e.currentTarget);
    const res = await fetch('/api/sample-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: form.get('email'), niche: form.get('niche') }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setState('error');
      setMessage(data.error ?? 'Something went wrong. Try again.');
      return;
    }
    setLeads(data.leads ?? []);
    setMessage(data.message ?? '');
    setState('done');
  }

  return (
    <>
      <form onSubmit={onSubmit} className="row">
        <input name="email" type="email" required placeholder="you@agency.com" style={{ minWidth: 220 }} />
        <input name="niche" required placeholder="Niche, e.g. skincare" style={{ minWidth: 180 }} />
        <button disabled={state === 'loading'}>{state === 'loading' ? 'Finding brands…' : 'Send me 10 leads'}</button>
      </form>
      {message && <p className={state === 'error' ? 'notice' : 'muted'}>{message}</p>}
      {leads.length > 0 && (
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table>
            <thead><tr><th>Brand</th><th>Website</th><th>Meta ads</th><th>Missing</th></tr></thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.website}>
                  <td><b>{l.company}</b></td>
                  <td><a href={l.website} target="_blank" rel="noreferrer">{l.website}</a></td>
                  <td>{l.raw?.adsCount ?? '—'}</td>
                  <td>{(l.raw?.missingApps ?? []).join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">Emails and openers are in the copy we just sent to your inbox.</p>
        </div>
      )}
    </>
  );
}
