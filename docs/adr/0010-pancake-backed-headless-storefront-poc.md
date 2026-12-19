# ADR-0010: Validate a Pancake-Backed Headless Storefront Before Migration

Status: Historical POC record; superseded by the current runtime contract in
`docs/architecture/cms-topology.md` and the Pancake integration runbooks.

The disposable POC tree and `.env.webcake` credential file were removed after
approval. Its verified implementation now lives behind the retained Webcake
catalog, webhook, checkout, and tracking boundaries described in ADR-0011.

**Status:** Historical validation record; implementation is now maintained in the Worker  
**Date:** 2026-12-04  
**Updated:** 2026-12-05  
**Deciders:** Project owner and engineering team  
**Owner:** Project owner

## Context

The client performs daily commerce operations inside Pancake/Webcake, including
products, inventory, customers, orders, CRM, POS, and order-status processing.
The client prefers the visual design and customer experience of the internal UVS
storefront and wants to keep the internal admin and operational interface.

Pancake provides an Open API for products, inventory, customers, orders, and
other shop data. It also provides webhooks for product, inventory, customer,
order, and e-invoice changes. The proposed architecture is therefore a custom
UVS storefront backed by Pancake rather than a second internally-owned commerce
system.

The isolated proof of concept passed the integration boundary checks and the
approved implementation now provides the same boundary in the UVS Worker. The
system proves that UVS can:

- authenticate to Pancake without exposing credentials to the browser;
- read a shop and a product/catalog slice through the Open API;
- receive a Pancake webhook over a public HTTPS endpoint;
- validate and queue webhook work;
- update a local read model or cache;
- show a newly added or changed product in a separate storefront page; and
- recover missed changes through an API-based reconciliation request.

## Decision

At decision time, the team built an isolated proof of concept under:

```text
prototypes/pancake-headless-storefront/
```

The proof of concept contained its own application boundary, dependencies,
environment example, fixtures, and README. Local POC credentials will be loaded
from a temporary, untracked `.env.webcake` file. That file is for local POC use
only and must be deleted after validation. It must never be committed, copied
into browser code, or treated as the production secret store.

It did not import production storefront routes, mutate production database
tables, or change the existing UVS runtime.

The proof of concept used this flow:

```text
Pancake Open API
        ├── initial product read
        └── reconciliation read

Pancake webhook
        ▼
POC HTTPS webhook receiver
        ▼
validated event queue
        ▼
local product read model
        ▼
POC storefront page
```

Pancake remains the source of truth for products and commerce data. The POC
may keep a local projection for fast reads, but it must not become a competing
commerce database.

The client approved proceeding with the headless storefront plan. Pancake
remains the operational source of truth; UVS owns the storefront presentation,
server-side read projection, webhook inbox, reconciliation state, and internal
admin controls.

## Implementation evidence

- The Preview Worker is deployed with the Pancake catalog routes. Production
  deployment remains pending the real production organization identifier,
  production catalog binding, and stable DNS cutover.
- Public webhook ingress returns `202` and deduplicates replayed event IDs.
- Both separated Supabase projects have all current migrations applied with no
  pending migrations. They currently contain no Pancake shop binding or CMS
  page projection, so catalog and CMS delivery are intentionally not claimed
  as onboarded.
- The full backend suite, typecheck, lint, contract checks, and production web
  build passed. The critical dependency audit count is zero.
- Product projection processing remains dependent on successful Worker-to-
  Pancake upstream transport; failed attempts are persisted and retried rather
  than exposed as partial catalog state.

## Alternatives Considered

### Option 1: Isolated Pancake-backed headless storefront POC (CHOSEN and completed)

**Pros:**

- Validates the riskiest integration assumptions before production changes.
- Preserves the client's preferred UVS design.
- Keeps Pancake as the operational source of truth.
- Makes webhook delivery, retries, API limits, and field mapping observable.
- Limits failure scope to a disposable file tree.

**Cons:**

- Requires a temporary duplicate implementation.
- Requires public HTTPS access for webhook testing.
- Does not prove every commerce workflow immediately.

### Option 2: Integrate Pancake directly into the existing UVS application

**Pros:**

- Faster first visual result.
- Reuses existing pages and components immediately.

**Cons:**

- Mixes unverified external API assumptions into production code.
- Makes rollback and cleanup harder.
- Risks creating a partial dual-source-of-truth architecture.

### Option 3: Continue operating UVS as an independent commerce backend

**Pros:**

- Maximum control over internal data and workflows.
- No external commerce API dependency for core reads.

**Cons:**

