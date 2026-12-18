-- =====================================================================
-- Clara: lab results and Visit Mode
-- Run after the earlier migrations, the same way (SQL Editor > New query > Run).
-- =====================================================================

-- Private file storage: lab report PDFs and photos, and visit recordings while they're
-- being transcribed. Files live under a folder named for the person's account id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'health-files', 'health-files', false, 52428800,  -- 50 MB
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp',
        'audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/x-m4a']
)
on conflict (id) do nothing;

create policy "own health files: read" on storage.objects for select to authenticated
  using (bucket_id = 'health-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own health files: upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'health-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own health files: delete" on storage.objects for delete to authenticated
  using (bucket_id = 'health-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- The server reads files with full access, so a row may only point at files in its owner's folder.
create function public.paths_owned(owner uuid, paths text[]) returns boolean
  language sql immutable set search_path = '' as
  $$ select coalesce(bool_and(p like owner::text || '/%' and p not like '%..%'), false) from unnest(paths) as p $$;

-- ---------- lab reports ----------
create table public.lab_reports (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  status       text not null default 'uploaded' check (status in ('uploaded', 'reading', 'ready', 'failed')),
  files        text[] not null check (cardinality(files) between 1 and 10),
  constraint lab_files_owned check (public.paths_owned(user_id, files)),
  report       jsonb,
  lab          text,
  collected_on date,
  error        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index lab_reports_user on public.lab_reports (user_id, created_at desc);
create trigger lab_reports_updated_at before update on public.lab_reports
  for each row execute function public.set_updated_at();

-- ---------- visits ----------
create table public.visits (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  status           text not null default 'recording'
                   check (status in ('recording', 'uploaded', 'transcribing', 'summarizing', 'ready', 'failed')),
  provider_name    text check (provider_name is null or length(provider_name) <= 200),
  provider_npi     text check (provider_npi is null or provider_npi ~ '^\d{10}$'),
  consent_at       timestamptz not null,         -- when the person confirmed everyone agreed to recording
  started_at       timestamptz not null default now(),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  audio_path       text,                         -- cleared once the audio is deleted
  constraint visit_audio_owned check (audio_path is null or public.paths_owned(user_id, array[audio_path])),
  transcript       jsonb,                        -- [{ speaker, text, start, end }]
  recap            jsonb,
  checked          text[] not null default '{}', -- plan steps the person has ticked off
  error            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index visits_user on public.visits (user_id, started_at desc);
create trigger visits_updated_at before update on public.visits
  for each row execute function public.set_updated_at();

-- The debrief chat. Written by the server (it has to call Claude anyway); read by the person.
create table public.visit_messages (
  id         uuid primary key default gen_random_uuid(),
  visit_id   uuid not null references public.visits (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null check (role in ('user', 'assistant')),
  content    text not null check (length(content) <= 20000),
  created_at timestamptz not null default now()
);
create index visit_messages_visit on public.visit_messages (visit_id, created_at);

-- ---------- privacy: each person reaches only their own ----------
alter table public.lab_reports enable row level security;
alter table public.visits enable row level security;
alter table public.visit_messages enable row level security;

create policy "own lab reports" on public.lab_reports for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own visits" on public.visits for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "read own visit messages" on public.visit_messages for select to authenticated
  using (user_id = (select auth.uid()));
