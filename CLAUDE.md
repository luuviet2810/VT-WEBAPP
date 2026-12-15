# Repository instructions

Read and follow `AGENTS.md`, `docs/CODING_RULES.md` and the Customer architecture invariant in `docs/PROJECT_CONTEXT.md` before making changes. VT AUTO and all partners must share one Customer deployment and implementation. Follow the production approval and data-preserving rollback gates in `docs/white-label-rollout.md`.

## Architecture & Decommissioned Infrastructure
- **Official production stack:** Supabase Edge Function `vtauto-api`, Supabase PostgreSQL (`yagemqvxkgowmjemzxzo`), Vercel (`main`-only), and Cloudflare R2.
- **Decommissioned:** Render and Neon are decommissioned. Never delete `gara-bot-server/` — its source code is bundled via `scripts/build-edge-function.mjs` into `supabase/functions/vtauto-api/index.ts`.

## Database & Migration Safeguards
- Production Postgres is **Supabase (`yagemqvxkgowmjemzxzo`)**, reached via `VT_DB_URL` / `TARGET_DATABASE_URL` — NEVER `.env`'s legacy Neon `DATABASE_URL`.
- Production `public.users.id` is `UUID` (not `TEXT`) and `public.users.role` is `enum public.user_role` (`admin`, `staff`, `partner`). Always match these exact types in migrations and local test schemas.
- Always run production SQL via `scripts/migration/run_sql.mjs` (which rejects `neon.tech` hosts) or Supabase SQL Editor.

## Git Workflow
- Avoid unnecessary checkpoint commits; do not commit after every minor modification.
- Use descriptive commit messages and group related changes into meaningful commits.
- Prefer one final commit per completed feature and squash-merge completed feature branches into `main`.
- Preserve production history and rollback points; never rewrite or force-push `main`.
- Production-only Vercel deployments: `vercel.json` enables automatic deployments only for `main` (`git.deploymentEnabled`); test feature branches on localhost and do not generate Vercel Preview deployments.
