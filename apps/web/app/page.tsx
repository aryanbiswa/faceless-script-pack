import SampleForm from './sample-form';
import { SiteFooter, SiteHeader } from '@/components/site';
import { IconCheck, IconGap, IconMegaphone, IconPen, IconStore } from '@/components/icons';
import { createAdminClient, isConfigured } from '@/lib/supabase';
import { formatDay, maskEmail } from '@/lib/format';
import { EVERY_PLAN, PLANS, perLead } from '@/lib/plans';
import { PRICE_IDS, checkoutReady } from '@/lib/paddle';
import CheckoutButton from '@/components/checkout-button';

export const revalidate = 3600;

async function latestLeads() {
  if (!isConfigured() || !process.env.SUPABASE_SECRET_KEY) return [];
  try {
    const db = createAdminClient();
    const { data } = await db.from('leads').select('company, website, email, keyword, raw, created_at').is('client_id', null).order('created_at', { ascending: false }).limit(60);
    // Show the brands with the most recently launched ads first.
    return (data ?? []).sort((a: any, b: any) => String(b.raw?.lastAdSeen ?? '').localeCompare(String(a.raw?.lastAdSeen ?? ''))).slice(0, 6);
  } catch {
    return [];
  }
}

export default async function Home() {
  const leads = await latestLeads();
  const payable = checkoutReady();
  const scanDate = leads.length ? formatDay(leads.map((l: any) => l.created_at).sort().at(-1)) : null;

  return (
    <>
      <SiteHeader />
      <main>
        <section className="hero container">
          <div className="eyebrow">Lead lists for agencies that sell to Shopify brands</div>
          <h1>Shopify brands paying for Meta ads right now, delivered every Monday.</h1>
          <p className="lede">
            We scan the Meta Ad Library every night, check each advertiser&apos;s store, and send you the brands worth contacting: links to their live ads,
            the marketing apps their store is missing, a contact email and a first line you can send.
          </p>
          <div className="row" style={{ marginTop: 24 }}>
            <a className="btn lg" href="#sample">Get 10 free leads</a>
            <a className="btn secondary lg" href="#pricing">See pricing</a>
          </div>

          {leads.length > 0 && (
            <div className="card" style={{ marginTop: 40 }}>
              <div className="card-head">
                <div>
                  <h2>From the latest scan</h2>
                  <div className="sub">Real rows from {scanDate}. Emails are hidden here and included in full in your list.</div>
                </div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Brand</th><th>Search term</th><th className="num">Ads running</th><th>Latest ad</th><th>Missing from store</th><th>Contact</th></tr>
                  </thead>
                  <tbody>
                    {leads.map((l: any) => (
                      <tr key={l.website}>
                        <td><div className="cell-title">{l.company}</div><div className="cell-sub">{(l.website ?? '').replace(/^https?:\/\//, '')}</div></td>
                        <td className="text-2">{l.keyword ?? ''}</td>
                        <td className="num">{l.raw?.adsCount ?? 0}</td>
                        <td className="nowrap text-2">{l.raw?.lastAdSeen ? formatDay(l.raw.lastAdSeen) : 'Not shown'}</td>
                        <td className="text-2">{(l.raw?.missingApps ?? []).slice(0, 2).join(', ') || 'Nothing obvious'}</td>
                        <td className="text-2">{l.email ? maskEmail(l.email) : l.raw?.instagram ? 'Instagram' : 'Contact form'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        <section className="section">
          <div className="container">
            <h2 className="title">What every lead includes</h2>
            <p className="intro">Each row is checked against the brand&apos;s live store before it reaches you.</p>
            <div className="features">
              <div className="card feature">
                <div className="icon-box"><IconMegaphone /></div>
                <h3>Live ad evidence</h3>
                <p>How many ads the brand is running, when the latest one launched, and a link to view them in Meta&apos;s Ad Library.</p>
              </div>
              <div className="card feature">
                <div className="icon-box"><IconStore /></div>
                <h3>Store details</h3>
                <p>Confirmed Shopify store with product count, price range and country.</p>
              </div>
              <div className="card feature">
                <div className="icon-box"><IconGap /></div>
                <h3>The gap to pitch</h3>
                <p>Which email, SMS, reviews and live chat tools the store is missing, detected from its code.</p>
              </div>
              <div className="card feature">
                <div className="icon-box"><IconPen /></div>
                <h3>Contact and first line</h3>
                <p>Public contact email and Instagram, plus an opening line that references the brand&apos;s ads.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="section">
          <div className="container">
            <h2 className="title">How it works</h2>
            <div className="steps">
              <div className="card step"><h3>Tell us your niches</h3><p>Such as skincare, candles or pet supplies. One on Starter, up to three on Pro, up to ten on Agency.</p></div>
              <div className="card step"><h3>We scan every night</h3><p>Advertisers come from the Meta Ad Library and every store is checked. A brand you already received is never sent again.</p></div>
              <div className="card step"><h3>Your list arrives Monday</h3><p>An email with the top leads (every morning on Agency), plus a portal where you can search and download everything as CSV.</p></div>
            </div>
          </div>
        </section>

        <section className="section" id="pricing">
          <div className="container">
            <h2 className="title">Pricing</h2>
            <p className="intro">Billed monthly in USD. Try 10 free leads first and cancel any time.</p>
            <div className="plans">
              {PLANS.map((p) => (
                <div key={p.id} className={`card plan${p.popular ? ' featured' : ''}`}>
                  <div>
                    <div className="row" style={{ gap: 8 }}><h3>{p.name}</h3>{p.popular && <span className="tag">Most popular</span>}</div>
                    <div className="price">${p.price} <small>/ month</small></div>
                    <div className="small muted">{perLead(p)} at the full {p.leadsPerMonth.toLocaleString('en-US')}</div>
                  </div>
                  <p className="plan-who">{p.who}</p>
                  <ul>{p.items.map((i) => <li key={i}><IconCheck />{i}</li>)}</ul>
                  {payable ? (
                    <div className="stack" style={{ gap: 8, marginTop: 'auto' }}>
                      <CheckoutButton priceId={PRICE_IDS[p.id]!} label={`Choose ${p.name}`} className={`btn${p.popular ? '' : ' secondary'}`} askNiche />
                      <a className="small" href="#sample" style={{ textAlign: 'center' }}>or try 10 free leads first</a>
                    </div>
                  ) : (
                    <a className={`btn${p.popular ? '' : ' secondary'}`} href="#sample">Start with 10 free leads</a>
                  )}
                </div>
              ))}
            </div>
            <div className="card every-plan">
              <h3>Every plan includes</h3>
              <ul>{EVERY_PLAN.map((i) => <li key={i}><IconCheck />{i}</li>)}</ul>
            </div>
          </div>
        </section>

        <section className="section" id="sample">
          <div className="container">
            <h2 className="title">Get 10 free leads</h2>
            <p className="intro">Enter a niche and your email. You&apos;ll see 10 brands from the latest scan right here, and we&apos;ll email you the full rows.</p>
            <div className="card" style={{ marginTop: 20, padding: 18 }}>
              <SampleForm />
            </div>
          </div>
        </section>

        <section className="section">
          <div className="container">
            <h2 className="title">Questions</h2>
            <div className="faq">
              <details className="card"><summary>Where does the data come from?</summary><p>From Meta&apos;s public Ad Library and the public pages of each store. We don&apos;t log into anyone&apos;s account or buy data.</p></details>
              <details className="card"><summary>How fresh is it?</summary><p>Stores are scanned every night. Every lead shows the launch date of the brand&apos;s most recent ad, so you can prioritize the newest activity.</p></details>
              <details className="card"><summary>Will I get the same brand twice?</summary><p>No. Once a brand is in your list, it is never sent to you again.</p></details>
              <details className="card"><summary>Does every lead have an email?</summary><p>Almost all do. We read each store&apos;s contact and policy pages, and in recent scans 97% of brands had a contact email. The few without one come with their Instagram or contact form instead, and they don&apos;t count toward your monthly number.</p></details>
              <details className="card"><summary>Which plan should I pick?</summary><p>Starter if you want to test one niche. Pro if you prospect every week in a few niches. Agency if you have a team sending outreach daily and want to reach brands the morning after they launch ads. You can switch any time.</p></details>
              <details className="card"><summary>Am I allowed to email these brands?</summary><p>These are business contacts. You are responsible for following CAN-SPAM and any other law that applies to your outreach, including honoring unsubscribe requests.</p></details>
              <details className="card"><summary>Can I cancel?</summary><p>Yes, anytime. Your access runs until the end of the period you paid for. See the <a href="/refunds">refund policy</a>.</p></details>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
