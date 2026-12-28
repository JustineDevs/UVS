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
  latest merge. It reported commit
  `fed51398283844a70af19648d9106cc731f436b5`.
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

- CMS/admin authenticated mutation flows were not submitted because no admin
  OAuth session was supplied to the interactive browser. The unauthenticated
  admin boundary was checked and redirected to login.
- POS add/edit/delete forms were inspected, but no mutation was submitted from
  the interactive POS because the browser required action-time confirmation.
  The Preview catalog and product-management read path were verified.
- Strix did not provide a security review because its trial/billing entitlement
  had expired. Snyk and Socket configuration checks passed where configured,
  but that is not equivalent to a provider-backed vulnerability scan.
- Separate Preview/Production deployment access controls, CMS webhook
  registration, and external secret rotation remain deployment-owner tasks;
  repository code cannot prove those external settings.

These are explicit evidence limits, not claims that the paths are broken.
