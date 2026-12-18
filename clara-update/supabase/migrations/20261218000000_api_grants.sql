-- Give the website's sign-in roles access to Clara's tables, the way Supabase used to do automatically.
-- Newer Supabase projects can be created without that automatic access. Row level security
-- (turned on for every table in the earlier files) still limits each person to their own rows.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to service_role;
