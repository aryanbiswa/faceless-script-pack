import Shell from '@/components/shell';
import type { NavItem } from '@/components/nav-links';
import { requireClient } from '@/lib/auth';

export const metadata = { title: 'Your leads' };

const NAV: NavItem[] = [
  { href: '/portal', label: 'Leads', icon: 'table', section: 'Account', exact: true },
  { href: '/portal/account', label: 'Plan and billing', icon: 'card', section: 'Account' },
];

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { viewer, client } = await requireClient();
  return (
    <Shell items={NAV} home="/portal" who={client?.company || client?.name || 'Your account'} whoSub={viewer.email}>
      {children}
    </Shell>
  );
}
