-- Keep COD return-to-origin handling durable and idempotent.
-- Inventory is not released blindly at the delivery event: fulfillment must
-- inspect the returned parcel first, then apply the provider-specific restock.

CREATE OR REPLACE FUNCTION public.enqueue_cod_rto_workflow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  shipment_row public.delivery_logistics_shipments%ROWTYPE;
  order_id text;
BEGIN
  IF lower(trim(COALESCE(NEW.event_status, ''))) NOT IN ('returned', 'return_to_sender', 'cancelled') THEN
    RETURN NEW;
  END IF;

  SELECT * INTO shipment_row
  FROM public.delivery_logistics_shipments
  WHERE id = NEW.shipment_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  order_id := nullif(trim(shipment_row.order_id), '');
  IF order_id IS NULL THEN RETURN NEW; END IF;

  INSERT INTO public.outbox_events (aggregate_type, aggregate_id, event_type, payload)
  SELECT
    'cod_order',
    order_id,
    'cod.rto.requested',
    jsonb_build_object(
      'organization_id', shipment_row.organization_id,
      'order_id', order_id,
      'shipment_id', NEW.shipment_id,
      'delivery_event_id', NEW.id,
      'delivery_status', NEW.event_status,
      'requires_inspection', true,
      'restock_after_inspection', true
    )
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.outbox_events existing
    WHERE existing.event_type = 'cod.rto.requested'
      AND existing.payload->>'delivery_event_id' = NEW.id::text
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS delivery_event_cod_rto_workflow ON public.delivery_logistics_events;
CREATE TRIGGER delivery_event_cod_rto_workflow
  AFTER INSERT ON public.delivery_logistics_events
  FOR EACH ROW EXECUTE FUNCTION public.enqueue_cod_rto_workflow();

REVOKE ALL ON FUNCTION public.enqueue_cod_rto_workflow() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enqueue_cod_rto_workflow() TO service_role;
