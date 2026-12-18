-- A permanent record of every agreement to the Terms of Use and Medical Disclaimer:
-- who agreed, their email at the time, which version, the exact words, and when.
-- People can add their own agreement and read it back, but can never edit or delete one.
-- If an account is deleted, the record stays (with the email) as proof of the agreement.

create table if not exists public.terms_agreements (
  id bigint generated always as identity primary key,
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  email text default (auth.jwt() ->> 'email'),
  version text not null,
  agreement_text text not null,
  agreed_at timestamptz not null default now(),
  recorded_at timestamptz not null default now(),
  user_agent text
);

create index if not exists terms_agreements_user_id_idx on public.terms_agreements (user_id);

alter table public.terms_agreements enable row level security;

drop policy if exists "add my own agreement" on public.terms_agreements;
create policy "add my own agreement" on public.terms_agreements
  for insert to authenticated
  with check (user_id = auth.uid() and email = (auth.jwt() ->> 'email'));

drop policy if exists "read my own agreements" on public.terms_agreements;
create policy "read my own agreements" on public.terms_agreements
  for select to authenticated
  using (user_id = auth.uid());

-- No update or delete policy: once saved, an agreement can't be changed by the person who made it.
revoke update, delete on public.terms_agreements from anon, authenticated;
grant select, insert on public.terms_agreements to authenticated;
grant all on public.terms_agreements to service_role;
