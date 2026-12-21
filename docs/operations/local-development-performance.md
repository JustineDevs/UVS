# Local development performance

UVS has one supported local startup path: the bounded storefront plus
Cloudflare Worker stack. This keeps the two processes coordinated, applies the
resource limits, and prevents stale standalone processes from being mistaken
for the current app.

## Commands

| Need | Command |
| --- | --- |
| Start the local app | `pnpm dev` |
| Webpack diagnostic comparison | `pnpm dev:webpack` |
| Turbopack trace and fetch logging | `pnpm dev:trace` |
| Remove recreatable build/cache output | `pnpm storage:prune` |
| Inspect the bounded stack | `pnpm diagnose:dev-memory` |

The canonical command binds the storefront to `127.0.0.1:3000` and Wrangler
to `127.0.0.1:8787`, using the existing supervisor memory, CPU, and
process-count limits.

## Turbopack controls

The web app uses Next.js 16's Turbopack worker-thread runtime strategy,
automatic memory eviction, and garbage collection. Its development root is
`apps/web`, which reduces filesystem watching to the app graph while the
workspace packages remain available through `transpilePackages`.

Use `pnpm dev:webpack` as the control run when investigating a Turbopack-only
regression. Use `pnpm dev:trace` for a short reproduction; it enables
`NEXT_TURBOPACK_TRACING` and detailed development fetch logging. The generated
trace is local output and is ignored by git.

`pnpm storage:prune` only removes safe-to-recreate workspace output, including
the Turborepo cache, Next development/build output, Wrangler temporary output,
and test reports. It does not touch dependencies, environment files, or source
files.

## Operational rule

Use `pnpm dev` for normal UI, content, Worker-backed route, and checkout work.
Use `pnpm dev:webpack` or `pnpm dev:trace` only for a focused diagnostic run;
they are not alternate stack startup commands.
