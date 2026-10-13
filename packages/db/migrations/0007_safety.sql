-- Abuse limits on the public sample form, and a do-not-collect list for businesses that ask to be removed.
alter table public.sample_requests add column if not exists ip_hash text;
create index if not exists sample_requests_ip_idx on public.sample_requests (ip_hash, created_at desc);

create table if not exists public.suppressions (
  domain text primary key,
  email text,
  reason text,
  ip_hash text,
  created_at timestamptz not null default now()
);
alter table public.suppressions enable row level security;
drop policy if exists admin_all on public.suppressions;
create policy admin_all on public.suppressions for all using (public.is_admin()) with check (public.is_admin());
