import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { logJob } from '@/lib/log';
import { siteUrl } from '@/lib/runs';

export const dynamic = 'force-dynamic';

const parseKeywords = (s: FormDataEntryValue | null) =>
  String(s ?? '').split(',').map((k) => k.trim().toLowerCase()).filter(Boolean);

async function saveClient(formData: FormData) {
  'use server';
  const { db } = await requireAdmin();
  const id = String(formData.get('id') ?? '');
  const row = {
    email: String(formData.get('email')).trim().toLowerCase(),
    name: String(formData.get('name') ?? ''),
    company: String(formData.get('company') ?? ''),
    plan: String(formData.get('plan') ?? 'starter'),
    timezone: String(formData.get('timezone') || 'America/New_York'),
    niche_config: { keywords: parseKeywords(formData.get('keywords')) },
    notes: String(formData.get('notes') ?? ''),
  };
  const { error } = id ? await db.from('clients').update(row).eq('id', id) : await db.from('clients').insert(row);
  if (error) await logJob(db, 'admin', `Save client failed: ${error.message}`, 'error');
  else await logJob(db, 'admin', `${id ? 'Updated' : 'Added'} client ${row.email}`);
  // If this person already has a login, link it now (the signup trigger only links new users).
  const { data: profile } = await db.from('profiles').select('id').ilike('email', row.email).maybeSingle();
  if (profile) await db.from('clients').update({ profile_id: profile.id }).eq('email', row.email).is('profile_id', null);
  revalidatePath('/admin/clients');
}

async function setStatus(formData: FormData) {
  'use server';
  const { db } = await requireAdmin();
  await db.from('clients').update({ status: String(formData.get('status')) }).eq('id', String(formData.get('id')));
  revalidatePath('/admin/clients');
}

async function invite(formData: FormData) {
  'use server';
  const { db } = await requireAdmin();
  const email = String(formData.get('email'));
  const { error } = await db.auth.admin.inviteUserByEmail(email, { redirectTo: `${siteUrl()}/auth/callback?next=/portal` });
  await logJob(db, 'admin', error ? `Invite to ${email} failed: ${error.message}` : `Portal invite sent to ${email}`, error ? 'error' : 'info');
  revalidatePath('/admin/clients');
}

export default async function ClientsPage() {
  const { db } = await requireAdmin();
  const { data: clients } = await db.from('clients').select('*').order('created_at', { ascending: false });
  const { data: counts } = await db.from('leads').select('client_id').not('client_id', 'is', null);
  const leadCount = new Map<string, number>();
  for (const r of counts ?? []) leadCount.set(r.client_id, (leadCount.get(r.client_id) ?? 0) + 1);

  return (
    <>
      <h1>Clients</h1>
      <div className="card">
        <h2>Add client</h2>
        <ClientForm action={saveClient} />
      </div>
      {(clients ?? []).map((c: any) => (
        <div className="card" key={c.id}>
          <div className="row">
            <h3 style={{ margin: 0 }}>{c.company || c.name || c.email}</h3>
            <span className={`badge ${c.status}`}>{c.status}</span>
            <span className="badge">{c.plan}</span>
            <span className="muted">{c.email} · {leadCount.get(c.id) ?? 0} leads · {c.profile_id ? 'portal linked' : 'not logged in yet'}</span>
            <span className="spacer" />
            <form action={setStatus}>
              <input type="hidden" name="id" value={c.id} />
              <input type="hidden" name="status" value={c.status === 'paused' ? 'active' : 'paused'} />
              <button className="ghost">{c.status === 'paused' ? 'Resume' : 'Pause'}</button>
            </form>
            <form action={invite}>
              <input type="hidden" name="email" value={c.email} />
              <button className="ghost">Send portal invite</button>
            </form>
          </div>
          <p className="muted">Niche keywords: {(c.niche_config?.keywords ?? []).join(', ') || '— (gets all leads)'}</p>
          <details>
            <summary>Edit</summary>
            <ClientForm action={saveClient} client={c} />
          </details>
        </div>
      ))}
    </>
  );
}

function ClientForm({ action, client }: { action: (fd: FormData) => Promise<void>; client?: any }) {
  return (
    <form action={action} style={{ marginTop: 8 }}>
      {client && <input type="hidden" name="id" value={client.id} />}
      <div className="grid">
        <div><label>Email</label><input name="email" type="email" required defaultValue={client?.email} /></div>
        <div><label>Name</label><input name="name" defaultValue={client?.name} /></div>
        <div><label>Company</label><input name="company" defaultValue={client?.company} /></div>
        <div>
          <label>Plan</label>
          <select name="plan" defaultValue={client?.plan ?? 'starter'}>
            <option value="starter">Starter ($49)</option>
            <option value="pro">Pro ($129)</option>
          </select>
        </div>
        <div><label>Niche keywords (comma separated)</label><input name="keywords" defaultValue={(client?.niche_config?.keywords ?? []).join(', ')} placeholder="skincare, candles" /></div>
        <div><label>Timezone</label><input name="timezone" defaultValue={client?.timezone ?? 'America/New_York'} /></div>
      </div>
      <label style={{ marginTop: 8 }}>Notes</label>
      <textarea name="notes" defaultValue={client?.notes ?? ''} style={{ minHeight: 50, fontFamily: 'inherit' }} />
      <button style={{ marginTop: 8 }}>{client ? 'Save' : 'Add client'}</button>
    </form>
  );
}
