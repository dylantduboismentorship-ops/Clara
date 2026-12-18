-- =====================================================================
-- Clara: refill tracking and family alerts
-- Run after the earlier files, the same way (SQL Editor > New query > paste > Run).
--
-- Refill tracking: the person tells Clara when they filled a prescription and how many days it
-- lasts. Clara texts them (and family who agreed) before it runs out. Clara never contacts the
-- pharmacy itself.
--
-- Family alerts (Family plan): the account holder adds up to 5 people. Each person agrees to texts
-- themselves, on their own phone, through an invite link. Until they do, nothing is sent to them.
--
-- Texts never name a doctor, a medicine or a reason for a visit.
-- =====================================================================

-- ---------- refill details on each medicine ----------
alter table public.medications
  add column pharmacy_npi text check (pharmacy_npi is null or pharmacy_npi ~ '^[0-9]{10}$'),
  add column rx_number    text check (rx_number is null or length(rx_number) <= 40),
  add column days_supply  int  check (days_supply is null or days_supply between 1 and 365),
  add column last_filled  date,
  add column refills_left int  check (refills_left is null or refills_left between 0 and 99),
  add column requested_on date;

-- ---------- family members who get alerts ----------
create table public.family_members (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name             text not null check (length(btrim(name)) between 1 and 60),
  relationship     text check (relationship is null or length(relationship) <= 40),
  alerts           text[] not null default '{appointments,refills}' check (alerts <@ array['appointments', 'refills']),
  invite_token     uuid not null default gen_random_uuid() unique,
  -- set only by the family member themselves, through the invite link (the server writes these)
  phone            text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  sms_opt_in       boolean not null default false,
  sms_opt_in_at    timestamptz,
  sms_consent_text text,
  created_at       timestamptz not null default now()
);

create index family_members_user on public.family_members (user_id);

-- The account holder picks who and which alerts. Only the family member can give a phone number
-- and agree to texts, and only on the Family plan, up to 5 people.
create function public.guard_family_members() returns trigger
language plpgsql set search_path = '' as $$
declare
  owner_plan text;
  how_many   int;
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.phone is not null or new.sms_opt_in or new.sms_opt_in_at is not null or new.sms_consent_text is not null then
        raise exception 'family members agree to texts themselves' using errcode = '42501';
      end if;
      select p.plan into owner_plan from public.profiles p where p.id = new.user_id;
      if owner_plan is distinct from 'family' then
        raise exception 'family alerts are part of the Family plan' using errcode = '42501';
      end if;
      select count(*) into how_many from public.family_members f where f.user_id = new.user_id;
      if how_many >= 5 then
        raise exception 'the Family plan includes up to 5 family members' using errcode = '42501';
      end if;
    elsif new.phone is distinct from old.phone
       or new.sms_opt_in is distinct from old.sms_opt_in
       or new.sms_opt_in_at is distinct from old.sms_opt_in_at
       or new.sms_consent_text is distinct from old.sms_consent_text
       or new.invite_token is distinct from old.invite_token
       or new.user_id is distinct from old.user_id then
      raise exception 'family members agree to texts themselves' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger family_members_guard before insert or update on public.family_members
  for each row execute function public.guard_family_members();

alter table public.family_members enable row level security;

create policy "own family members" on public.family_members for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- notices: refill texts and family texts waiting to go out ----------
create table public.notices (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users (id) on delete cascade,          -- whose account it's about
  family_member_id    uuid references public.family_members (id) on delete cascade,        -- empty = the account holder
  kind                text not null check (kind in ('refill_week', 'refill_soon', 'refill_done', 'appointment', 'family_welcome')),
  dedupe_key          text not null unique,                                                 -- one text per event per person
  data                jsonb not null default '{}'::jsonb,
  send_at             timestamptz not null default now(),
  status              text not null default 'pending'
                      check (status in ('pending', 'sending', 'sent', 'failed', 'missed', 'skipped')),
  attempts            int not null default 0,
  claimed_at          timestamptz,
  sent_at             timestamptz,
  provider_message_id text,
  error               text,
  created_at          timestamptz not null default now()
);

create index notices_due on public.notices (send_at) where status in ('pending', 'sending');
create index notices_user on public.notices (user_id);

alter table public.notices enable row level security;
-- people can see what was sent about their account; only the database and the server write notices
create policy "read own notices" on public.notices for select to authenticated using (user_id = (select auth.uid()));

-- Texts that aren't tied to an exact time go out between 9 AM and 8 PM where the person lives.
create function public.daytime_send_at(tz text) returns timestamptz
language sql stable set search_path = '' as $$
  select case
    when extract(hour from now() at time zone tz) between 9 and 19 then now()
    when extract(hour from now() at time zone tz) < 9 then date_trunc('day', now() at time zone tz) at time zone tz + interval '9 hours'
    else date_trunc('day', now() at time zone tz) at time zone tz + interval '1 day 9 hours'
  end
$$;

-- Runs with every sender pass: queues "running low" texts for medicines that are close to running out.
-- About a week before (3 to 7 days left) and again close to the day (0 to 2 days left), once each per fill,
-- unless the person already marked the refill as requested. Paid plans only; family copies on Family.
create function public.queue_refill_notices() returns int
language plpgsql security definer set search_path = public as $$
declare
  queued int;
