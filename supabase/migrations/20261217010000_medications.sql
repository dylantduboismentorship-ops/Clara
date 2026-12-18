-- =====================================================================
-- Clara: the person's medication list (prescriptions, over-the-counter, supplements)
-- Run after 20261217000000_clara_init.sql, the same way (SQL Editor > New query > Run).
-- =====================================================================

create table public.medications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (length(name) between 1 and 200),
  ingredients jsonb not null default '[]'::jsonb check (jsonb_typeof(ingredients) = 'array'),  -- [{ rxcui, name }]
  dose        text check (dose is null or length(dose) <= 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index medications_user on public.medications (user_id);
create trigger medications_updated_at before update on public.medications
  for each row execute function public.set_updated_at();

alter table public.medications enable row level security;

create policy "own medications" on public.medications for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
