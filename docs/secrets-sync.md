# Syncing secrets with Doppler or Infisical

This repo reads configuration from process environment at runtime. Use a secrets manager to inject the same keys in every environment without committing values.

## Doppler

1. Create a project with configs `dev`, `staging`, `production`.
2. Import the explicit Preview or Production block from `.env.example` and set
   the corresponding runtime names in the target environment file.
3. Local: install the Doppler CLI and run `doppler run -- pnpm run dev` from the repo root, or sync a local `.env.local` with `doppler secrets download --no-file --format env > .env.local` when allowed by your policy.

## Infisical

1. Create a project and environments (e.g. `dev`, `prod`).
2. Add secrets matching the runtime names in the selected environment file.
3. Local: use the Infisical CLI to inject env for a command, or export a scoped `.env.local` for development.

## Rules

- Never commit files that contain production secrets.
- Keep `NEXT_PUBLIC_*` limited to values safe for the browser. Server-only keys (`PANCAKE_POS_API_KEY`, `SUPABASE_SECRET_KEY`, payment secrets) must not use the `NEXT_PUBLIC_` prefix.
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is the exception only for the HTTP-referrer-restricted browser key used by Maps JavaScript and Places API (New).
- Align Vercel (or your host) environment variables with the runtime names in
  `.env.production`; `.env.example` is a two-project source template, not a
  deployable dotenv file.
