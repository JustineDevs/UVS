# Skills runbook (repo root `skills-lock.json`)

`skills-lock.json` pins skill packages by GitHub source and hash. This repo does not vendor `.agent/skills/*`; use the lock file as the registry of what the agent should load for a given task.

| Skill (lock key)       | Typical use                                                 | Local run / artifact                                                                                                                                                                            |
| ---------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `e2e-testing`          | Playwright, POM, CI                                         | `pnpm test:e2e` (repo root)                                                                                                                                                                     |
| `dogfood`              | Exploratory QA, screenshots                                 | `scripts/stress-test/dogfood-output/` + `agent-browser`                                                                                                                                                 |
| `design-with-taste`    | UI feel, motion, one primary action                         | `scripts/stress-test/checklist.md` + storefront `globals.css`                                                                                                                                           |
| `core-engineering`     | OOP, SOLID, clean code                                      | `scripts/stress-test/checklist.md`                                                                                                                                                                      |
| `owasp-security`       | OWASP, dependency audit                                     | `pnpm stress-test` (audit phase)                                                                                                                                                                |
| _stress-test (all)_    | Full test suite (lint, security, audit, unit, E2E, dogfood) | `pnpm stress-test`                                                                                                                                                                              |
| `ui-ux-pro-max`        | Favicon / touch-icon / manifest sizing                      | `apps/web/public/icons/*`, regenerate: `pnpm --filter @universal-music-store/web generate:icons` (source: `public/Universal Music Store Logo Design (abstract).png` at repo root if present)    |
| `context-engineering`  | Token-efficient prompts, XML bundles, SoT, `[RULE_*]`       | Use the checked-in `docs/` and repository instructions as the source of truth; the old `.cursor` vendor tree is not part of the current runtime. |

Install or update locked skills with your org’s skill installer; verify hashes against `skills-lock.json` after updates.
