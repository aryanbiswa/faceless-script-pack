import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { viewer } = await requireAdmin();
  return (
    <>
      <nav className="top">
        <Link className="brand" href="/admin">Admin</Link>
        <Link href="/admin">Overview</Link>
        <Link href="/admin/scrapers">Scrapers</Link>
        <Link href="/admin/clients">Clients</Link>
        <Link href="/admin/logs">Logs</Link>
        <span className="spacer" />
        <span className="muted">{viewer.email}</span>
        <form action="/auth/signout" method="post"><button className="ghost">Log out</button></form>
      </nav>
      <main className="wrap">{children}</main>
    </>
  );
}
