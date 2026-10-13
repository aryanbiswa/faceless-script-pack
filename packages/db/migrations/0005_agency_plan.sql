-- Third plan: Agency ($299, 10 niches, daily delivery). Plan details live in apps/web/lib/plans.ts.
alter table public.clients drop constraint if exists clients_plan_check;
alter table public.clients add constraint clients_plan_check check (plan in ('starter', 'pro', 'agency'));
