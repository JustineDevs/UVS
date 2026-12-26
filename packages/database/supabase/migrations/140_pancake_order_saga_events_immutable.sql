-- Saga events are the append-only command ledger. Delivery metadata is updated
-- by consumers, but the event identity and payload must never be rewritten.
create or replace function public.prevent_pancake_order_saga_event_mutation()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'pancake_order_saga_events_append_only';
  end if;
  if new.organization_id is distinct from old.organization_id
     or new.saga_id is distinct from old.saga_id
     or new.event_type is distinct from old.event_type
     or new.event_version is distinct from old.event_version
     or new.payload is distinct from old.payload
     or new.occurred_at is distinct from old.occurred_at then
    raise exception 'pancake_order_saga_events_immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists pancake_order_saga_events_append_only
  on public.pancake_order_saga_events;
create trigger pancake_order_saga_events_append_only
before update or delete on public.pancake_order_saga_events
for each row execute function public.prevent_pancake_order_saga_event_mutation();
