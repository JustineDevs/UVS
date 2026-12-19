-- Connect delivery collection/remittance events to the unified payment ledger.

CREATE OR REPLACE FUNCTION public.record_cod_payment_event(
  p_organization_id text,
  p_order_id text,
  p_event text,
  p_amount_minor bigint DEFAULT NULL,
  p_currency text DEFAULT 'PHP',
  p_idempotency_key text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  payment_row public.payment_attempts%ROWTYPE;
  next_collection_state text;
  next_status text;
  ledger_transaction_id uuid;
  normalized_event text := lower(trim(p_event));
  amount_minor bigint;
  event_key text;
BEGIN
  IF nullif(trim(p_organization_id), '') IS NULL OR nullif(trim(p_order_id), '') IS NULL THEN
    RAISE EXCEPTION 'COD payment organization and order are required';
  END IF;
  IF normalized_event NOT IN ('collect', 'settle', 'cancel') THEN
    RAISE EXCEPTION 'unsupported COD payment event: %', p_event;
  END IF;

  SELECT * INTO payment_row
  FROM public.payment_attempts
  WHERE organization_id = trim(p_organization_id)
    AND order_id = trim(p_order_id)
    AND payment_method = 'cod'
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('handled', false, 'reason', 'cod_payment_not_found');
  END IF;

  amount_minor := COALESCE(p_amount_minor, payment_row.amount_minor);
  IF amount_minor IS NULL OR amount_minor <= 0 THEN
    RAISE EXCEPTION 'COD payment amount is required';
  END IF;

  IF normalized_event = 'collect' THEN
    IF payment_row.collection_state NOT IN ('cod_pending', 'collected') THEN
      IF payment_row.collection_state IN ('cancelled', 'failed', 'refunded', 'settled') THEN
        RETURN jsonb_build_object('handled', false, 'reason', 'invalid_collection_state', 'state', payment_row.collection_state);
      END IF;
      RAISE EXCEPTION 'invalid COD collection transition: %', payment_row.collection_state;
    END IF;
    next_collection_state := 'collected';
    next_status := 'completed';
  ELSIF normalized_event = 'settle' THEN
    IF payment_row.collection_state = 'settled' THEN
      RETURN jsonb_build_object('handled', true, 'state', 'settled', 'payment_attempt_id', payment_row.id);
    END IF;
    IF payment_row.collection_state <> 'collected' THEN
      RAISE EXCEPTION 'COD payment must be collected before settlement: %', payment_row.collection_state;
    END IF;
    next_collection_state := 'settled';
    next_status := 'completed';
  ELSE
    IF payment_row.collection_state IN ('settled', 'refunded') THEN
      RETURN jsonb_build_object('handled', false, 'reason', 'payment_already_settled');
    END IF;
    next_collection_state := 'cancelled';
    next_status := 'cancelled';
  END IF;

  event_key := COALESCE(NULLIF(trim(p_idempotency_key), ''),
    format('cod:%s:%s', payment_row.id::text, normalized_event));

  UPDATE public.payment_attempts
  SET collection_state = next_collection_state,
      status = next_status,
      checkout_state = CASE WHEN next_collection_state IN ('collected', 'settled') THEN 'completed' ELSE 'needs_review' END,
      finalized_at = CASE WHEN next_collection_state IN ('collected', 'settled', 'cancelled') THEN now() ELSE finalized_at END,
      updated_at = now(),
      provider_payload = COALESCE(provider_payload, '{}'::jsonb) || COALESCE(p_metadata, '{}'::jsonb)
  WHERE id = payment_row.id;

  IF normalized_event IN ('collect', 'settle') THEN
    ledger_transaction_id := public.record_payment_ledger_transaction(
      trim(p_organization_id),
      payment_row.id,
      event_key,
      amount_minor,
      lower(trim(COALESCE(p_currency, payment_row.currency, 'PHP'))),
      'cod.' || normalized_event,
      CASE WHEN normalized_event = 'collect' THEN 'courier_cash' ELSE 'merchant_cash' END,
      CASE WHEN normalized_event = 'collect' THEN 'customer_receivable' ELSE 'courier_cash' END,
      COALESCE(p_metadata, '{}'::jsonb) || jsonb_build_object('payment_method', 'cod')
    );
  END IF;

  RETURN jsonb_build_object(
    'handled', true,
    'state', next_collection_state,
    'payment_attempt_id', payment_row.id,
    'ledger_transaction_id', ledger_transaction_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_cod_payment_event(text, text, text, bigint, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_cod_payment_event(text, text, text, bigint, text, text, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.apply_delivery_event_to_cod_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE shipment_row public.delivery_logistics_shipments%ROWTYPE;
BEGIN
  IF NEW.event_status IS NULL OR lower(trim(NEW.event_status)) NOT IN ('delivered', 'returned', 'return_to_sender', 'cancelled') THEN
    RETURN NEW;
  END IF;
  SELECT * INTO shipment_row FROM public.delivery_logistics_shipments WHERE id = NEW.shipment_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  PERFORM public.record_cod_payment_event(
    shipment_row.organization_id,
    shipment_row.order_id,
    CASE WHEN lower(trim(NEW.event_status)) = 'delivered' THEN 'collect' ELSE 'cancel' END,
    CASE WHEN shipment_row.cod_amount IS NULL THEN NULL ELSE round(shipment_row.cod_amount * 100)::bigint END,
    'PHP',
    format('delivery:%s:%s', NEW.id::text, lower(trim(NEW.event_status))),
    jsonb_build_object('delivery_event_id', NEW.id, 'delivery_status', NEW.event_status)
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS delivery_event_cod_payment_lifecycle ON public.delivery_logistics_events;
CREATE TRIGGER delivery_event_cod_payment_lifecycle
  AFTER INSERT ON public.delivery_logistics_events
  FOR EACH ROW EXECUTE FUNCTION public.apply_delivery_event_to_cod_payment();

CREATE OR REPLACE FUNCTION public.apply_courier_remit_to_cod_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE shipment_row public.delivery_logistics_shipments%ROWTYPE;
BEGIN
  IF NEW.direction <> 'remit' OR NEW.shipment_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO shipment_row FROM public.delivery_logistics_shipments WHERE id = NEW.shipment_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  PERFORM public.record_cod_payment_event(
    shipment_row.organization_id,
    shipment_row.order_id,
    'settle',
    round(NEW.amount * 100)::bigint,
    'PHP',
    format('courier-remit:%s', NEW.id::text),
    jsonb_build_object('courier_cash_ledger_id', NEW.id, 'courier_id', NEW.courier_id)
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS courier_remit_cod_payment_lifecycle ON public.delivery_courier_cash_ledger;
CREATE TRIGGER courier_remit_cod_payment_lifecycle
  AFTER INSERT ON public.delivery_courier_cash_ledger
  FOR EACH ROW EXECUTE FUNCTION public.apply_courier_remit_to_cod_payment();
