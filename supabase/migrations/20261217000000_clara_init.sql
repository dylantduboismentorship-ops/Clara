-- =====================================================================
-- Clara: accounts, care team, appointments and reminders
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
--
-- Privacy: every table has row-level security. A signed-in person can only
-- ever read or change their own rows. Reminders are scheduled by the database
-- itself and sent by the server (service role), never by the browser.
-- =====================================================================

-- ---------- helpers ----------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------- profiles: one per account ----------
create table public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  full_name        text,
  phone            text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),  -- E.164, e.g. +18135550123
  sms_opt_in       boolean not null default false,
  sms_opt_in_at    timestamptz,
  sms_consent_text text,                                   -- the exact consent wording they agreed to
  timezone         text not null default 'America/New_York',
  calendar_app     text check (calendar_app in ('apple', 'google', 'outlook', 'office365', 'yahoo', 'other')),
  reminder_offsets text[] not null default '{1d,2h}'
                   check (reminder_offsets <@ array['1w', '3d', '1d', 'morning', '2h', '30m']),
  channels         text[] not null default '{text}'
                   check (channels <@ array['text', 'email', 'call']),
  search_area      text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- stamp the moment someone opts in to texts (and clear it when they opt out)
create or replace function public.stamp_sms_opt_in() returns trigger
language plpgsql as $$
begin
  if new.sms_opt_in and (tg_op = 'INSERT' or not old.sms_opt_in) then
    new.sms_opt_in_at := now();
  elsif not new.sms_opt_in then
    new.sms_opt_in_at := null;
  end if;
  return new;
end $$;

create trigger profiles_sms_opt_in before insert or update of sms_opt_in on public.profiles
  for each row execute function public.stamp_sms_opt_in();

-- every new account gets a profile automatically
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- providers: the doctors, practices and pharmacies they linked ----------
create table public.providers (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  npi        text not null check (npi ~ '^[0-9]{10}$'),
  kind       text not null check (kind in ('doctor', 'practice', 'pharmacy')),
  name       text not null,
  specialty  text,
  address    text,
  city       text,
  state      text,
  zip        text,
  phone      text,
  created_at timestamptz not null default now(),
  unique (user_id, npi)
);

