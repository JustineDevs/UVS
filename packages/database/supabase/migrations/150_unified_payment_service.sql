-- Unified payment lifecycle. Order creation and money collection are separate.
-- COD remains asynchronous; gateway payments may authorize or capture at checkout.

ALTER TABLE public.payment_attempts
  ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'cod',
  ADD COLUMN IF NOT EXISTS collection_state text NOT NULL DEFAULT 'cod_pending',
  ADD COLUMN IF NOT EXISTS risk_state text NOT NULL DEFAULT 'not_checked',
  ADD COLUMN IF NOT EXISTS settlement_reference text,
  ADD COLUMN IF NOT EXISTS settled_at timestamptz;

ALTER TABLE public.payment_attempts
  DROP CONSTRAINT IF EXISTS payment_attempts_payment_method_check;
ALTER TABLE public.payment_attempts
  ADD CONSTRAINT payment_attempts_payment_method_check
  CHECK (payment_method IN ('cod', 'gateway'));

ALTER TABLE public.payment_attempts
  DROP CONSTRAINT IF EXISTS payment_attempts_collection_state_check;
ALTER TABLE public.payment_attempts
  ADD CONSTRAINT payment_attempts_collection_state_check
  CHECK (collection_state IN ('cod_pending', 'authorizing', 'authorized', 'captured', 'collected', 'settled', 'failed', 'cancelled', 'refunded'));

ALTER TABLE public.payment_attempts
  DROP CONSTRAINT IF EXISTS payment_attempts_risk_state_check;
ALTER TABLE public.payment_attempts
  ADD CONSTRAINT payment_attempts_risk_state_check
  CHECK (risk_state IN ('not_checked', 'passed', 'blocked', 'review'));

UPDATE public.payment_attempts
SET payment_method = CASE WHEN provider = 'cod' THEN 'cod' ELSE 'gateway' END,
    collection_state = CASE
      WHEN status IN ('completed', 'paid') THEN 'collected'
      WHEN status IN ('cancelled', 'expired', 'failed') THEN 'cancelled'
      ELSE CASE WHEN provider = 'cod' THEN 'cod_pending' ELSE 'authorizing' END
    END
WHERE payment_method = 'cod' AND provider <> 'cod';

CREATE UNIQUE INDEX IF NOT EXISTS payment_attempts_order_payment_method_once
  ON public.payment_attempts (order_id, payment_method)
  WHERE order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS payment_attempts_collection_state_idx
  ON public.payment_attempts (organization_id, collection_state, updated_at DESC);

COMMENT ON COLUMN public.payment_attempts.payment_method IS 'Unified method: cod or gateway; provider remains the adapter identity.';
COMMENT ON COLUMN public.payment_attempts.collection_state IS 'Money state, independent from order fulfillment state.';

CREATE TABLE IF NOT EXISTS public.payment_ledger_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id text NOT NULL,
  payment_attempt_id uuid NOT NULL REFERENCES public.payment_attempts(id) ON DELETE RESTRICT,
  idempotency_key text NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL,
  event_type text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS public.payment_ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id uuid NOT NULL REFERENCES public.payment_ledger_transactions(id) ON DELETE RESTRICT,
  account text NOT NULL CHECK (account IN ('customer_receivable', 'gateway_clearing', 'courier_cash', 'merchant_cash', 'refunds_payable')),
  direction text NOT NULL CHECK (direction IN ('debit', 'credit')),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (transaction_id, account, direction)
);

CREATE INDEX IF NOT EXISTS payment_ledger_transactions_attempt_idx
  ON public.payment_ledger_transactions (organization_id, payment_attempt_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payment_ledger_entries_account_idx
  ON public.payment_ledger_entries (account, created_at DESC);

ALTER TABLE public.payment_ledger_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_ledger_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payment_ledger_transactions_service_all ON public.payment_ledger_transactions;
CREATE POLICY payment_ledger_transactions_service_all ON public.payment_ledger_transactions
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS payment_ledger_entries_service_all ON public.payment_ledger_entries;
CREATE POLICY payment_ledger_entries_service_all ON public.payment_ledger_entries
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.record_payment_ledger_transaction(
  p_organization_id text,
  p_payment_attempt_id uuid,
  p_idempotency_key text,
  p_amount_minor bigint,
  p_currency text,
  p_event_type text,
  p_debit_account text,
  p_credit_account text,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  transaction_id uuid;
BEGIN
  INSERT INTO public.payment_ledger_transactions (
    organization_id, payment_attempt_id, idempotency_key, amount_minor,
    currency, event_type, metadata
  ) VALUES (
    trim(p_organization_id), p_payment_attempt_id, trim(p_idempotency_key),
    p_amount_minor, lower(trim(p_currency)), trim(p_event_type),
    COALESCE(p_metadata, '{}'::jsonb)
  )
  ON CONFLICT (organization_id, idempotency_key)
  DO UPDATE SET metadata = public.payment_ledger_transactions.metadata
  RETURNING id INTO transaction_id;

  INSERT INTO public.payment_ledger_entries (
    transaction_id, account, direction, amount_minor, currency
  ) VALUES
    (transaction_id, trim(p_debit_account), 'debit', p_amount_minor, lower(trim(p_currency))),
    (transaction_id, trim(p_credit_account), 'credit', p_amount_minor, lower(trim(p_currency)))
  ON CONFLICT (transaction_id, account, direction) DO NOTHING;

  INSERT INTO public.outbox_events (aggregate_type, aggregate_id, event_type, payload)
  VALUES (
    'payment_attempt', p_payment_attempt_id::text, 'payment.ledger.recorded',
    jsonb_build_object('transaction_id', transaction_id, 'event_type', p_event_type)
  )
  ON CONFLICT DO NOTHING;

  RETURN transaction_id;
END;
$$;

COMMENT ON TABLE public.payment_ledger_transactions IS 'Canonical payment transactions; each transaction must have one debit and one credit entry.';
COMMENT ON TABLE public.payment_ledger_entries IS 'Double-entry payment ledger. Entries are append-only and service-role managed.';

ALTER TABLE public.pancake_order_read_projection
  DROP CONSTRAINT IF EXISTS pancake_order_read_projection_payment_method_check;
ALTER TABLE public.pancake_order_read_projection
  ADD CONSTRAINT pancake_order_read_projection_payment_method_check
  CHECK (payment_method IN ('cod', 'gateway'));
