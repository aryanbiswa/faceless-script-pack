import { revalidatePath } from 'next/cache';
import { PageHead } from '@/components/shell';
import SubmitButton from '@/components/submit-button';
import { IconMail } from '@/components/icons';
import { requireAdmin } from '@/lib/auth';
import { logJob } from '@/lib/log';
import { siteUrl } from '@/lib/runs';
import { emailButton, esc, sendEmail } from '@/lib/email';
import { BRAND } from '@/lib/brand';

export const dynamic = 'force-dynamic';

const STATUS_CLASS: Record<string, string> = { active: 'ok', trial: 'accent', paused: 'info', cancelled: 'idle' };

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
  const status = String(formData.get('status'));
  await db.from('clients').update({ status }).eq('id', String(formData.get('id')));
  await logJob(db, 'admin', `Client ${formData.get('email')} set to ${status}`);
  revalidatePath('/admin/clients');
}

async function invite(formData: FormData) {
  'use server';
  const { db } = await requireAdmin();
  const email = String(formData.get('email')).trim().toLowerCase();
  // Supabase's own invite email links return tokens in a URL fragment our server callback can't read,
  // so mint the one-time token here and send a token_hash link through Resend instead.
  let link = await db.auth.admin.generateLink({ type: 'invite', email });
  if (link.error) link = await db.auth.admin.generateLink({ type: 'magiclink', email }); // already has a login
  const props = link.data?.properties;
  if (link.error || !props?.hashed_token) {
    await logJob(db, 'admin', `Invite to ${email} failed: ${link.error?.message ?? 'no token returned'}`, 'error');
    return revalidatePath('/admin/clients');
  }
  const url = `${siteUrl()}/auth/callback?token_hash=${encodeURIComponent(props.hashed_token)}&type=${props.verification_type}&next=/portal`;
  const sent = await sendEmail(
    email,
    `Your ${BRAND} lead list is ready`,
    `<div style="font-family:Arial,Helvetica,sans-serif;color:#1b1a18;font-size:15px;line-height:1.5"><p>Your ${esc(BRAND)} account is set up. Click below to open your lead list. No password needed.</p><p>${emailButton(url, 'Open my leads')}</p><p style="color:#57534e;font-size:13px">This button works once and expires in 1 hour. After that, log in any time at <a href="${esc(siteUrl())}/login" style="color:#c04e0b">${esc(siteUrl().replace(/^https?:\/\//, ''))}/login</a> with this email address.</p></div>`,
  );
  await logJob(db, 'admin', sent.ok ? `Portal invite sent to ${email}` : `Invite to ${email} failed: ${sent.error}`, sent.ok ? 'info' : 'error');
  revalidatePath('/admin/clients');
}

export default async function ClientsPage() {
  const { db } = await requireAdmin();
  const { data: clients } = await db.from('clients').select('*').order('created_at', { ascending: false });
  const { data: counts } = await db.from('leads').select('client_id').not('client_id', 'is', null).limit(100000);
  const leadCount = new Map<string, number>();
  for (const r of counts ?? []) leadCount.set(r.client_id, (leadCount.get(r.client_id) ?? 0) + 1);

  return (
    <>
      <PageHead title="Clients" sub="Lead-service subscribers. Their niches decide which keywords the nightly scan searches." />
      <div className="stack">
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Client</th><th>Plan</th><th>Status</th><th>Niches</th><th className="num">Leads</th><th>Portal</th><th></th></tr></thead>
              <tbody>
                {(clients ?? []).map((c: any) => (
                  <tr key={c.id}>
                    <td><div className="cell-title">{c.company || c.name || c.email}</div><div className="cell-sub">{c.email}</div></td>
                    <td className="text-2">{c.plan === 'pro' ? 'Pro, $129' : 'Starter, $49'}</td>
                    <td><span className={`status ${STATUS_CLASS[c.status] ?? 'idle'}`}>{c.status}</span></td>
                    <td className="text-2">{(c.niche_config?.keywords ?? []).join(', ') || 'All niches'}</td>
                    <td className="num">{leadCount.get(c.id) ?? 0}</td>
                    <td className="small text-2">{c.profile_id ? 'Linked' : 'Not logged in yet'}</td>
                    <td>
                      <div className="row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                        <form action={setStatus}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="email" value={c.email} />
                          <input type="hidden" name="status" value={c.status === 'paused' ? 'active' : 'paused'} />
                          <SubmitButton className="secondary sm" pending="Saving...">{c.status === 'paused' ? 'Resume' : 'Pause'}</SubmitButton>
                        </form>
                        <form action={invite}>
                          <input type="hidden" name="email" value={c.email} />
                          <SubmitButton className="secondary sm" pending="Sending..." title="Email a portal login link"><IconMail />Invite</SubmitButton>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
                {!clients?.length && <tr><td colSpan={7} className="empty">No clients yet. Add your first one below.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        {(clients ?? []).map((c: any) => (
          <details key={c.id} className="card">
            <summary className="card-head" style={{ cursor: 'pointer', borderBottom: 0 }}>
              <h3>Edit {c.company || c.email}</h3>
            </summary>
            <div className="card-body" style={{ borderTop: '1px solid var(--border)' }}><ClientForm action={saveClient} client={c} /></div>
          </details>
        ))}

        <div className="card">
          <div className="card-head"><div><h2>Add a client</h2><div className="sub">Status starts as trial. Billing updates it automatically once payments are connected.</div></div></div>
          <div className="card-body"><ClientForm action={saveClient} /></div>
        </div>
      </div>
    </>
  );
}

function ClientForm({ action, client }: { action: (fd: FormData) => Promise<void>; client?: any }) {
  return (
    <form action={action}>
      {client && <input type="hidden" name="id" value={client.id} />}
      <div className="form-grid">
        <div><label className="field">Email</label><input name="email" type="email" required defaultValue={client?.email} /></div>
        <div><label className="field">Name</label><input name="name" defaultValue={client?.name} /></div>
        <div><label className="field">Company</label><input name="company" defaultValue={client?.company} /></div>
        <div>
          <label className="field">Plan</label>
          <select name="plan" defaultValue={client?.plan ?? 'starter'}>
            <option value="starter">Starter ($49)</option>
            <option value="pro">Pro ($129)</option>
          </select>
        </div>
        <div><label className="field">Niche keywords, comma separated</label><input name="keywords" defaultValue={(client?.niche_config?.keywords ?? []).join(', ')} placeholder="skincare, candles" /></div>
        <div><label className="field">Timezone</label><input name="timezone" defaultValue={client?.timezone ?? 'America/New_York'} /></div>
      </div>
      <label className="field" style={{ marginTop: 14 }}>Notes</label>
      <textarea className="plain" name="notes" defaultValue={client?.notes ?? ''} />
      <div style={{ marginTop: 12 }}><SubmitButton pending="Saving...">{client ? 'Save changes' : 'Add client'}</SubmitButton></div>
    </form>
  );
}
