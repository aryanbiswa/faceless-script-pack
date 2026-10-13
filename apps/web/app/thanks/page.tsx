import Link from 'next/link';
import { SiteFooter, SiteHeader } from '@/components/site';

export const metadata = { title: 'Payment received' };

export default function ThanksPage() {
  return (
    <>
      <SiteHeader />
      <main className="section">
        <div className="container" style={{ maxWidth: 640 }}>
          <h1 style={{ fontSize: 28, letterSpacing: '-0.02em', margin: 0 }}>Payment received. Thank you.</h1>
          <div className="card" style={{ padding: 22, marginTop: 20 }}>
            <ol className="steps-list" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 10 }}>
              <li>Check your inbox in the next few minutes for an email with the button <b>Open my leads</b>. That is your login, no password needed.</li>
              <li>Your niche is scanned tonight. New brands appear in your list as they are found.</li>
              <li>Your first lead email arrives on Monday, or tomorrow morning on the Agency plan.</li>
            </ol>
          </div>
          <p className="text-2" style={{ marginTop: 16 }}>
            Want to add more niches or change one? Reply to the login email and we will update it the same day.
            Your receipt comes from Paddle, our payment provider. Already have your login? <Link href="/login">Log in here</Link>.
          </p>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
