-- Tenant-aware policies for direct application-role access. Worker service_role
-- remains the only role used by the integration runtime; app.organization_id is
-- set by trusted callers before any authenticated direct query.
do $$ declare table_name text; begin
  foreach table_name in array array['pancake_catalog_shop_bindings','pancake_catalog_read_projection','pancake_catalog_event_inbox'] loop
    execute format('drop policy if exists %I_tenant_authenticated on public.%I', table_name, table_name);
    execute format('create policy %I_tenant_authenticated on public.%I for all to authenticated using (organization_id = nullif(current_setting(''app.organization_id'', true), '''')) with check (organization_id = nullif(current_setting(''app.organization_id'', true), ''''))', table_name, table_name);
  end loop;
end $$;
