-- COD is the only supported payment method. Remove empty provider-era
-- storage that has no remaining application reader or writer.
DROP TABLE IF EXISTS public.cms_payment_links CASCADE;
DROP TABLE IF EXISTS public.payment_nango_connections CASCADE;
DROP TABLE IF EXISTS public.payment_provider_artifacts CASCADE;
DROP TABLE IF EXISTS public.payment_receipts CASCADE;
DROP TABLE IF EXISTS public.payment_webhook_security_events CASCADE;
DROP TABLE IF EXISTS public.payment_refund_audit CASCADE;
DROP TABLE IF EXISTS public.payment_settlement_records CASCADE;
DROP TABLE IF EXISTS public.admin_invoice_lifecycle_events CASCADE;
DROP TABLE IF EXISTS public.admin_invoices CASCADE;
