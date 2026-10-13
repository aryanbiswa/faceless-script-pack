-- 0003 Outreach mailbox: the email Daure sends outreach from. Password is AES-256-GCM encrypted by the app
-- (key in the APP_ENCRYPTION_KEY env var), so the database never holds it in plain text. Safe to run twice.
create table if not exists public.outreach_mailbox (
  id int primary key default 1 check (id = 1),
  email text not null,
  provider text not null default 'gmail',
  password_enc text not null,
  smtp_host text not null,
  smtp_port int not null,
  imap_host text not null,
  imap_port int not null,
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.outreach_mailbox enable row level security;
drop policy if exists admin_all on public.outreach_mailbox;
create policy admin_all on public.outreach_mailbox for all using (public.is_admin()) with check (public.is_admin());