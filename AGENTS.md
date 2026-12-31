# Repository agent instructions

Before modifying this repository, read `docs/CODING_RULES.md` and the Customer architecture invariant in `docs/PROJECT_CONTEXT.md`. The shared Customer application invariant applies to every coding agent: VT AUTO and all partners share one Customer deployment, UI and business logic; only the listed branding configuration and security-driven restrictions may differ. Never duplicate vehicle data or images. Keep T-auto private and preserve branding data on routine rollback. Follow `docs/white-label-rollout.md` for deployment gates; Origin is not authentication.

## Production Architecture
- **Official stack:** Supabase Edge Function `vtauto-api`, Supabase PostgreSQL (`yagemqvxkgowmjemzxzo`), Vercel (`main`-only), and Cloudflare R2.
- **Decommissioned:** Render and Neon are decommissioned. Never delete `gara-bot-server/` — it is required to build `supabase/functions/vtauto-api/index.ts`.

## Database & Migration Safeguards
- Production Postgres is **Supabase (`yagemqvxkgowmjemzxzo`, `VT_DB_URL` / `TARGET_DATABASE_URL`)**; never target legacy Neon `DATABASE_URL`.
- Production `public.users.id` is `UUID` and `public.users.role` is `enum public.user_role`. All migrations and local test schemas must match `UUID` + `user_role`.

## Git Workflow Rules
- Avoid unnecessary checkpoint commits and do not commit after every minor modification.
- Use descriptive commit messages; group related changes into meaningful commits.
- Prefer one final commit per completed feature and use squash merges for completed feature branches into `main`.
- Preserve production history and rollback points; never rewrite published `main` history.
- Exclude generated build artifacts (`*.tsbuildinfo`, `dist/`) and temporary test screenshots/reports from commits.
- Production-only Vercel deployments: `vercel.json` enables automatic deployments only for `main` (`git.deploymentEnabled`); test feature branches on localhost and never create extra Vercel projects or change production domains/env vars.

## AI project memory and proactive discovery
Before substantial work, read and follow `docs/AI_PROJECT_BRAIN.md` in addition to the existing repository rules. Proactively evaluate relevant GitHub projects, agent skills, MCP integrations and automation before writing new systems; prefer the simplest verified solution. After meaningful corrections, failures or discoveries, update the document's Lessons log with verified reusable guidance. Treat private data and production approvals according to the existing security and deployment rules; do not install or deploy tools automatically.
