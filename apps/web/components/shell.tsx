import Link from 'next/link';
import NavLinks, { type NavItem } from './nav-links';
import { IconLogout } from './icons';
import { BRAND } from '@/lib/brand';

/** Sidebar layout shared by the admin dashboard and the client portal. */
export default function Shell({ items, home, who, whoSub, children }: { items: NavItem[]; home: string; who: string; whoSub: string; children: React.ReactNode }) {
  return (
    <div className="shell">
      <aside className="sidebar">
        <Link href={home} className="brand">
          <img src="/icon.svg" alt="" width={26} height={26} />
          {BRAND}
        </Link>
        <NavLinks items={items} />
        <div className="sidebar-foot">
          <div className="who"><b>{who}</b>{whoSub}</div>
          <form action="/auth/signout" method="post">
            <button className="ghost sm" type="submit" title="Log out"><IconLogout />Log out</button>
          </form>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <div className="sub">{sub}</div>}
      </div>
      <span className="spacer" />
      {children}
    </div>
  );
}
