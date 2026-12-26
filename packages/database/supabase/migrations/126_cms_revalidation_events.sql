CREATE TABLE IF NOT EXISTS public.cms_revalidation_events (
  event_id text PRIMARY KEY,
  event_type text NOT NULL CHECK (event_type IN ('content.publish', 'content.unpublish', 'content.archive')),
  payload_hash text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

CREATE INDEX IF NOT EXISTS cms_revalidation_events_received_at_idx
  ON public.cms_revalidation_events (received_at DESC);

ALTER TABLE public.cms_revalidation_events ENABLE ROW LEVEL SECURITY;
