-- Payments through Paddle (Stripe India is invite-only; Dodo bans lead-data businesses).
alter table public.clients add column if not exists paddle_subscription_id text;
alter table public.clients add column if not exists paddle_customer_id text;
alter table public.revenue_events drop constraint if exists revenue_events_source_check;
alter table public.revenue_events add constraint revenue_events_source_check check (source in ('apify', 'lemon', 'paddle', 'other'));
