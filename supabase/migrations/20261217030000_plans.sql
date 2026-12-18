-- Plans: everyone gets one free lab report and one free Visit Mode recap; paid plans are unlimited.
-- Until checkout is connected, set someone's plan by hand: Table Editor > profiles > plan.

alter table public.profiles
  add column plan             text    not null default 'free' check (plan in ('free', 'individual', 'family')),
  add column free_labs_used   integer not null default 0 check (free_labs_used >= 0),
  add column free_visits_used integer not null default 0 check (free_visits_used >= 0);

-- People can edit their own profile, but never their plan or their free-try counters.
create function public.guard_plan_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.plan <> 'free' or new.free_labs_used <> 0 or new.free_visits_used <> 0 then
        raise exception 'plan is set by the server' using errcode = '42501';
      end if;
    elsif new.plan is distinct from old.plan
       or new.free_labs_used is distinct from old.free_labs_used
       or new.free_visits_used is distinct from old.free_visits_used then
      raise exception 'plan is set by the server' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger profiles_guard_plan before insert or update on public.profiles
  for each row execute function public.guard_plan_columns();

-- The server calls this right before the costly step. One atomic statement, so two uploads at
-- once can't both get the free try. Returns false when a free account has used its try.
create function public.claim_try(who uuid, kind text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  allowed boolean;
begin
  if kind not in ('lab', 'visit') then
    raise exception 'unknown kind %', kind;
  end if;
  update public.profiles p set
    free_labs_used   = p.free_labs_used   + (case when kind = 'lab'   and p.plan = 'free' then 1 else 0 end),
    free_visits_used = p.free_visits_used + (case when kind = 'visit' and p.plan = 'free' then 1 else 0 end)
  where p.id = who
    and (p.plan <> 'free' or (case kind when 'lab' then p.free_labs_used else p.free_visits_used end) < 1)
  returning true into allowed;
  return coalesce(allowed, false);
end $$;

-- A try that didn't produce a result (blurry photo, silent recording, an outage) is given back.
create function public.refund_try(who uuid, kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles p set
    free_labs_used   = greatest(0, p.free_labs_used   - (case when kind = 'lab'   then 1 else 0 end)),
    free_visits_used = greatest(0, p.free_visits_used - (case when kind = 'visit' then 1 else 0 end))
  where p.id = who and p.plan = 'free';
end $$;

revoke execute on function public.claim_try(uuid, text) from public, anon, authenticated;
revoke execute on function public.refund_try(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_try(uuid, text) to service_role;
grant execute on function public.refund_try(uuid, text) to service_role;
