-- Stripe billing: who each person is in Stripe, and the state of their subscription.
-- Only the server (the Stripe webhook) writes these; the plan column follows the subscription.

alter table public.profiles
  add column stripe_customer_id     text unique,
  add column stripe_subscription_id text,
  add column subscription_status    text,          -- Stripe's own status: active, trialing, past_due, canceled...
  add column plan_renews_at         timestamptz,   -- next billing date, or the end date when cancelling
  add column plan_cancels           boolean not null default false;

-- Extend the guard: people can't edit any billing column on their own profile.
create or replace function public.guard_plan_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.plan <> 'free' or new.free_labs_used <> 0 or new.free_visits_used <> 0
         or new.stripe_customer_id is not null or new.stripe_subscription_id is not null
         or new.subscription_status is not null or new.plan_renews_at is not null or new.plan_cancels then
        raise exception 'plan is set by the server' using errcode = '42501';
      end if;
    elsif new.plan is distinct from old.plan
       or new.free_labs_used is distinct from old.free_labs_used
       or new.free_visits_used is distinct from old.free_visits_used
       or new.stripe_customer_id is distinct from old.stripe_customer_id
       or new.stripe_subscription_id is distinct from old.stripe_subscription_id
       or new.subscription_status is distinct from old.subscription_status
       or new.plan_renews_at is distinct from old.plan_renews_at
       or new.plan_cancels is distinct from old.plan_cancels then
      raise exception 'plan is set by the server' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
