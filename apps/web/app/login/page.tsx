'use client';

import { createBrowserClient } from '@supabase/ssr';
import { useState } from 'react';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      setStatus('error');
      setError('Supabase is not configured yet (see .env.example).');
      return;
    }
    setStatus('sending');
    const supabase = createBrowserClient(url, key);
    const next = new URLSearchParams(window.location.search).get('next') ?? '/dashboard';
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`, shouldCreateUser: true },
    });
    if (error) {
      setStatus('error');
      setError(error.message);
    } else setStatus('sent');
  }

  return (
    <main className="wrap" style={{ maxWidth: 420 }}>
      <div className="card" style={{ marginTop: 64 }}>
        <h1>Log in</h1>
        {status === 'sent' ? (
          <p>Check your inbox. We sent a login link to <b>{email}</b>.</p>
        ) : (
          <form onSubmit={send}>
            <label htmlFor="email">Email</label>
            <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: '100%', marginBottom: 12 }} />
            <button disabled={status === 'sending'} style={{ width: '100%' }}>{status === 'sending' ? 'Sending…' : 'Email me a login link'}</button>
          </form>
        )}
        {status === 'error' && <p className="notice">{error}</p>}
      </div>
    </main>
  );
}
