-- Checkout inventory holds are intentionally separate from retired fulfillment tables.
-- They protect the storefront checkout boundary until the external order is created.

CREATE TABLE IF NOT EXISTS public.checkout_inventory_holds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id text NOT NULL,
  idempotency_key text NOT NULL,
  order_id text,
  variant_id text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'committed', 'released')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, idempotency_key, variant_id)
);

CREATE INDEX IF NOT EXISTS checkout_inventory_holds_active_idx
  ON public.checkout_inventory_holds (organization_id, variant_id, status, expires_at)
  WHERE status = 'active';

ALTER TABLE public.checkout_inventory_holds ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS checkout_inventory_holds_service_all ON public.checkout_inventory_holds;
CREATE POLICY checkout_inventory_holds_service_all ON public.checkout_inventory_holds
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.reserve_checkout_inventory_hold(
  p_organization_id text,
  p_idempotency_key text,
  p_variant_id text,
  p_quantity integer,
  p_available_quantity integer,
  p_ttl_seconds integer DEFAULT 900
)
RETURNS public.checkout_inventory_holds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE existing public.checkout_inventory_holds%ROWTYPE;
DECLARE reserved integer;
BEGIN
  SELECT * INTO existing
  FROM public.checkout_inventory_holds
  WHERE organization_id = trim(p_organization_id)
    AND idempotency_key = trim(p_idempotency_key)
    AND variant_id = trim(p_variant_id)
  FOR UPDATE;
  IF FOUND AND existing.status = 'active' AND existing.expires_at > now() THEN RETURN existing; END IF;

  IF p_quantity <= 0 OR p_available_quantity < 0 THEN RAISE EXCEPTION 'invalid inventory hold quantity'; END IF;
  IF p_ttl_seconds < 60 OR p_ttl_seconds > 86400 THEN RAISE EXCEPTION 'invalid inventory hold TTL'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(trim(p_organization_id) || ':' || trim(p_variant_id), 0));
  SELECT coalesce(sum(quantity), 0) INTO reserved
  FROM public.checkout_inventory_holds
  WHERE organization_id = trim(p_organization_id)
    AND variant_id = trim(p_variant_id)
    AND status = 'active'
    AND expires_at > now();
  IF reserved + p_quantity > p_available_quantity THEN RAISE EXCEPTION 'insufficient checkout inventory'; END IF;

  INSERT INTO public.checkout_inventory_holds
    (organization_id, idempotency_key, variant_id, quantity, expires_at)
  VALUES
    (trim(p_organization_id), trim(p_idempotency_key), trim(p_variant_id), p_quantity,
     now() + make_interval(secs => p_ttl_seconds))
  ON CONFLICT (organization_id, idempotency_key, variant_id) DO UPDATE SET
    quantity = EXCLUDED.quantity,
    status = 'active',
    expires_at = EXCLUDED.expires_at,
    updated_at = now()
  RETURNING * INTO existing;
  RETURN existing;
END;
$$;

CREATE OR REPLACE FUNCTION public.commit_checkout_inventory_holds(
  p_organization_id text,
  p_idempotency_key text,
  p_order_id text
)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.checkout_inventory_holds
  SET status = 'committed', order_id = nullif(trim(p_order_id), ''), updated_at = now()
  WHERE organization_id = trim(p_organization_id)
    AND idempotency_key = trim(p_idempotency_key)
    AND status = 'active';
  SELECT count(*)::integer FROM public.checkout_inventory_holds
  WHERE organization_id = trim(p_organization_id) AND idempotency_key = trim(p_idempotency_key) AND status = 'committed';
$$;

CREATE OR REPLACE FUNCTION public.release_checkout_inventory_holds(
  p_organization_id text,
  p_idempotency_key text
)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.checkout_inventory_holds
  SET status = 'released', updated_at = now()
  WHERE organization_id = trim(p_organization_id)
    AND idempotency_key = trim(p_idempotency_key)
    AND status = 'active';
  SELECT count(*)::integer FROM public.checkout_inventory_holds
  WHERE organization_id = trim(p_organization_id) AND idempotency_key = trim(p_idempotency_key) AND status = 'released';
$$;

CREATE OR REPLACE FUNCTION public.expire_checkout_inventory_holds(p_limit integer DEFAULT 500)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH due AS (
    SELECT id FROM public.checkout_inventory_holds
    WHERE status = 'active' AND expires_at <= now()
    ORDER BY expires_at, id
    FOR UPDATE SKIP LOCKED
    LIMIT greatest(1, least(p_limit, 5000))
  ), released AS (
    UPDATE public.checkout_inventory_holds h
    SET status = 'released', updated_at = now()
    FROM due WHERE h.id = due.id
    RETURNING h.id
  )
  SELECT count(*)::integer FROM released;
$$;

REVOKE ALL ON FUNCTION public.reserve_checkout_inventory_hold(text, text, text, integer, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.commit_checkout_inventory_holds(text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.release_checkout_inventory_holds(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.expire_checkout_inventory_holds(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reserve_checkout_inventory_hold(text, text, text, integer, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.commit_checkout_inventory_holds(text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_checkout_inventory_holds(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.expire_checkout_inventory_holds(integer) TO service_role;