- Duplicates the client's existing Pancake operations.
- Requires ongoing product, stock, customer, order, and POS synchronization.
- Preserves the complexity and resource cost that motivated this review.

### Option 4: Use the Webcake-hosted storefront directly

**Pros:**

- Lowest custom integration effort.
- Native alignment with Pancake/Webcake operations.

**Cons:**

- Loses control over the client's preferred UVS storefront design.
- Does not satisfy the requirement to own the customer-facing experience.

## Tradeoffs

**Optimizing for:**

- Client continuity inside Pancake/Webcake.
- Full control of the UVS storefront experience.
- Low-risk validation before migration.
- One commerce source of truth.
- Lower long-term internal commerce complexity.

**Sacrificing:**

- Some independence from Pancake.
- Immediate control over every commerce primitive.
- The simplicity of an entirely local development environment.

## Consequences

### Positive

- Staff continue using Pancake/Webcake for their existing operations.
- UVS can provide the custom storefront experience.
- Product changes can reach UVS through webhooks instead of constant polling.
- UVS can use local projections for fast storefront reads.
- The migration can be rejected without damaging production code.

### Negative

- UVS depends on Pancake API availability, limits, and payload contracts.
- Webhook delivery requires a public HTTPS endpoint.
- The integration must handle duplicate, stale, delayed, and missed events.
- Pancake-specific money, pagination, and status semantics require explicit adapters.

### Risks and mitigations

| Risk | Mitigation |
|---|---|
| Webhook delivery failure | Return `2xx` quickly, queue work, retry locally, and reconcile through the API |
| Duplicate or stale events | Use source record IDs, event IDs, and update timestamps |
| API rate limits | Central client, bounded concurrency, caching, backoff, and incremental sync |
| Credential exposure | Keep API keys only in the server/Worker environment |
| Incomplete product mapping | Create an explicit field-mapping contract and fixture tests |
| Pancake outage | Serve safe cached data and show operational status where appropriate |
| Currency mismatch | Centralize Pancake money normalization before rendering or writing orders |
| Scope expansion | Prove products and inventory first; defer checkout and orders until the read path works |

## POC Acceptance Criteria

- [ ] API credentials are never sent to browser code.
- [ ] `.env.webcake` is untracked, absent from commits, and deleted after the POC.
- [ ] POC can authenticate and read a configured Pancake shop; a real shop
      binding is still required in each environment.
- [ ] POC can read the configured shop's variation endpoint; no shop is
      currently configured in either separated database.
- [x] POC exposes a public HTTPS webhook endpoint.
- [x] POC accepts Pancake webhook delivery using the configured webhook URL and
      payload contract.
- [x] POC returns `2xx` within the webhook delivery limit.
- [x] POC handles duplicate webhook delivery idempotently.
- [ ] POC ignores stale product updates.
- [ ] POC updates the local read model after a product webhook.
- [x] POC can reconcile changes by updated time through the Open API.
- [x] POC records failures without exposing secrets.
- [ ] POC has a documented setup and teardown procedure.
- [ ] POC does not modify production UVS files or database tables.

## Historical Follow-up Actions

The checklist below records the disposable POC phase. It is retained for
traceability and is not an active implementation backlog. Current operational
requirements are maintained in `docs/architecture/cms-topology.md` and
`docs/runbooks/JNT-INTEGRATION.md`.

- [ ] Create the isolated POC tree and environment contract.
- [ ] Confirm Pancake shop ID, API permissions, and test credentials with the client.
- [ ] Confirm a public HTTPS webhook route or tunnel for development.
- [ ] Implement product read and product webhook flow.
- [ ] Add fixture-based tests for mapping, duplicate events, stale events, and money values.
- [ ] Run the POC against a non-production Pancake shop or controlled test data.
- [ ] After approval, transfer only the required secret names and values to the
      official production secret store; do not commit `.env.prod` values.
- [x] Review results with the client before accepting this ADR.
- [x] Create the UVS storefront-read and admin-projection implementation.

## References

- [Pancake Open API overview](https://docs.pancake.biz/pos/st-f13/st-p1?lang=en)
- [Pancake API authentication](https://docs.pancake.biz/pos/st-f13/st-p2?lang=en)
- [Pancake developer API](https://pos.pancake.vn/developers/api/en)
- [Pancake webhook delivery](https://pos.pancake.vn/developers/api/en/webhooks)

## Revision History

- 2026-12-04: Initial proposed decision for isolated Pancake-backed storefront validation.
- 2026-12-04: Defined temporary `.env.webcake` handling for POC credentials.
