'use client';

import { useState } from 'react';

declare global {
  interface Window { Paddle?: any }
}

let loading: Promise<any> | null = null;

/** Load Paddle.js once and initialise it with the public client token. */
function loadPaddle(): Promise<any> {
  if (window.Paddle?.Initialized) return Promise.resolve(window.Paddle);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    s.onload = () => {
      const P = window.Paddle;
      if (process.env.NEXT_PUBLIC_PADDLE_ENV !== 'production') P.Environment.set('sandbox');
      P.Initialize({ token: process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN });
      resolve(P);
    };
    s.onerror = () => { loading = null; reject(new Error('Could not load the payment form. Check your connection and try again.')); };
    document.head.appendChild(s);
  });
  return loading;
}

interface Props {
  priceId: string;
  label: string;
  className?: string;
  /** Homepage: ask which niche before paying, so the first scan has something to look for. */
  askNiche?: boolean;
  email?: string;
  clientId?: string;
}

export default function CheckoutButton({ priceId, label, className, askNiche, email, clientId }: Props) {
  const [open, setOpen] = useState(false);
  const [niche, setNiche] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function pay() {
    setError('');
    setBusy(true);
    try {
      const P = await loadPaddle();
      P.Checkout.open({
        items: [{ priceId, quantity: 1 }],
        ...(email ? { customer: { email } } : {}),
        customData: { ...(clientId ? { client_id: clientId } : {}), ...(niche.trim() ? { niche: niche.trim().toLowerCase().slice(0, 60) } : {}) },
        settings: { displayMode: 'overlay', theme: 'light', successUrl: `${window.location.origin}/thanks` },
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (askNiche && !open) {
    return <button type="button" className={className} onClick={() => setOpen(true)}>{label}</button>;
  }
  if (askNiche) {
    return (
      <form className="stack" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); if (niche.trim()) pay(); }}>
        <label className="field" htmlFor={`niche-${priceId}`}>Your first niche</label>
        <input id={`niche-${priceId}`} value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="e.g. skincare" required autoFocus maxLength={60} />
        <button type="submit" className={className} disabled={busy}>{busy ? 'Opening...' : 'Continue to payment'}</button>
        {error && <div className="small" style={{ color: 'var(--red)' }}>{error}</div>}
      </form>
    );
  }
  return (
    <>
      <button type="button" className={className} onClick={pay} disabled={busy}>{busy ? 'Opening...' : label}</button>
      {error && <div className="small" style={{ color: 'var(--red)' }}>{error}</div>}
    </>
  );
}
