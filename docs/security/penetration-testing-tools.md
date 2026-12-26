# UVS penetration-testing tools

UVS keeps penetration testing outside the storefront and Worker runtime. The project-local
security-tooling checkout is ignored by Git and runs as a separate Docker stack.

## Installed tooling

- **Strix 1.8.1**: local AI-assisted pentest CLI, installed at `~/.strix/bin/strix`, with its
  sandbox image pulled by the official installer.
- **ARTEX**: self-hosted AI pentest console, checked out at `.security-tools/artex` from the
  `BaaRai/ARTEX` repository. Its checkout carries the upstream AGPL-3.0 license; it is not
  bundled into UVS application code.
- **Strix agent skills**: installed from `usestrix/strix` and recorded in `skills-lock.json`.

## Strix against the UVS checkout

The wrapper defaults to a local, non-interactive quick scan. It requires Docker plus a Groq key and
never commits scan output:

```bash
printf 'GROQ_API_KEY=%s\n' "$GROQ_API_KEY" > .security-tools/groq.env
chmod 600 .security-tools/groq.env
pnpm security:strix
```

Results are written under `strix_runs/`. A local path is mounted writable by Strix, so run against
a clean checkout or a disposable worktree when the scan is allowed to modify files. For the current
dirty UVS worktree, use a read-only review or a separate clean worktree first.

## ARTEX local console

The wrapper generates local-only credentials and maps ARTEX away from UVS's existing ports:

```bash
pnpm security:artex:init
pnpm security:artex:config
pnpm security:artex:up
pnpm security:artex:health
```

Open `http://127.0.0.1:9787`. The recording proxy is `127.0.0.1:9788`. ARTEX uses the same Groq
key through its OpenAI-compatible endpoint; the wrapper injects it at runtime without placing it
in the ARTEX `.env` file. Stop the stack with:

```bash
pnpm security:artex:down
```

The local stack uses its own PostgreSQL volume and does not connect to UVS Supabase, the Worker,
or production services by default. Only test targets you own or are authorized to assess, and
keep any target scope inside the tool's approval and budget controls.

## CI posture

The existing UVS security workflow remains the default PR gate. Strix scans are not enabled on
every pull request automatically because they require an LLM key, Docker-in-Docker support, and
an explicit spend budget. Add those secrets and a deliberate workflow trigger before enabling
the optional Strix CI skill.
