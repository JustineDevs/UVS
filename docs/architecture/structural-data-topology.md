# Structural and data topology

This is the current runtime contract for the storefront, CMS, Worker, Pancake POS, and APP database. It is intentionally explicit about which patterns are implemented and which require infrastructure outside this repository.

## Request flow

```text
Storefront/CMS/POS UI
        |
        v
Worker command route -- auth + tenant boundary -- Postgres command ledger
        |                                      |
        |                                      +--> append-only saga event/outbox
        v
Pancake POS adapter -- circuit breaker -- external order
        |
        +--> webhook / reconciliation inbox -- monotonic projection --> query tables
                                                               |
                                                               v
                                                account order + CMS/POS read views
```

## Patterns in the live path

- **CQRS:** order creation is handled by Worker command routes; authenticated account/CMS/POS screens read projections, never the provider directly.
- **Event sourcing boundary:** `pancake_order_saga_events` is the append-only order-command ledger. It is not presented as the complete business history; provider webhook events remain the authoritative fulfillment evidence.
- **Outbox:** the initial `order.create.requested` event is written in the same database transaction as the saga acceptance row. The protected `pancake-order-saga-outbox` sweep claims due events with a lease, publishes an idempotent event-id queue job, acknowledges only successful queue delivery, and backs off failed attempts.
- **Saga orchestration:** `pancake_order_sagas` records accepted, externally-created, projected, and failed states. A retry with the same tenant/idempotency key resumes an external order instead of creating a duplicate.
- **Choreography:** Pancake webhook and reconciliation inbox events update catalog/order projections independently. No UI request is allowed to coordinate provider and projection writes.
- **Cache-aside:** product detail data uses Next cache-aside with bounded revalidation. Checkout and order commands bypass that cache and validate current Worker projections.
- **Circuit breaker:** provider order calls fail fast after repeated transient failures and recover through a half-open probe. The breaker is instance-local; the durable saga is the cross-instance source of truth.
- **Write-behind projection:** Pancake catalog and order data are consumed into APP read projections. A stale projection is surfaced as unavailable/pending rather than silently treated as current.

## Deliberate boundaries

- **Edge database replication:** public CMS/catalog reads select the `app-read` database role. It uses `APP_READ_REPLICA_HYPERDRIVE` when deliberately configured and otherwise falls back to the primary APP connection. Commands, checkout, webhooks, and authenticated order reads remain on `app` so a replica can never become an order authority. Public reads also use Cloudflare's edge cache when available, with bounded origin cache headers and origin fallback.
- **Write-through cache:** public storefront metadata uses a narrow write-through path: the Worker commits the durable metadata mutation on `app`, then mirrors the successful public response into edge cache. Orders and inventory are deliberately excluded; a cache write can never become their authority.
- **Public tracking:** retired. Order status is authenticated under `/account/orders`; legacy public tracking routes are not a current authority.
- **Payment semantics:** COD remains payment-pending until fulfillment confirms collection. E-wallet/card flows must use their own payment-confirmed transition and must not reuse COD copy.

## Safety rules

1. Every command is tenant-scoped and idempotent.
2. Provider keys remain Worker-only; CMS/browser clients receive projections and safe error codes.
3. External success without projection success is a resumable `external_created` saga, never a second provider create.
4. Projection reads are bounded and status-aware; stale or failed reconciliation is visible as a controlled unavailable state.
5. OpenAPI and route manifests are generated from the current route tree and checked in CI.

## Additional reliability controls

- **Idempotency and replay control:** customer commands, CMS mutations, webhooks, and queue jobs carry bounded idempotency or event identifiers. A changed payload under an existing key is rejected rather than replayed.
- **Leases and backoff:** saga outbox claims, catalog reconciliation, delivery attempts, and background jobs use database-guarded leases or retry timestamps so concurrent workers do not duplicate work indefinitely.
- **Dead-letter isolation:** queue failures are retried per message and then sent to the configured commerce dead-letter queue without aborting unrelated batch messages.
- **Tenant and capability isolation:** the Worker derives tenant identity from authenticated or signed capabilities, scopes every projection query, and keeps provider credentials and database bindings server-side.
- **Observability and correlation:** Worker responses expose request IDs, failures retain bounded error metadata, and provider/webhook paths record durable audit or inbox evidence for reconciliation.
- **Consistency model:** Pancake owns operational commerce state; APP owns tenant-safe projections and audit state; CMS owns presentation content. UI buttons invoke commands through the Worker and never mutate a read projection directly.

## Deployment contract for the read topology

Provision a production read replica only when traffic and replication ownership justify it:

1. Create a replica or read-only connection with bounded replication lag and a documented failover owner.
2. Bind it as `APP_READ_REPLICA_HYPERDRIVE`; do not add a second database URL environment variable.
3. Verify `/readyz` reports both `app` and `app-read`; a failed replica probe must not make command writes use the replica.
4. Keep public cache TTLs shorter than the accepted content freshness window. The existing CMS webhook revalidates the Next cache; the Worker edge cache recovers through its bounded public TTL unless a provider-specific purge binding is added.

Until step 2 is configured, `app-read` deliberately falls back to the primary APP database. This is a safe degradation, not a claim that a production replica is provisioned.

The migration registry, Worker tests, OpenAPI checks, route-state checks, and browser audit are the verification surfaces for this contract.
