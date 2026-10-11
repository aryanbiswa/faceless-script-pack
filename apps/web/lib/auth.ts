import { redirect } from 'next/navigation';
import { createAdminClient, createClient, isConfigured } from './supabase';

export interface Viewer {
  id: string;
  email: string;
  role: 'admin' | 'client';
}

export async function getViewer(): Promise<Viewer | null> {
  if (!isConfigured()) return null;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  return { id: user.id, email: user.email ?? '', role: (profile?.role as Viewer['role']) ?? 'client' };
}

/** Use at the top of every admin page/action. Returns an RLS-bypassing client. */
export async function requireAdmin() {
  const viewer = await getViewer();
  if (!viewer) redirect('/login');
  if (viewer.role !== 'admin') redirect('/portal');
  return { viewer, db: createAdminClient() };
}

/** Use in the client portal. Returns the user-scoped client (RLS limits it to their own rows). */
export async function requireClient() {
  const viewer = await getViewer();
  if (!viewer) redirect('/login');
  const supabase = await createClient();
  const { data: client } = await supabase.from('clients').select('*').eq('profile_id', viewer.id).maybeSingle();
  return { viewer, supabase, client };
}
