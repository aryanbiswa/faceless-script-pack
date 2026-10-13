-- Outreach: agencies found for Daure's own sales, the emails sent to them, and the finder settings.
-- Run in Supabase: Dashboard → SQL Editor → paste → Run. Safe to run twice.

-- Agency search runs share scrape_runs with the store scans; "kind" tells them apart.
alter table public.scrape_runs add column if not exists kind text not null default 'stores';

create table if not exists public.prospects (
  id uuid primary key default gen_random_uuid(),
  domain text unique not null,
  website text,
  company text,
  contact_name text,
  email text,
  other_emails text[] not null default '{}',
  agency_type text,                       -- email | ads | ugc | cro | other
  niche_hint text,                        -- store niche their site mentions, if any
  country text,
  description text,
  source_query text,
  status text not null default 'pending' check (status in (
    'pending',          -- found in search, website not checked yet
    'new',              -- good fit with an email, first message ready
    'no_email',         -- good fit, no public email found
    'skipped',          -- not a fit, unreachable, or skipped by hand
    'sent',             -- first message sent, waiting
    'followed_up',      -- follow-up sent, waiting
    'replied',          -- they answered
    'interested',       -- free sample sent / talking
    'client',           -- became a client
    'not_interested',
    'do_not_contact',   -- asked to be removed
    'bounced'
  )),
  skip_reason text,
  pitch_niche text,                       -- store niche the first email offered
  subject text,                           -- draft of the next email to send
  body text,
  thread_subject text,                    -- subject of the first email, for "Re:" follow-ups
  last_message_id text,                   -- Message-ID of our latest email, so follow-ups thread
  sent_at timestamptz,
  followed_up_at timestamptz,
  replied_at timestamptz,
  reply_snippet text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists prospects_status_idx on public.prospects (status, created_at desc);
create index if not exists prospects_email_idx on public.prospects (lower(email));

create table if not exists public.outreach_messages (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid references public.prospects(id) on delete cascade,
  kind text not null check (kind in ('first', 'followup', 'sample', 'test')),
  to_email text not null,
  subject text,
  body text,
  message_id text,
  error text,
  sent_at timestamptz not null default now()
);
create index if not exists outreach_messages_sent_idx on public.outreach_messages (sent_at desc);

-- One row of settings (id = 1).
create table if not exists public.outreach_settings (
  id int primary key default 1 check (id = 1),
  sender_name text not null default 'Aryan',
  signoff text not null default E'Aryan\nDaure, daure.in',
  postal_address text,
  daily_limit int not null default 20,
  followup_days int not null default 4,
  finder_enabled boolean not null default false,
  finder_pages_per_night int not null default 8,
  queries text[] not null default array[
    'klaviyo agency for shopify brands',
    'email marketing agency for shopify stores',
    'klaviyo email and sms agency ecommerce',
    'retention marketing agency for dtc brands',
    'facebook ads agency for shopify brands',
    'meta ads agency for ecommerce brands',
    'paid social agency for dtc brands',
    'ugc agency for dtc brands',
    'shopify cro agency',
    'small shopify agency'
  ],
  countries text[] not null default array['us', 'gb', 'ca', 'au'],
  query_cursor int not null default 0,
  last_inbox_check timestamptz,
  updated_at timestamptz not null default now()
);
insert into public.outreach_settings (id) values (1) on conflict (id) do nothing;

alter table public.prospects enable row level security;
alter table public.outreach_messages enable row level security;
alter table public.outreach_settings enable row level security;
do $$
declare t text;
begin
  foreach t in array array['prospects', 'outreach_messages', 'outreach_settings'] loop
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format('create policy admin_all on public.%I for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;
