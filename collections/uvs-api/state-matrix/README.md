# UVS commerce state matrix

This is a local-only Bruno collection for non-linear commerce transitions. It covers:

- duplicate HitPay webhook delivery;
- a completed HitPay webhook arriving after a cancellation-shaped case;
- Pancake order updates delivered with different timestamps;
- COD and HitPay checkout gating before any provider mutation.
- a browser return with out-of-order payment query parameters;
- local simulated cancellation before a late webhook.

The request scripts match the implementation contract: HitPay uses an HMAC-SHA256 hex digest over the exact raw JSON body in `Hitpay-Signature`; Pancake callbacks use an exact callback token header. The late-callback case creates a local gateway attempt, cancels it through the local-only stress route, then delivers the signed callback and asserts the terminal cancellation is preserved. No production URL, credential, shop ID, or customer data is included.

## Run locally

The repository runner reads the local-only credentials from `.env.local`, creates a private temporary Bruno environment, and deletes it after the run. Run:

```bash
pnpm test:api:state-matrix
```

The Worker must be listening on `http://127.0.0.1:8787`. Connection refusal is reported as an infrastructure failure, not a passing state result.

## Safety

The matrix uses synthetic IDs and a read-only lookup of one mapped preview catalog variation to create local-only simulated orders. It must only be run with the local environment. Do not point `environments/local.bru` at a deployed Worker. The runner checks that all platform migrations are applied before starting; it never applies migrations automatically.