-- ---------- appointments ----------
create table public.appointments (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  provider_npi text,
  title        text not null,
  reason       text,
  starts_at    timestamptz not null,
  duration_min int not null default 60 check (duration_min between 5 and 600),
  location     text,
  notes        text,
  status       text not null default 'scheduled' check (status in ('scheduled', 'cancelled', 'completed')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index appointments_user_start on public.appointments (user_id, starts_at);
create trigger appointments_updated_at before update on public.appointments
  for each row execute function public.set_updated_at();

-- ---------- reminders: one row per (appointment, channel, when) ----------
create table public.reminders (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users (id) on delete cascade,
  appointment_id      uuid not null references public.appointments (id) on delete cascade,
  channel             text not null check (channel in ('text', 'email', 'call')),
  offset_id           text not null,
  send_at             timestamptz not null,
  status              text not null default 'pending'
                      check (status in ('pending', 'sending', 'sent', 'failed', 'missed', 'skipped')),
  attempts            int not null default 0,
  claimed_at          timestamptz,
  sent_at             timestamptz,
  provider_message_id text,
  error               text,
  created_at          timestamptz not null default now(),
  unique (appointment_id, channel, offset_id, send_at)
);

create index reminders_due on public.reminders (send_at) where status in ('pending', 'sending');

-- when a reminder should go out, in the person's own time zone
create or replace function public.reminder_send_at(starts_at timestamptz, offset_id text, tz text)
returns timestamptz language sql stable as $$
  select case offset_id
    when '1w'      then starts_at - interval '7 days'
    when '3d'      then starts_at - interval '3 days'
    when '1d'      then starts_at - interval '1 day'
    when '2h'      then starts_at - interval '2 hours'
    when '30m'     then starts_at - interval '30 minutes'
    when 'morning' then (date_trunc('day', starts_at at time zone tz) + interval '8 hours') at time zone tz
  end
$$;

-- (re)build the upcoming reminders for one appointment from the person's current settings.
-- Already-sent reminders are kept as history; only not-yet-sent ones are rebuilt.
create or replace function public.schedule_reminders(appt_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.appointments;
  p public.profiles;
begin
  delete from public.reminders where appointment_id = appt_id and status = 'pending';

  select * into a from public.appointments where id = appt_id;
  if a.id is null or a.status <> 'scheduled' then return; end if;

  select * into p from public.profiles where id = a.user_id;
  if p.id is null then return; end if;

  insert into public.reminders (user_id, appointment_id, channel, offset_id, send_at)
  select a.user_id, a.id, ch, off, public.reminder_send_at(a.starts_at, off, p.timezone)
  from unnest(p.channels) as ch, unnest(p.reminder_offsets) as off
  where ch = 'text'                                                -- texting is wired up first; email & calls come next
    and public.reminder_send_at(a.starts_at, off, p.timezone) > now()
    and public.reminder_send_at(a.starts_at, off, p.timezone) < a.starts_at
  on conflict (appointment_id, channel, offset_id, send_at) do nothing;
end $$;

create or replace function public.on_appointment_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.schedule_reminders(new.id);
  return null;
end $$;

create trigger appointments_schedule_reminders
  after insert or update of starts_at, status on public.appointments
  for each row execute function public.on_appointment_change();

-- changing reminder settings reschedules every upcoming appointment
create or replace function public.on_profile_prefs_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.schedule_reminders(a.id)
  from public.appointments a
  where a.user_id = new.id and a.status = 'scheduled' and a.starts_at > now();
  return null;
end $$;

create trigger profiles_reschedule_reminders
  after update of reminder_offsets, channels, timezone on public.profiles
  for each row
  when (old.reminder_offsets is distinct from new.reminder_offsets
        or old.channels is distinct from new.channels
        or old.timezone is distinct from new.timezone)
  execute function public.on_profile_prefs_change();

-- the sender takes a batch of due reminders, so two runs never send the same one twice
create or replace function public.claim_due_reminders(max_rows int default 100)
returns table (
  reminder_id    uuid,
  user_id        uuid,
  channel        text,
  offset_id      text,
  send_at        timestamptz,
  attempts       int,
  phone          text,
  sms_opt_in     boolean,
  full_name      text,
  timezone       text,
  starts_at      timestamptz,
  appt_status    text
)
language sql security definer set search_path = public as $$
  with due as (
    select r.id
    from public.reminders r
    where r.send_at <= now()
      and (r.status = 'pending'
           or (r.status = 'sending' and r.claimed_at < now() - interval '15 minutes' and r.attempts < 3))
    order by r.send_at
    limit max_rows
    for update skip locked
  ), claimed as (
    update public.reminders r
       set status = 'sending', attempts = r.attempts + 1, claimed_at = now()
      from due
     where r.id = due.id
    returning r.*
  )
  select c.id, c.user_id, c.channel, c.offset_id, c.send_at, c.attempts,
         p.phone, p.sms_opt_in, p.full_name, p.timezone, a.starts_at, a.status
  from claimed c
  join public.appointments a on a.id = c.appointment_id
  join public.profiles p on p.id = c.user_id;
$$;

-- ---------- row-level security: everyone sees only their own data ----------
alter table public.profiles     enable row level security;
alter table public.providers    enable row level security;
alter table public.appointments enable row level security;
alter table public.reminders    enable row level security;

create policy "read own profile"   on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "own providers" on public.providers for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "own appointments" on public.appointments for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- reminders are read-only for people; only the database and the server write them
create policy "read own reminders" on public.reminders for select to authenticated using (user_id = (select auth.uid()));

-- internal functions: not callable from the browser
revoke execute on function public.claim_due_reminders(int) from public, anon, authenticated;
revoke execute on function public.schedule_reminders(uuid) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(int) to service_role;
grant execute on function public.schedule_reminders(uuid) to service_role;
