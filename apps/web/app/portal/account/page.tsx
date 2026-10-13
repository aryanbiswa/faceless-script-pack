import { PageHead } from '@/components/shell';
import { IconCheck } from '@/components/icons';
import { contactEmail } from '@/components/site';
import { requireClient } from '@/lib/auth';
import { formatDay } from '@/lib/format';
import { PLANS, planOf } from '@/lib/plans';
import { PRICE_IDS, checkoutReady, paddlePortalUrl } from '@/lib/paddle';
import CheckoutButton from '@/components/checkout-button';

export const dynamic = 'force-dynamic';

const STATUS_TEXT: Record<string, { cls: string; text: string }> = {
  trial: { cls: 'accent', text: 'Trial' },
  active: { cls: 'ok', text: 'Active' },
  paused: { cls: 'info', text: 'Paused' },
  cancelled: { cls: 'idle', text: 'Cancelled' },
};


export default async function AccountPage() {
  const { client, viewer } = await requireClient();
  if (!client) {
    return (
      <>
        <PageHead title="Plan and billing" />
        <div className="card card-body">No subscription is linked to {viewer.email} yet.</div>
      </>
    );
  }
  const email = contactEmail();
  const status = STATUS_TEXT[client.status] ?? { cls: 'idle', text: client.status };
  const mail = (subject: string) => (email ? `mailto:${email}?subject=${encodeURIComponent(subject)}` : undefined);
  // Not paying yet: each plan card gets a pay button. Paying: Paddle's own page for card, invoices and cancelling.
  const subscribed = !!client.paddle_subscription_id && client.status !== 'cancelled';
  const canPay = checkoutReady() && !subscribed;
  const manageUrl = subscribed && client.paddle_customer_id ? await paddlePortalUrl(client.paddle_customer_id, client.paddle_subscription_id) : null;

  return (
    <>
      <PageHead title="Plan and billing" />
      <div className="stack">
        <div className="card">
          <div className="card-head"><h2>Your subscription</h2></div>
          <div className="card-body">
            <div className="form-grid">
              <div><div className="small muted">Company</div><div className="cell-title">{client.company || client.name || client.email}</div></div>
              <div><div className="small muted">Plan</div><div className="cell-title">{planOf(client.plan).name}, ${planOf(client.plan).price} per month</div></div>
              <div><div className="small muted">Status</div><span className={`status ${status.cls}`}>{status.text}</span></div>
              <div><div className="small muted">Member since</div><div className="cell-title">{formatDay(client.created_at)}</div></div>
              <div><div className="small muted">Niches</div><div className="cell-title">{(client.niche_config?.keywords ?? []).join(', ') || 'All niches'}</div></div>
              <div><div className="small muted">{planOf(client.plan).daily ? 'Daily email goes to' : 'Monday email goes to'}</div><div className="cell-title">{client.email}</div></div>
            </div>
          </div>
          <div className="card-foot">
            {manageUrl && <><a href={manageUrl} target="_blank" rel="noreferrer">Manage billing</a> (card, invoices, cancel). </>}
            To change your niches or plan, {email ? <a href={mail('Account change')}>email us</a> : 'reply to any lead email'} and we&apos;ll update it the same day.
          </div>
        </div>

        <div className="plans" style={{ marginTop: 0 }}>
          {PLANS.map((p) => {
            const current = client.plan === p.id;
            return (
              <div key={p.id} className={`card plan${current ? ' featured' : ''}`}>
                <div className="row">
                  <h3>{p.name}</h3>
                  {current && <span className="tag">Current plan</span>}
                </div>
                <div className="price">${p.price} <small>/ month</small></div>
                <p className="plan-who">{p.who}</p>
                <ul>{p.items.map((i) => <li key={i}><IconCheck />{i}</li>)}</ul>
                {canPay ? (
                  <div style={{ marginTop: 'auto' }}><CheckoutButton priceId={PRICE_IDS[p.id]!} label={current ? `Pay for ${p.name}` : `Subscribe to ${p.name}`} className={`btn${current ? '' : ' secondary'}`} email={client.email} clientId={client.id} /></div>
                ) : (
                  !current && email && <a className="btn secondary" href={mail(`Switch to ${p.name}`)}>Switch to {p.name}</a>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
