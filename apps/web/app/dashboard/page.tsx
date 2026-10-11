import { redirect } from 'next/navigation';
import { getViewer } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// After login: admins go to /admin, clients to /portal.
export default async function Dashboard() {
  const viewer = await getViewer();
  if (!viewer) redirect('/login');
  redirect(viewer.role === 'admin' ? '/admin' : '/portal');
}
