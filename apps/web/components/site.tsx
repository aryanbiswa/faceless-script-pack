import Link from 'next/link';
import { BRAND } from '@/lib/brand';

export const contactEmail = () => process.env.CONTACT_EMAIL || process.env.ADMIN_EMAIL || '';

export function SiteHeader() {
  return (
    <header className="site-head">
      <div className="container inner">
        <Link href="/" className="brand" style={{ padding: 0 }}>
          <img src="/icon.svg" alt="" width={26} height={26} />
          {BRAND}
        </Link>
        <nav>
          <Link href="/#sample" className="hide-sm">Free sample</Link>
          <Link href="/#pricing">Pricing</Link>
          <Link href="/login" className="btn secondary sm">Log in</Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const email = contactEmail();
  return (
    <footer className="site-foot">
      <div className="container inner">
        <span>&copy; {new Date().getFullYear()} {BRAND}</span>
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/refunds">Refunds</Link>
        <Link href="/remove">Remove my business</Link>
        <Link href="/remove">Do not sell or share my information</Link>
        {email && <a href={`mailto:${email}`}>{email}</a>}
      </div>
    </footer>
  );
}
