# Bruno API workspace

This directory contains the generated Bruno collection for the UVS web API.
Open `universal-music-store-api/` in Bruno Desktop or use the official Bruno
MCP server to inspect and run requests.

## Keep the collection current

Regenerate after API route changes:

```bash
pnpm bruno:generate
pnpm bruno:generate -- --check
```

The generator discovers route handlers under `apps/web/src/app/api` and writes
plain-text `.bru` requests plus Development, Staging, and Production
environments. Review generated diffs like source code.

## Safe usage

- Use `Development` for local testing and sandbox workflows.
- Do not place secrets in committed `.bru` files or committed Bruno
  environments. Private/local/secret environment filenames are ignored by git.
- Treat Production requests as real operations. Run them only with explicit,
  verified authorization and a known-safe request.
- Bruno tests the Worker-backed application contracts; it does not bypass
  authentication, authorization, idempotency, webhook verification, or
  environment isolation.

## MCP

Codex uses the official local stdio server configured as `bruno`:

```toml
[mcp_servers.bruno]
command = "npx"
args = ["-y", "@usebruno/mcp"]
```

The server reads the local collections and can execute requests through the
Bruno CLI. Review request definitions and response data as sensitive material.
