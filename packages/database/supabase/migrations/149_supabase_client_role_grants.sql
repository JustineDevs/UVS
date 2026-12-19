-- Supabase REST clients need table privileges before RLS policies can decide
-- whether a row is visible. Every public application table is RLS-enabled;
-- these grants do not bypass the policies defined by the earlier migrations.

grant select, insert, update, delete
  on all tables in schema public to anon, authenticated;
grant usage, select
  on all sequences in schema public to anon, authenticated;

alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to anon, authenticated;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to anon, authenticated;
