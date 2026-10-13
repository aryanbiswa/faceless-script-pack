import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase';
import { logJob } from '@/lib/log';
import { createClientAndInvite } from '@/lib/invite';
import { paddleCustomerEmail, planForPrice, verifyPaddleSignature } from '@/lib/paddle';

// Paddle notifications. A new subscription creates the client (or upgrades a trial) and emails the portal login;
// later changes keep plan and status in sync; each completed payment becomes a revenue event.
const STATUS_MAP: Record<string, string> = {
  active: 'active',
  trialing: 'trial',
  past_due: 'active', // Paddle is retrying the card; keep delivering for now
  paused: 'paused',
  canceled: 'cancelled',
};

export async function POST(request: NextRequest) {
  const secret = process.env.PADDLE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: 'not configured' }, { status: 503 });
  const raw = await request.text();
  if (!verifyPaddleSignature(raw, request.headers.get('paddle-signature'), secret)) {
    return NextResponse.json({ error: 'bad signature' }, { status: 401 });
  }

  const event = JSON.parse(raw);
  const type: string = event?.event_type ?? '';
  const d = event?.data ?? {};
  const custom = d.custom_data ?? {};
  const db = createAdminClient();

  // Who paid: our own client id from the portal checkout, else the email Paddle has for the customer.
  const email = (custom.email ? String(custom.email).toLowerCase() : null) ?? (await paddleCustomerEmail(d.customer_id));
  let { data: client } = custom.client_id
    ? await db.from('clients').select('id, email, status').eq('id', custom.client_id).maybeSingle()
    : await db.from('clients').select('id, email, status').eq('paddle_customer_id', d.customer_id ?? '').maybeSingle();
  if (!client && email) ({ data: client } = await db.from('clients').select('id, email, status').eq('email', email).maybeSingle());

  if (type.startsWith('subscription.')) {
    const plan = planForPrice(d.items?.[0]?.price?.id);
    if (!client && email && (type === 'subscription.created' || type === 'subscription.activated')) {
      // Paid straight from the website: set them up and send the login.
      const res = await createClientAndInvite(db, { email, plan: plan ?? 'starter', niche: custom.niche ?? null, notes: `Subscribed through Paddle on ${new Date().toISOString().slice(0, 10)}.` });
      if (!res.ok) await logJob(db, 'billing', `Could not create client ${email}: ${res.error}`, 'error');
      ({ data: client } = await db.from('clients').select('id, email, status').eq('email', email).maybeSingle());
    }
    if (client) {
      const update: Record<string, unknown> = { paddle_subscription_id: d.id ?? null, paddle_customer_id: d.customer_id ?? null };
      if (plan) update.plan = plan;
      const status = STATUS_MAP[String(d.status)];
      if (status) update.status = status;
      await db.from('clients').update(update).eq('id', client.id);
      await logJob(db, 'billing', `${type}: ${client.email}, status ${update.status ?? 'unchanged'}, plan ${plan ?? 'unchanged'}`);
    } else {
      await logJob(db, 'billing', `${type} for unknown customer ${d.customer_id}`, 'warn');
    }
  }

  if (type === 'transaction.completed') {
    const total = Number(d.details?.totals?.grand_total ?? 0) / 100;
    if (total > 0) {
      await db.from('revenue_events').upsert(
        { source: 'paddle', amount_usd: total, client_id: client?.id ?? null, external_id: `paddle:${d.id}` },
        { onConflict: 'external_id', ignoreDuplicates: true },
      );
      await logJob(db, 'billing', `Payment ${d.currency_code ?? 'USD'} ${total.toFixed(2)} from ${client?.email ?? email ?? d.customer_id}`);
    }
  }
  return NextResponse.json({ ok: true });
}
