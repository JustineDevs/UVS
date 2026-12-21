-- Keep webhook health and replay state isolated to the owning organization.
-- Existing rows remain NULL because their tenant cannot be inferred safely.
ALTER TABLE public.payment_webhook_events
  ADD COLUMN IF NOT EXISTS organization_id text;

CREATE INDEX IF NOT EXISTS idx_payment_webhook_events_organization_received
  ON public.payment_webhook_events (organization_id, received_at DESC);
