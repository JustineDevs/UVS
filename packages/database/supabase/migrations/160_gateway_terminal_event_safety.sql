-- Acknowledge late gateway callbacks after a payment reaches a terminal state.
-- A provider retry must not reopen or regress a cancelled, failed, settled, or
-- refunded payment, and must not remain in the webhook retry loop forever.

CREATE OR REPLACE FUNCTION public.record_gateway_payment_event(
  p_organization_id text,
  p_payment_reference text,
  p_event text,
  p_amount_minor bigint,
  p_currency text,
  p_idempotency_key text,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  payment_row public.payment_attempts%ROWTYPE;
  normalized_event text := lower(trim(p_event));
  next_state text;
  next_status text;
  ledger_transaction_id uuid;
  debit_account text;
  credit_account text;
  amount_minor bigint;
BEGIN
  IF nullif(trim(p_organization_id), '') IS NULL
     OR nullif(trim(p_payment_reference), '') IS NULL
     OR nullif(trim(p_idempotency_key), '') IS NULL THEN
    RAISE EXCEPTION 'gateway payment identity is required';
  END IF;

  IF normalized_event NOT IN ('authorized', 'captured', 'settled', 'failed', 'cancelled', 'refunded') THEN
    RAISE EXCEPTION 'unsupported gateway payment event: %', p_event;
  END IF;

  SELECT * INTO payment_row
  FROM public.payment_attempts
  WHERE organization_id = trim(p_organization_id)
    AND payment_method = 'gateway'
    AND (
      provider_payment_id = trim(p_payment_reference)
      OR provider_payload->>'provider_reference' = trim(p_payment_reference)
      OR provider_payload->>'payment_reference' = trim(p_payment_reference)
    )
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF payment_row.id IS NULL THEN
    RETURN jsonb_build_object('handled', false, 'reason', 'gateway_payment_not_found');
  END IF;

  IF p_amount_minor IS NOT NULL AND payment_row.amount_minor IS NOT NULL
     AND p_amount_minor <> payment_row.amount_minor THEN
    RAISE EXCEPTION 'gateway payment amount mismatch';
  END IF;
  IF p_currency IS NOT NULL AND payment_row.currency IS NOT NULL
     AND upper(trim(p_currency)) <> upper(trim(payment_row.currency)) THEN
    RAISE EXCEPTION 'gateway payment currency mismatch';
  END IF;

  -- Terminal-state handling is deliberately explicit. A new provider event
  -- may arrive after cancellation or failure because redirects, webhooks, and
  -- provider settlement are not ordered. Acknowledge it without mutation so
  -- the inbox is processed and the provider does not retry forever.
  IF payment_row.collection_state IN ('cancelled', 'failed') THEN
    IF normalized_event IN ('failed', 'cancelled') THEN
      RETURN jsonb_build_object('handled', true, 'duplicate', true, 'state', payment_row.collection_state);
    END IF;
    RETURN jsonb_build_object('handled', true, 'ignored', true, 'reason', 'payment_terminal', 'state', payment_row.collection_state);
  END IF;

  IF normalized_event = 'authorized' THEN
    IF payment_row.collection_state IN ('authorized', 'captured', 'settled', 'refunded') THEN
      RETURN jsonb_build_object('handled', true, 'duplicate', true, 'state', payment_row.collection_state);
    END IF;
    IF payment_row.collection_state <> 'authorizing' THEN
      RAISE EXCEPTION 'invalid gateway authorization transition: %', payment_row.collection_state;
    END IF;
    next_state := 'authorized';
    next_status := 'awaiting_completion';
  ELSIF normalized_event = 'captured' THEN
    IF payment_row.collection_state IN ('captured', 'settled', 'refunded') THEN
      RETURN jsonb_build_object('handled', true, 'duplicate', true, 'state', payment_row.collection_state);
    END IF;
    IF payment_row.collection_state NOT IN ('authorizing', 'authorized') THEN
      RAISE EXCEPTION 'invalid gateway capture transition: %', payment_row.collection_state;
    END IF;
    next_state := 'captured';
    next_status := 'completed';
  ELSIF normalized_event = 'settled' THEN
    IF payment_row.collection_state IN ('settled', 'refunded') THEN
      RETURN jsonb_build_object('handled', true, 'duplicate', true, 'state', payment_row.collection_state);
    END IF;
    IF payment_row.collection_state <> 'captured' THEN
      RAISE EXCEPTION 'gateway payment must be captured before settlement: %', payment_row.collection_state;
    END IF;
    next_state := 'settled';
    next_status := 'completed';
  ELSIF normalized_event = 'refunded' THEN
    IF payment_row.collection_state = 'refunded' THEN
      RETURN jsonb_build_object('handled', true, 'duplicate', true, 'state', payment_row.collection_state);
    END IF;
    IF payment_row.collection_state NOT IN ('captured', 'settled') THEN
      RAISE EXCEPTION 'gateway payment must be captured before refund: %', payment_row.collection_state;
    END IF;
    next_state := 'refunded';
    next_status := 'refunded';
  ELSE
    -- A failure/cancellation after capture or settlement is also late. It is
    -- acknowledged without moving a paid payment backward.
    IF payment_row.collection_state IN ('captured', 'settled', 'refunded') THEN
      RETURN jsonb_build_object('handled', true, 'ignored', true, 'reason', 'payment_terminal', 'state', payment_row.collection_state);
    END IF;
    IF payment_row.collection_state NOT IN ('authorizing', 'authorized') THEN
      RAISE EXCEPTION 'invalid gateway cancellation/failure transition: %', payment_row.collection_state;
    END IF;
    next_state := CASE WHEN normalized_event = 'failed' THEN 'failed' ELSE 'cancelled' END;
    next_status := CASE WHEN normalized_event = 'failed' THEN 'failed' ELSE 'cancelled' END;
  END IF;

  UPDATE public.payment_attempts
  SET collection_state = next_state,
      status = next_status,
      checkout_state = next_state,
      provider_payload = COALESCE(provider_payload, '{}'::jsonb) || COALESCE(p_metadata, '{}'::jsonb),
      webhook_last_event_id = trim(p_idempotency_key),
      webhook_last_status = normalized_event,
      finalized_at = CASE WHEN next_state IN ('failed', 'cancelled', 'refunded', 'settled') THEN now() ELSE finalized_at END,
      updated_at = now()
  WHERE id = payment_row.id;

  IF payment_row.order_id IS NOT NULL THEN
    IF normalized_event IN ('captured', 'settled') THEN
      UPDATE public.pancake_order_read_projection
         SET payment_status = 'paid',
             storefront_status = CASE WHEN storefront_status = 'pending_payment' THEN 'paid' ELSE storefront_status END,
             updated_at = now()
       WHERE organization_id = trim(p_organization_id) AND external_order_id = payment_row.order_id;
    ELSIF normalized_event IN ('failed', 'cancelled') THEN
      UPDATE public.pancake_order_read_projection
         SET payment_status = 'failed',
             storefront_status = CASE WHEN storefront_status = 'pending_payment' THEN 'cancelled' ELSE storefront_status END,
             updated_at = now()
       WHERE organization_id = trim(p_organization_id) AND external_order_id = payment_row.order_id;
    END IF;
  END IF;

  amount_minor := COALESCE(p_amount_minor, payment_row.amount_minor);
  IF normalized_event IN ('captured', 'settled', 'refunded') AND amount_minor IS NOT NULL AND amount_minor > 0 THEN
    debit_account := CASE normalized_event WHEN 'captured' THEN 'gateway_clearing' WHEN 'settled' THEN 'merchant_cash' ELSE 'refunds_payable' END;
    credit_account := CASE normalized_event WHEN 'captured' THEN 'customer_receivable' ELSE 'gateway_clearing' END;
    ledger_transaction_id := public.record_payment_ledger_transaction(
      trim(p_organization_id), payment_row.id, 'gateway:' || trim(p_idempotency_key),
      amount_minor, COALESCE(lower(trim(p_currency)), lower(payment_row.currency), 'php'),
      'gateway.' || normalized_event, debit_account, credit_account,
      COALESCE(p_metadata, '{}'::jsonb) || jsonb_build_object('payment_method', 'gateway')
    );
  END IF;

  RETURN jsonb_build_object('handled', true, 'duplicate', false, 'payment_attempt_id', payment_row.id, 'state', next_state, 'ledger_transaction_id', ledger_transaction_id);
END;
$$;

REVOKE ALL ON FUNCTION public.record_gateway_payment_event(text, text, text, bigint, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_gateway_payment_event(text, text, text, bigint, text, text, jsonb) TO service_role;
