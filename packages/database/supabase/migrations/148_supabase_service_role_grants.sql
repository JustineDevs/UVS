-- Supabase server integrations use the secret key through the service_role.
-- RLS remains the browser boundary; these grants only restore the privileges
-- required by server-side REST/storage helpers and Worker-side integrations.

grant usage on schema public to service_role;
grant select, insert, update, delete, truncate, references, trigger
  on all tables in schema public to service_role;
grant usage, select, update
  on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges for role postgres in schema public
  grant select, insert, update, delete, truncate, references, trigger on tables
  to service_role;
alter default privileges for role postgres in schema public
  grant usage, select, update on sequences to service_role;
alter default privileges for role postgres in schema public
  grant execute on functions to service_role;
