-- Keep the legacy home fallback isolated by organization, like the canonical CMS pages.
ALTER TABLE public.storefront_home_content
  ADD COLUMN IF NOT EXISTS organization_id text;

DO $$
DECLARE
  fallback_org text;
BEGIN
  SELECT id INTO fallback_org FROM public.organizations ORDER BY created_at LIMIT 1;
  IF fallback_org IS NOT NULL THEN
    UPDATE public.storefront_home_content
    SET organization_id = COALESCE(fallback_org, 'default')
    WHERE organization_id IS NULL;
  END IF;
END $$;

UPDATE public.storefront_home_content
SET organization_id = 'default'
WHERE organization_id IS NULL;

ALTER TABLE public.storefront_home_content
  ALTER COLUMN organization_id SET NOT NULL;

ALTER TABLE public.storefront_home_content
  DROP CONSTRAINT IF EXISTS storefront_home_content_pkey;

ALTER TABLE public.storefront_home_content
  ADD CONSTRAINT storefront_home_content_pkey PRIMARY KEY (organization_id, id);

CREATE INDEX IF NOT EXISTS storefront_home_content_org_updated
  ON public.storefront_home_content (organization_id, updated_at DESC);
