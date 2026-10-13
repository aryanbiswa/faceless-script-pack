import crypto from 'node:crypto';
import { PLANS, type PlanId } from './plans';

// Paddle Billing. Paddle is the merchant of record: it charges the card, handles sales tax/VAT and pays out to
// the Indian bank account. Set in Vercel env:
//   NEXT_PUBLIC_PADDLE_ENV            sandbox | production
//   NEXT_PUBLIC_PADDLE_CLIENT_TOKEN   client-side token (test_... or live_...), safe to expose
//   NEXT_PUBLIC_PADDLE_PRICE_STARTER / _PRO / _AGENCY   price ids (pri_...) from the Paddle catalog
//   PADDLE_API_KEY                    server API key (secret)
//   PADDLE_WEBHOOK_SECRET             notification destination secret (secret)
//   NEXT_PUBLIC_PADDLE_CHECKOUT       'on' once Paddle has approved daure.in (shows the pay buttons)

export const paddleEnv = () => (process.env.NEXT_PUBLIC_PADDLE_ENV === 'production' ? 'production' : 'sandbox');
const apiBase = () => (paddleEnv() === 'production' ? 'https://api.paddle.com' : 'https://sandbox-api.paddle.com');

/** Price id per plan. NEXT_PUBLIC_ so the checkout button can read them in the browser. */
export const PRICE_IDS: Record<PlanId, string | undefined> = {
  starter: process.env.NEXT_PUBLIC_PADDLE_PRICE_STARTER,
  pro: process.env.NEXT_PUBLIC_PADDLE_PRICE_PRO,
  agency: process.env.NEXT_PUBLIC_PADDLE_PRICE_AGENCY,
};

// NEXT_PUBLIC_PADDLE_CHECKOUT=on is flipped once Paddle has approved the domain; before that a checkout would fail.
export const checkoutReady = () =>
  process.env.NEXT_PUBLIC_PADDLE_CHECKOUT === 'on' && !!process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN && PLANS.every((p) => !!PRICE_IDS[p.id]);

export const planForPrice = (priceId: string | undefined): PlanId | undefined =>
  (Object.entries(PRICE_IDS).find(([, id]) => id && id === priceId)?.[0] as PlanId | undefined);

/** Paddle-Signature: "ts=1671552777;h1=<hex>", signed over `${ts}:${rawBody}`. Rejects anything older than 5 minutes. */
export function verifyPaddleSignature(raw: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(';').map((p) => p.split('=') as [string, string]));
  const ts = Number(parts.ts);
  if (!ts || !parts.h1 || Math.abs(Date.now() / 1000 - ts) > 300) return false;
  const digest = crypto.createHmac('sha256', secret).update(`${parts.ts}:${raw}`).digest('hex');
  return digest.length === parts.h1.length && crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(parts.h1));
}

/** The buyer's email (Paddle events only carry the customer id). */
export async function paddleCustomerEmail(customerId: string): Promise<string | null> {
  const key = process.env.PADDLE_API_KEY;
  if (!key || !customerId) return null;
  const res = await fetch(`${apiBase()}/customers/${encodeURIComponent(customerId)}`, { headers: { Authorization: `Bearer ${key}` } });
  if (!res.ok) return null;
  const body: any = await res.json();
  return body?.data?.email ? String(body.data.email).toLowerCase() : null;
}

/** Paddle's customer portal link (cancel, update card, invoices) for an existing customer. */
export async function paddlePortalUrl(customerId: string, subscriptionId?: string | null): Promise<string | null> {
  const key = process.env.PADDLE_API_KEY;
  if (!key || !customerId) return null;
  const res = await fetch(`${apiBase()}/customers/${encodeURIComponent(customerId)}/portal-sessions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(subscriptionId ? { subscription_ids: [subscriptionId] } : {}),
  });
  if (!res.ok) return null;
  const body: any = await res.json();
  return body?.data?.urls?.general?.overview ?? null;
}
