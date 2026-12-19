-- Complete COD return-to-origin handling only after a parcel is inspected.
-- The restock event remains provider-neutral; the catalog adapter performs the
-- external inventory mutation after this durable handoff.

CREATE TABLE IF NOT EXISTS public.cod_rto_inspections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id text NOT NULL,
  order_id text NOT NULL,
  shipment_id uuid NOT NULL REFERENCES public.delivery_logistics_shipments(id) ON DELETE RESTRICT,
  delivery_event_id uuid NOT NULL REFERENCES public.delivery_logistics_events(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  restock_status text NOT NULL DEFAULT 'not_requested' CHECK (restock_status IN ('not_requested', 'pending', 'queued', 'completed', 'failed')),
  notes text,
  inspected_by text,
  inspected_at timestamptz,
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, delivery_event_id),
  UNIQUE (organization_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS cod_rto_inspections_status_idx
  ON public.cod_rto_inspections (organization_id, status, restock_status, created_at);

ALTER TABLE public.cod_rto_inspections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS cod_rto_inspections_service_all ON public.cod_rto_inspections;
CREATE POLICY cod_rto_inspections_service_all ON public.cod_rto_inspections
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.record_cod_rto_inspection(
  p_organization_id text,
  p_delivery_event_id uuid,
  p_status text,
  p_restock_after_inspection boolean DEFAULT true,
  p_idempotency_key text DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_inspected_by text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  event_row public.delivery_logistics_events%ROWTYPE;
  shipment_row public.delivery_logistics_shipments%ROWTYPE;
  inspection_row public.cod_rto_inspections%ROWTYPE;
  normalized_status text := lower(trim(p_status));
  event_key text := COALESCE(NULLIF(trim(p_idempotency_key), ''), format('cod-rto-inspection:%s', p_delivery_event_id::text));
  next_restock_status text;
BEGIN
  IF nullif(trim(p_organization_id), '') IS NULL OR p_delivery_event_id IS NULL THEN
    RAISE EXCEPTION 'COD RTO inspection identity is required';
  END IF;
  IF normalized_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'unsupported COD RTO inspection status: %', p_status;
  END IF;

  SELECT * INTO event_row
  FROM public.delivery_logistics_events
  WHERE id = p_delivery_event_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('handled', false, 'reason', 'delivery_event_not_found');
  END IF;

  SELECT * INTO shipment_row
  FROM public.delivery_logistics_shipments
  WHERE id = event_row.shipment_id
    AND organization_id = trim(p_organization_id);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('handled', false, 'reason', 'shipment_not_found');
  END IF;

  next_restock_status := CASE
    WHEN normalized_status = 'approved' AND COALESCE(p_restock_after_inspection, true) THEN 'pending'
    ELSE 'not_requested'
  END;

  INSERT INTO public.cod_rto_inspections (
    organization_id, order_id, shipment_id, delivery_event_id, status,
    restock_status, notes, inspected_by, inspected_at, idempotency_key, updated_at
  ) VALUES (
    trim(p_organization_id), shipment_row.order_id, shipment_row.id, event_row.id,
    normalized_status, next_restock_status, p_notes, p_inspected_by, now(), event_key, now()
  )
  ON CONFLICT (organization_id, delivery_event_id) DO UPDATE SET
    status = EXCLUDED.status,
    restock_status = CASE
      WHEN EXCLUDED.restock_status = 'pending' AND public.cod_rto_inspections.restock_status IN ('not_requested', 'failed') THEN 'pending'
      ELSE public.cod_rto_inspections.restock_status
    END,
    notes = EXCLUDED.notes,
    inspected_by = EXCLUDED.inspected_by,
    inspected_at = EXCLUDED.inspected_at,
    updated_at = now()
  RETURNING * INTO inspection_row;

  IF inspection_row.status = 'approved' AND inspection_row.restock_status = 'pending' THEN
    INSERT INTO public.outbox_events (aggregate_type, aggregate_id, event_type, payload)
    VALUES (
      'cod_order', inspection_row.order_id, 'cod.rto.restock.requested',
      jsonb_build_object(
        'organization_id', inspection_row.organization_id,
        'order_id', inspection_row.order_id,
        'shipment_id', inspection_row.shipment_id,
        'delivery_event_id', inspection_row.delivery_event_id,
        'inspection_id', inspection_row.id,
        'requires_provider_restock', true
      )
    )
    ON CONFLICT DO NOTHING;

    UPDATE public.cod_rto_inspections
    SET restock_status = 'queued', updated_at = now()
    WHERE id = inspection_row.id AND restock_status = 'pending';
  END IF;

  UPDATE public.background_jobs
  SET status = 'completed', progress = 100, completed_at = now(),
      result = jsonb_build_object('inspection_id', inspection_row.id, 'status', inspection_row.status)
  WHERE job_type = 'fulfillment.cod_rto_inspection'
    AND payload->>'delivery_event_id' = inspection_row.delivery_event_id::text
    AND status IN ('queued', 'running');

  RETURN jsonb_build_object(
    'handled', true,
    'inspection_id', inspection_row.id,
    'status', inspection_row.status,
    'restock_status', (SELECT restock_status FROM public.cod_rto_inspections WHERE id = inspection_row.id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_cod_rto_inspection(text, uuid, text, boolean, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_cod_rto_inspection(text, uuid, text, boolean, text, text, text) TO service_role;
