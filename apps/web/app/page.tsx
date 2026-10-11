import Link from 'next/link';
import SampleForm from './sample-form';

const SAMPLE = [
  { brand: 'GlowRoot Skin', ads: 9, since: 'Oct 6', missing: 'Klaviyo, SMS', contact: 'hello@glowroot…', opener: 'Saw your 9 new Meta ads for the vitamin C serum — you’re paying for clicks but have no abandoned-cart flow…' },
  { brand: 'Dune Botanics', ads: 4, since: 'Oct 8', missing: 'Reviews app', contact: 'info@dunebot…', opener: '4 new video ads since Oct 8 is a real push for a 3-month-old store — the PDPs have no reviews yet…' },
  { brand: 'Barkside Treats', ads: 12, since: 'Oct 2', missing: 'SMS', contact: 'team@barkside…', opener: 'Your 12 Meta ads are driving traffic to a store with email but no SMS — that’s usually 15–20% of revenue…' },
];

export default function Home() {
  return (
    <>
      <nav className="top">
        <a className="brand" href="/">AdSignal Leads</a>
        <span className="spacer" />
        <a href="#pricing">Pricing</a>
        <Link href="/login">Log in</Link>
      </nav>
      <main className="wrap">
        <section className="hero">
          <h1>Shopify brands paying for Meta ads <em>right now</em>.</h1>
          <p>
            Every Monday you get a fresh list of DTC brands currently running Facebook &amp; Instagram ads (new advertisers flagged first),
            with live-ad proof, the apps they’re missing, contact emails and a ready-to-send opener. Built for agencies, UGC creators and Shopify app makers.
          </p>
          <div className="row">
            <a className="btn" href="#sample">Get 10 free sample leads</a>
            <a className="btn ghost" href="#pricing">See pricing</a>
          </div>
        </section>

        <section className="card">
          <h2>What a lead looks like</h2>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Brand</th><th>Meta ads</th><th>Started</th><th>Missing</th><th>Contact</th><th>Opener</th></tr></thead>
              <tbody>
                {SAMPLE.map((r) => (
                  <tr key={r.brand}>
                    <td><b>{r.brand}</b></td><td>{r.ads}</td><td>{r.since}</td><td>{r.missing}</td><td>{r.contact}</td><td className="opener">{r.opener}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted">Illustrative rows. Real leads include links to the live ads in Meta’s Ad Library.</p>
        </section>

        <section className="card">
          <h2>Why “running ads right now” beats a store database</h2>
          <div className="grid">
            <div><b>Budget, right now.</b><p className="muted">A brand paying for traffic today has money and urgency today.</p></div>
            <div><b>Proof attached.</b><p className="muted">Every lead links to its live ads. No guessing.</p></div>
            <div><b>The gap to pitch.</b><p className="muted">We detect missing email, SMS, reviews and chat apps.</p></div>
            <div><b>Fresh weekly.</b><p className="muted">New advertisers every week, never the same stale list.</p></div>
          </div>
        </section>

        <section className="card" id="sample">
          <h2>Get 10 free sample leads</h2>
          <p className="muted">Pick a niche. We’ll show you 10 real brands from our latest scan and email them to you.</p>
          <SampleForm />
        </section>

        <section className="card" id="pricing">
          <h2>Pricing</h2>
          <div className="grid">
            <div className="card">
              <h3>Starter — $49/mo</h3>
              <p className="muted">1 niche · ~250 new brands/month · Monday email + CSV · client portal</p>
            </div>
            <div className="card">
              <h3>Pro — $129/mo</h3>
              <p className="muted">Up to 3 niches · ~1,000 new brands/month · AI-written openers · priority niches</p>
            </div>
          </div>
          <p className="muted">Cancel anytime. Start with the free sample above.</p>
        </section>
      </main>
    </>
  );
}
