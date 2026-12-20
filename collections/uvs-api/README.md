# UVS Worker API collection

This is the Bruno collection for the Worker boundary. It covers these
low-risk contracts before provider mutation workflows:

- Worker health
- Pancake-backed product listing
- Idempotent empty-cart creation
- Storefront home and public read surfaces
- Checkout validation and customer order/receipt authorization boundaries
- Unauthenticated admin authorization boundaries
- Read-only CMS page administration boundary

Open this directory in Bruno Desktop or use the configured Bruno MCP server.
Use `Development` for local work, `Preview` for the isolated dev environment,
and `Production` only with explicit authorization. The collection never stores
provider credentials.

Run the collection from the repository root with:

```bash
pnpm test:api
```

For a one-command local run, including temporary Worker startup and cleanup,
use:

```bash
pnpm test:api:local
```

The local runner reuses a healthy Worker when one is already listening and
never enables Pancake order creation.

State-transition races and provider callbacks are isolated in `state-matrix/`
and run with:

```bash
pnpm test:api:state-matrix:local
```

This command starts or reuses the same safety-pinned local Worker as
`pnpm test:api:local`, then removes only the temporary Worker it started.

Run one storefront payment-return smoke request with:

```bash
pnpm test:api:ui-smoke
```

The repeated state matrix keeps payment and webhook transitions on the Worker;
the UI smoke is intentionally a single page request so Next development
compilation cannot obscure backend failures.
