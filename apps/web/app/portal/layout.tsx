import Link from 'next/link';
import { requireClient } from '@/lib/auth';

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { viewer, client } = await requireClient();
  return (
    <>
      <nav className="top">
        <Link className="brand" href="/portal">AdSignal Leads</Link>
        <Link href="/portal">Leads</Link>
        <Link href="/portal/account">Account & billing</Link>
        <span className="spacer" />
        <span className="muted">{client?.company || viewer.email}</span>
        <form action="/auth/signout" method="post"><button className="ghost">Log out</button></form>
      </nav>
      <main className="wrap">{children}</main>
    </>
  );
}
