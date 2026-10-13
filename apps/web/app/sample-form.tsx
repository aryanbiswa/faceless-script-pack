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
    try {
      const res = await fetch('/api/sample-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.get('email'), niche: form.get('niche'), website_url: form.get('website_url') }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setState('error');
        setMessage(data.error ?? 'Something went wrong. Please try again.');
        return;
      }
      setLeads(data.leads ?? []);
      setMessage(data.message ?? '');
      setState('done');
    } catch {
      setState('error');
      setMessage('Could not reach the server. Please try again.');
    }
  }

  return (
    <>
      <form onSubmit={onSubmit} className="form-grid" style={{ alignItems: 'end' }}>
        <div>
          <label className="field" htmlFor="sample-email">Work email</label>
          <input id="sample-email" name="email" type="email" required placeholder="you@agency.com" autoComplete="email" />
        </div>
        <div>
          <label className="field" htmlFor="sample-niche">Niche</label>
          <input id="sample-niche" name="niche" required placeholder="skincare" maxLength={60} />
          {/* Hidden from people; bots fill it in. */}
          <input name="website_url" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />
        </div>
        <div>
          <button type="submit" disabled={state === 'loading'} style={{ width: '100%' }}>
            {state === 'loading' ? 'Finding brands...' : 'Show me 10 leads'}
          </button>
        </div>
      </form>
      {message && <div className={`notice ${state === 'error' ? 'error' : 'ok'}`} style={{ marginTop: 14 }}>{message}</div>}
      {leads.length > 0 && (
        <div className="table-wrap card" style={{ marginTop: 14 }}>
          <table>
            <thead><tr><th>Brand</th><th className="num">Ads running</th><th>Missing from store</th></tr></thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.website}>
                  <td>
                    <div className="cell-title">{l.company}</div>
                    <a className="small" href={l.website} target="_blank" rel="noreferrer">{String(l.website ?? '').replace(/^https?:\/\//, '')}</a>
                  </td>
                  <td className="num">{l.raw?.adsCount ?? 0}</td>
                  <td className="text-2">{(l.raw?.missingApps ?? []).join(', ') || 'Nothing obvious'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
