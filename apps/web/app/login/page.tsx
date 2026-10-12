'use client';

import { createBrowserClient } from '@supabase/ssr';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BRAND } from '@/lib/brand';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('error') === 'link') {
      setStatus('error');
      setError('That login link has expired or was already used. Request a new one below.');
    }
  }, []);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      setStatus('error');
      setError('Login is not configured yet.');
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
    <main className="auth-wrap">
      <div className="card auth-card">
        <Link href="/" className="brand" style={{ padding: '0 0 18px' }}>
          <img src="/icon.svg" alt="" width={26} height={26} />
          {BRAND}
        </Link>
        <h1 style={{ marginBottom: 6 }}>Log in</h1>
        {status === 'sent' ? (
          <div className="notice ok" style={{ marginTop: 12 }}>We sent a login link to {email}. Open it on this device to continue.</div>
        ) : (
          <>
            <p className="text-2">We&apos;ll email you a one-time login link. No password needed.</p>
            <form onSubmit={send} className="stack" style={{ gap: 12, marginTop: 14 }}>
              <div>
                <label className="field" htmlFor="email">Email</label>
                <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <button type="submit" disabled={status === 'sending'}>{status === 'sending' ? 'Sending...' : 'Email me a login link'}</button>
            </form>
          </>
        )}
        {status === 'error' && <div className="notice error" style={{ marginTop: 12 }}>{error}</div>}
      </div>
    </main>
  );
}
