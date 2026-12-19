# Dependency Audit Triage

Generated from the production readiness pass on 2026-08-10 and refreshed on
2026-12-14. This document is deliberately explicit: a triaged advisory is not
the same as a fixed advisory.
The release workflow fails on any production high or critical advisory.

## Current status

- Critical production advisories: 0.
- Production application advisories: 0 high, 0 moderate, 0 low after the
  `sanitize-html`, React Router, and Vite resolutions.
- Full-workspace audit: 0 high, 5 moderate, 0 low. The remaining findings are
  confined to development-only tooling chains and are not shipped in the
  storefront or Worker bundles.
- The direct `zod` production dependency and vulnerable transitive Wrangler
  toolchain packages were upgraded or constrained to patched versions.
- `react-router` has a resolver/peer mismatch in the workspace: the resolved
  optional package is 8.x while the applications use React 18. This must be
  resolved by upgrading the owning dependency or retaining its compatible
  major, not by suppressing the peer warning.

## Actions

- FIXED: Next.js upgraded to the patched 15.5.21 line.
- FIXED: next-auth upgraded to the patched 4.24.15 line.
- FIXED: protobufjs and tar are pinned to patched lines through workspace
  overrides.
- FIXED: the SBOM workflow no longer ignores audit or license failures.
- VERIFIED: no high or critical production advisory remains, and no high or
  critical full-workspace advisory remains.

## Quality scans

- React Doctor: 0 source errors, 100 actionable warnings; generated `.next-dev`
  source maps are excluded from the source scan. The analyzer's known Zod 4
  compatibility warnings are reported separately; the warning budget is 102.
- Knip: clean under the current `knip.json` workspace configuration.
- `pnpm audit --prod`: no production advisories remain.

## Ship decision

`pnpm audit --prod --audit-level high` is green. The remaining five moderate
full-workspace findings are development-tool advisories and remain
isolated from the shipped runtime; they should be rechecked when Wrangler,
Storybook, React Doctor, or Changesets are next upgraded. Hosted/browser and
external-integration proof remain deployment concerns rather than local-tree
findings.
