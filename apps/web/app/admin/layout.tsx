import Shell from '@/components/shell';
import type { NavItem } from '@/components/nav-links';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Admin' };

const NAV: NavItem[] = [
  { href: '/admin', label: 'Overview', icon: 'grid', section: 'Workspace', exact: true },
  { href: '/admin/outreach', label: 'Outreach', icon: 'mail', section: 'Workspace' },
  { href: '/admin/samples', label: 'Samples', icon: 'table', section: 'Workspace' },
  { href: '/admin/scrapers', label: 'Scrapers', icon: 'radar', section: 'Workspace' },
  { href: '/admin/clients', label: 'Clients', icon: 'users', section: 'Workspace' },
  { href: '/admin/logs', label: 'Logs', icon: 'list', section: 'System' },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { viewer } = await requireAdmin();
  return (
    <Shell items={NAV} home="/admin" who="Admin" whoSub={viewer.email}>
      {children}
    </Shell>
  );
}
