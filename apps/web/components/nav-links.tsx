'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { IconCard, IconGrid, IconList, IconMail, IconRadar, IconTable, IconUsers } from './icons';

const ICONS = { grid: IconGrid, radar: IconRadar, users: IconUsers, list: IconList, table: IconTable, card: IconCard, mail: IconMail };
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; section?: string; exact?: boolean };

export default function NavLinks({ items }: { items: NavItem[] }) {
  const path = usePathname();
  let lastSection: string | undefined;
  return (
    <>
      {items.map((it) => {
        const Icon = ICONS[it.icon];
        const active = it.exact ? path === it.href : path === it.href || path.startsWith(`${it.href}/`);
        const label = it.section && it.section !== lastSection ? <div className="nav-label">{it.section}</div> : null;
        lastSection = it.section;
        return (
          <div key={it.href} style={{ display: 'contents' }}>
            {label}
            <Link href={it.href} className={`nav-link${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
              <Icon />
              {it.label}
            </Link>
          </div>
        );
      })}
    </>
  );
}
