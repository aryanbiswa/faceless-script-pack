import { requireClient } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function checkoutUrl(base: string | undefined, email: string, clientId: string) {
  if (!base) return null;
  const u = new URL(base);
  u.searchParams.set('checkout[email]', email);
  u.searchParams.set('checkout[custom][client_id]', clientId);
  return u.toString();
}

export default async function AccountPage() {
  const { client, viewer } = await requireClient();
  if (!client) return <div className="card"><p>No subscription linked to {viewer.email} yet.</p></div>;

  const starter = checkoutUrl(process.env.LEMON_CHECKOUT_STARTER_URL, client.email, client.id);
  const pro = checkoutUrl(process.env.LEMON_CHECKOUT_PRO_URL, client.email, client.id);

  return (
    <>
      <h1>Account & billing</h1>
      <div className="card">
        <p><b>{client.company || client.name || client.email}</b></p>
        <p>Plan: <span className="badge">{client.plan}</span> · Status: <span className={`badge ${client.status}`}>{client.status}</span></p>
        <p className="muted">Niches: {(client.niche_config?.keywords ?? []).join(', ') || 'all'} · Digest: Mondays, {client.timezone}</p>
        <p className="muted">To change niches, just reply to any Monday email.</p>
      </div>
      <div className="grid">
        <div className="card">
          <h3>Starter — $49/mo</h3>
          <p className="muted">1 niche · ~250 brands/month</p>
          {starter ? <a className="btn" href={starter}>{client.plan === 'starter' && client.status === 'active' ? 'Manage' : 'Subscribe'}</a> : <p className="muted">Checkout not set up yet.</p>}
        </div>
        <div className="card">
          <h3>Pro — $129/mo</h3>
          <p className="muted">3 niches · ~1,000 brands/month · AI openers</p>
          {pro ? <a className="btn" href={pro}>{client.plan === 'pro' && client.status === 'active' ? 'Manage' : 'Upgrade'}</a> : <p className="muted">Checkout not set up yet.</p>}
        </div>
      </div>
    </>
  );
}
