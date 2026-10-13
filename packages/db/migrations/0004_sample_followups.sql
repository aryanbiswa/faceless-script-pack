-- 0004 Sample requests: delivery tracking and automatic follow-ups. Safe to run twice.
alter table public.sample_requests
  add column if not exists emailed_at timestamptz,
  add column if not exists email_error text,
  add column if not exists status text not null default 'following_up',
  add column if not exists followups_sent int not null default 0,
  add column if not exists next_followup_at timestamptz,
  add column if not exists last_followup_at timestamptz,
  add column if not exists replied_at timestamptz,
  add column if not exists reply_snippet text,
  add column if not exists sent_lead_keys text[] not null default '{}';
-- following_up | replied | client | stopped (by hand) | unsubscribed | done (all follow-ups sent) | merged (an older request by the same email)
alter table public.sample_requests drop constraint if exists sample_requests_status_check;
alter table public.sample_requests add constraint sample_requests_status_check
  check (status in ('following_up', 'replied', 'client', 'stopped', 'unsubscribed', 'done', 'merged'));

alter table public.outreach_settings
  add column if not exists sample_followups_enabled boolean not null default true,
  add column if not exists sample_followup_days int not null default 2,
  add column if not exists sample_followup_max int not null default 4;

-- Requests made before tracking existed: the sample email went out when lead_count > 0 (checked in Resend).
update public.sample_requests set emailed_at = created_at where emailed_at is null and lead_count > 0;
update public.sample_requests set next_followup_at = created_at + interval '2 days' where next_followup_at is null and status = 'following_up';
-- Only the newest request per email follows up.
update public.sample_requests r set status = 'merged'
  where status = 'following_up' and exists (select 1 from public.sample_requests n where lower(n.email) = lower(r.email) and n.created_at > r.created_at);
