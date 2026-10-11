-- Side-Hustle Platform: initial schema (Phase 1 + placeholders for later phases).
-- Run in Supabase: Dashboard → SQL Editor → paste → Run.

create extension if not exists pgcrypto;

-- ───────────── Profiles & roles ─────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'client' check (role in ('admin', 'client')),
  name text,
  company text,
  country text,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- ───────────── Clients ─────────────
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles(id) on delete set null,
  email text unique not null,
  name text,
  company text,
  plan text not null default 'starter' check (plan in ('starter', 'pro')),
  status text not null default 'trial' check (status in ('trial', 'active', 'paused', 'cancelled')),
  lemon_subscription_id text,
  lemon_customer_id text,
  niche_config jsonb not null default '{"keywords": []}'::jsonb,
  timezone text not null default 'America/New_York',
  notes text,
  created_at timestamptz not null default now()
);

-- New auth user → profile row, linked to a client record with the same email.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email) on conflict (id) do nothing;
  update public.clients set profile_id = new.id where lower(email) = lower(new.email) and profile_id is null;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────── Scrapers & runs ─────────────
create table if not exists public.scrapers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  apify_actor_id text not null,          -- e.g. "yourname~dtc-active-advertisers"
  schedule_cron text default '0 3 * * *',
  input_defaults jsonb not null default '{}'::jsonb,
  is_public boolean not null default false,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.scrape_runs (
  id uuid primary key default gen_random_uuid(),
  scraper_id uuid references public.scrapers(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  apify_run_id text unique,
  status text not null default 'RUNNING',
  started_at timestamptz default now(),
  finished_at timestamptz,
  result_count int default 0,
  cost_usd numeric(10,4) default 0,
  error text
);

-- ───────────── Leads ─────────────
-- client_id null = the shared lead pool (used for samples); one copy per matching client otherwise.
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references public.scrape_runs(id) on delete set null,
  client_id uuid references public.clients(id) on delete cascade,
  dedup_key text not null,
  company text,
  website text,
  contact_name text,
  email text,
  linkedin text,
  signal text,
  signal_date date,
  personalized_opener text,
  keyword text,
  raw jsonb,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  unique nulls not distinct (client_id, dedup_key)
);
create index if not exists leads_client_created_idx on public.leads (client_id, created_at desc);

-- ───────────── Money, logs, samples ─────────────
create table if not exists public.revenue_events (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('apify', 'lemon', 'other')),
  amount_usd numeric(10,2) not null,
  client_id uuid references public.clients(id) on delete set null,
  external_id text unique,
  occurred_at timestamptz not null default now()
);

create table if not exists public.job_logs (
  id bigserial primary key,
  job_type text not null,
  ref_id text,
  level text not null default 'info' check (level in ('info', 'warn', 'error')),
  message text not null,
  created_at timestamptz not null default now()
);
create index if not exists job_logs_created_idx on public.job_logs (created_at desc);

create table if not exists public.sample_requests (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  niche text,
  lead_count int default 0,
  created_at timestamptz not null default now()
);

-- ───────────── Later phases (placeholders) ─────────────
create table if not exists public.video_projects (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('ad', 'channel')),
  client_id uuid references public.clients(id) on delete set null,
  brief jsonb not null default '{}'::jsonb,
  language text default 'en',
  status text not null default 'draft',
  cost_usd numeric(10,4) default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.video_assets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.video_projects(id) on delete cascade,
  kind text not null check (kind in ('script', 'clip', 'voice', 'caption', 'final')),
  url text,
  meta jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('youtube', 'instagram')),
  oauth_tokens_encrypted text,
  channel_name text,
  created_at timestamptz not null default now()
);
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  video_asset_id uuid references public.video_assets(id) on delete cascade,
  platform text not null check (platform in ('youtube', 'instagram')),
  scheduled_for timestamptz,
  status text not null default 'pending_approval' check (status in ('pending_approval', 'approved', 'posted', 'failed')),
  external_id text,
  error text,
  created_at timestamptz not null default now()
);

-- ───────────── Row Level Security ─────────────
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.scrapers enable row level security;
alter table public.scrape_runs enable row level security;
alter table public.leads enable row level security;
alter table public.revenue_events enable row level security;
alter table public.job_logs enable row level security;
alter table public.sample_requests enable row level security;
alter table public.video_projects enable row level security;
alter table public.video_assets enable row level security;
alter table public.social_accounts enable row level security;
alter table public.posts enable row level security;

-- Admin can do everything everywhere.
do $$
declare t text;
begin
  foreach t in array array['profiles','clients','scrapers','scrape_runs','leads','revenue_events','job_logs','sample_requests','video_projects','video_assets','social_accounts','posts'] loop
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format('create policy admin_all on public.%I for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- Clients see only their own stuff.
drop policy if exists own_profile on public.profiles;
create policy own_profile on public.profiles for select using (id = auth.uid());

drop policy if exists own_client on public.clients;
create policy own_client on public.clients for select using (profile_id = auth.uid());

drop policy if exists own_leads on public.leads;
create policy own_leads on public.leads for select using (
  client_id in (select id from public.clients where profile_id = auth.uid())
);

-- ───────────── Seed ─────────────
insert into public.scrapers (name, apify_actor_id, input_defaults)
select 'DTC Active Advertisers', 'YOUR_APIFY_USERNAME~dtc-active-advertisers',
       '{"mode":"adLibrary","country":"US","lookbackDays":14,"maxAdsPerKeyword":150,"onlyShopify":true,"onlyNew":false}'::jsonb
where not exists (select 1 from public.scrapers);