begin
  with tracked as (
    select m.id as med_id, m.user_id, m.last_filled, p.plan, p.phone, p.sms_opt_in,
           (m.last_filled + m.days_supply) - (now() at time zone p.timezone)::date as days_left,
           pr.name as pharmacy, pr.phone as pharmacy_phone
    from public.medications m
    join public.profiles p on p.id = m.user_id
    left join public.providers pr on pr.user_id = m.user_id and pr.npi = m.pharmacy_npi
    where m.days_supply is not null and m.last_filled is not null
      and (m.requested_on is null or m.requested_on < m.last_filled)
      and p.plan in ('individual', 'family')
      and extract(hour from now() at time zone p.timezone) between 9 and 18
  ), staged as (
    select t.*, case when t.days_left <= 2 then 'refill_soon' else 'refill_week' end as kind
    from tracked t
    where t.days_left between 0 and 7
  ), recipients as (
    select s.*, null::uuid as fm_id from staged s where s.phone is not null and s.sms_opt_in
    union all
    select s.*, f.id from staged s
    join public.family_members f on f.user_id = s.user_id and f.sms_opt_in and 'refills' = any (f.alerts)
    where s.plan = 'family'
  )
  insert into public.notices (user_id, family_member_id, kind, dedupe_key, data)
  select r.user_id, r.fm_id, r.kind,
         concat_ws(':', r.kind, r.med_id, r.last_filled, coalesce(r.fm_id::text, 'self')),
         jsonb_build_object('days_left', r.days_left, 'pharmacy', r.pharmacy, 'pharmacy_phone', r.pharmacy_phone)
  from recipients r
  on conflict (dedupe_key) do nothing;
  get diagnostics queued = row_count;
  return queued;
end $$;

-- When the person marks a refill as picked up, family who want refill alerts hear about it.
create function public.on_refill_picked_up() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.notices (user_id, family_member_id, kind, dedupe_key, data, send_at)
  select new.user_id, f.id, 'refill_done', concat_ws(':', 'refill_done', new.id, new.last_filled, f.id),
         jsonb_build_object('pharmacy', pr.name), public.daytime_send_at(p.timezone)
  from public.profiles p
  join public.family_members f on f.user_id = p.id and f.sms_opt_in and 'refills' = any (f.alerts)
  left join public.providers pr on pr.user_id = new.user_id and pr.npi = new.pharmacy_npi
  where p.id = new.user_id and p.plan = 'family'
  on conflict (dedupe_key) do nothing;
  return null;
end $$;

create trigger medications_refill_picked_up
  after update of last_filled on public.medications
  for each row
  when (old.last_filled is not null and new.last_filled > old.last_filled)
  execute function public.on_refill_picked_up();

-- When an appointment reminder goes out, family who want appointment alerts get their own copy.
create function public.queue_family_appointment_copies(reminder_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare
  queued int;
begin
  insert into public.notices (user_id, family_member_id, kind, dedupe_key, data)
  select r.user_id, f.id, 'appointment', concat_ws(':', 'appointment', r.id, f.id), jsonb_build_object('starts_at', a.starts_at)
  from public.reminders r
  join public.appointments a on a.id = r.appointment_id
  join public.profiles p on p.id = r.user_id
  join public.family_members f on f.user_id = r.user_id and f.sms_opt_in and 'appointments' = any (f.alerts)
  where r.id = any (reminder_ids) and a.status = 'scheduled' and a.starts_at > now() and p.plan = 'family'
  on conflict (dedupe_key) do nothing;
  get diagnostics queued = row_count;
  return queued;
end $$;

-- The sender takes a batch of due notices, so two runs never send the same one twice.
create function public.claim_due_notices(max_rows int default 100)
returns table (
  notice_id        uuid,
  user_id          uuid,
  family_member_id uuid,
  kind             text,
  data             jsonb,
  send_at          timestamptz,
  attempts         int,
  phone            text,
  sms_opt_in       boolean,
  recipient_name   text,
  owner_name       text,
  timezone         text,
  plan             text
)
language sql security definer set search_path = public as $$
  with due as (
    select n.id
    from public.notices n
    where n.send_at <= now()
      and (n.status = 'pending'
           or (n.status = 'sending' and n.claimed_at < now() - interval '15 minutes' and n.attempts < 3))
    order by n.send_at
    limit max_rows
    for update skip locked
  ), claimed as (
    update public.notices n
       set status = 'sending', attempts = n.attempts + 1, claimed_at = now()
      from due
     where n.id = due.id
    returning n.*
  )
  select c.id, c.user_id, c.family_member_id, c.kind, c.data, c.send_at, c.attempts,
         case when c.family_member_id is null then p.phone else f.phone end,
         case when c.family_member_id is null then p.sms_opt_in else f.sms_opt_in end,
         case when c.family_member_id is null then p.full_name else f.name end,
         p.full_name, p.timezone, p.plan
  from claimed c
  join public.profiles p on p.id = c.user_id
  left join public.family_members f on f.id = c.family_member_id;
$$;

-- internal functions: only the server runs them
revoke execute on function public.queue_refill_notices() from public, anon, authenticated;
revoke execute on function public.queue_family_appointment_copies(uuid[]) from public, anon, authenticated;
revoke execute on function public.claim_due_notices(int) from public, anon, authenticated;
grant execute on function public.queue_refill_notices() to service_role;
grant execute on function public.queue_family_appointment_copies(uuid[]) to service_role;
grant execute on function public.claim_due_notices(int) to service_role;

-- the website's sign-in roles reach the new tables (row-level security still limits each person to their own)
grant select, insert, update, delete on public.family_members, public.notices to authenticated, service_role;
