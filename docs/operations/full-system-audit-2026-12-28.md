# UVS full-system audit — 2026-12-28

This is the current evidence record for the Preview-only audit of the UVS
Storefront, Worker API, CMS/admin surfaces, Pancake POS catalog path, and the
Storefront ↔ POS integration boundary. Production writes were not performed.

## Verified

- Preview storefront rendered the live catalog (101 products, paginated) and
  had no browser-console errors during the public route smoke pass.
- Search, quick view, add-to-cart, quantity update, cart refresh, and checkout
  redirect were exercised interactively against the Preview storefront.
- The Preview Pancake shop (`1943092442`) was inspected interactively. Its
  catalog contained the smoke fixtures and the product-management surface
  loaded successfully.
- The Worker readiness endpoint reported database connectivity, `app` and
  `app-read` roles, a ready catalog, and complete configuration after the
  latest merge. The Preview Worker deployment completed from the merged
  bridge-secret fix (`600784ea8c6d0faae78ddd602a2fbcb98776c69f`).
- The authenticated Preview admin session was verified as
  `tradergofficial@gmail.com` with the `admin` role. The Supabase Preview
  membership ledger was repaired with the missing `auth_user_id` linkage and
  verified against the matching application user.
- The Preview Worker was redeployed successfully with a dedicated
  `CMS_ADMIN_JWT_SECRET`; a direct signed-token CMS request returned `200`.
  The authenticated in-app admin builder loaded the homepage canvas, accepted a
  Hero banner block, saved it, and retained the resulting five-block draft after
  reload. No authentication bypass was introduced.
- Pancake POS product management was exercised interactively in Preview: a
  product was created with two variations, edited to
  `UVS-PREVIEW-AUDIT-EDITED`, and the edited row was verified in the product
  list. Deletion remains intentionally pending the separate action-time
  confirmation for that exact fixture.
- The post-merge dev push, release gate, security audit, and Preview Worker
  deployment completed successfully.
- Workflow mutations now require `expected_updated_at`; stale mutations return
  a conflict instead of silently bypassing optimistic concurrency. The UI
  exposes the complete configured transition set, including archive/cancel.
- Cart attachment, Pancake projection status, route contract coverage, and
  storefront outage signaling were covered by the earlier merged fixes.

## Safety boundary

The exercised data path was Preview/sandbox only. The deployment workflow
skipped the production Worker deploy and production external-integration
verification. No production order, logistics, payment, or catalog mutation was
performed.

## Evidence limits

- POS add and edit were submitted successfully. Delete is the only remaining
  interactive mutation in this fixture, and must be performed only after the
  exact-product action-time confirmation is received.
- Separate Preview/Production deployment access controls and CMS webhook
  registration remain deployment-owner configuration tasks; repository code
  cannot prove those external settings. Production settings were not changed.

These are explicit evidence limits, not claims that the paths are broken.
