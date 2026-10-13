import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase';
import { logJob } from '@/lib/log';

// Lemon Squeezy subscription lifecycle updates client status/plan; payments become revenue_events.
// Placeholder until the payment provider is chosen (see PROGRESS.md).
const STATUS_MAP: Record<string, string> = {
  active: 'active',
  on_trial: 'trial',
  paused: 'paused',
  past_due: 'active', // still retrying payment; keep delivering for now
  unpaid: 'paused',
  cancelled: 'cancelled', // Lemon keeps access until period end; we mirror that via 'expired'
  expired: 'cancelled',
};

export async function POST(request: NextRequest) {
  const secret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
  const raw = await request.text();
  const signature = request.headers.get('x-signature') ?? '';
  if (!secret) return NextResponse.json({ error: 'not configured' }, { status: 503 });
  const digest = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  const valid = signature.length === digest.length && crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(signature));
  if (!valid) return NextResponse.json({ error: 'bad signature' }, { status: 401 });

  const event = JSON.parse(raw);
  const name: string = event?.meta?.event_name ?? '';
  const custom = event?.meta?.custom_data ?? {};
  const attrs = event?.data?.attributes ?? {};
  const db = createAdminClient();

  // Find the client: custom client_id from our checkout link, else by email.
  const email = String(attrs.user_email ?? attrs.customer_email ?? '').toLowerCase();
  let clientId: string | null = custom.client_id ?? null;
  if (!clientId && email) {
    const { data } = await db.from('clients').select('id').eq('email', email).maybeSingle();
    clientId = data?.id ?? null;
  }
  if (!clientId && email && name === 'subscription_created') {
    // Paid without being added first (e.g. straight from the landing page): create the client.
    const { data } = await db.from('clients').insert({ email, name: attrs.user_name ?? null, status: 'active' }).select('id').single();
    clientId = data?.id ?? null;
  }

  if (name.startsWith('subscription_') && name !== 'subscription_payment_success' && clientId) {
    const variant = String(attrs.variant_id ?? '');
    const plan = variant && variant === process.env.LEMON_VARIANT_AGENCY_ID ? 'agency' : variant && variant === process.env.LEMON_VARIANT_PRO_ID ? 'pro' : variant && variant === process.env.LEMON_VARIANT_STARTER_ID ? 'starter' : undefined;
    const status = STATUS_MAP[String(attrs.status)] ?? undefined;
    const update: Record<string, unknown> = { lemon_subscription_id: String(event.data?.id ?? ''), lemon_customer_id: String(attrs.customer_id ?? '') };
    if (plan) update.plan = plan;
    if (status && !(name === 'subscription_cancelled')) update.status = status; // cancelled = still paid until period end
    await db.from('clients').update(update).eq('id', clientId);
    await logJob(db, 'billing', `${name}: client ${email || clientId}, status ${update.status ?? 'unchanged'}, plan ${plan ?? 'unchanged'}`);
  }

  if (name === 'subscription_payment_success' || name === 'order_created') {
    const cents = Number(attrs.total ?? attrs.subtotal ?? 0);
    if (cents > 0) {
      await db.from('revenue_events').upsert(
        { source: 'lemon', amount_usd: cents / 100, client_id: clientId, external_id: `${name}:${event.data?.id}` },
        { onConflict: 'external_id', ignoreDuplicates: true },
      );
      await logJob(db, 'billing', `Payment $${(cents / 100).toFixed(2)} from ${email || clientId}`);
    }
  }
  return NextResponse.json({ ok: true });
}
