# White-label rollout and verification

**Status: not production-ready or approved for deployment.** Production database, role access, hosting configuration, backups, deployment triggers and real R2 round trips require verification. Do not apply migration, merge or deploy without separate explicit approval.

## Permanent architecture

One shared Customer application and deployment serves VT AUTO and all partners: routes, layouts, components, styles, cards, filters, detail pages, galleries, responsive behavior and business logic must remain common. Brand configuration may vary only name, logo, slogan, favicon, contact and social details, domain, SEO metadata and optional colors; security restrictions may be configurable. Shared inventory, prices, specifications, options, visibility, status and underlying images must not be duplicated or diverge. Signed URLs may differ between requests for the same object. No additional Vercel project or domain purchase is needed for preview.

T-auto must remain a private draft with `status = 'draft'`, `enabled = false`, and `origin IS NULL`. Preview is administrator-issued, short-lived, noindex and uses the shared inventory APIs. The preview tab uses the existing Admin application origin to render the same Customer code; a production build/configuration check is still required to establish deployment parity.

## Customer requests

The Customer UI disables requests for partner sites and previews. The anonymous legacy endpoint rejects preview bearer credentials and disallowed browser Origin headers, but **Origin is not authentication**: a caller can omit or forge it. These checks do not provide tenant isolation or trustworthy tenant attribution. Do not enable partner requests until a separately reviewed, enforceable attribution and authorization design is implemented. Confirm every real legacy origin before applying origin filtering; incorrect configuration could break VT AUTO requests.

## Pre-deployment gates

1. Obtain authorized read-only evidence of the actual deployed backend and database target, considering `VT_DB_URL` takes precedence over `DATABASE_URL`; do not infer live settings from local files. Identify migration history, existing table/schema and T-auto state, RLS, owners, grants, role membership, sequence access and BYPASSRLS. Treat `CREATE TABLE IF NOT EXISTS` and `ON CONFLICT DO NOTHING` as non-reconciling: an existing table or row may not match the migration.
2. Verify effective backend role access. If the table does not exist, production reads cannot prove access to it: reproduce the actual role, grants, sequence privileges and RLS policies in an isolated production-like database. Migration 045 conditionally grants the table to `service_role`; it does not automatically establish access for every possible backend role. Review and adjust the proposed migration before approval if needed.
3. Confirm recent recoverable backups and test restoration according to the database provider's procedures. Review migration against the actual schema and migration runner; do not run both historical migration copies. Check whether rollback and re-deploy preserve saved data.
4. Inspect actual Render service settings and the two existing Vercel projects without exposing secrets: active branch, auto-deploy triggers, build commands, API URL, mode, legacy origins, database variable precedence, JWT and R2 configuration. Repository files alone do not establish dashboard settings. Disable or coordinate automatic production deploys only with approval.
5. Verify real R2 branding upload and retrieval in a verified isolated bucket or explicitly approved controlled test. Mocked or local-disk tests do not verify production R2. Confirm CORS and asset delivery; browser-injected SEO metadata is not guaranteed visible to social crawlers.
6. Complete representative regression and security tests, including VT AUTO customer requests, legacy origins, shared vehicle list/detail/options/images, Admin RBAC, preview expiry and draft privacy. Compare deployed builds and configuration; source inspection alone does not establish runtime compatibility.

## Proposed coordinated deployment — separate approval required

After all gates pass, capture current deployment versions, backup/restore evidence and rollback owner. Verify and control automatic triggers first. Apply the reviewed additive migration using the verified migration process; verify grants, backend access and private draft state. Deploy the compatible backend, then the existing Admin and Customer projects in a coordinated sequence according to verified triggers. Smoke-test VT AUTO and authenticated T-auto preview, shared inventory and branding asset access without exposing the draft. No production step is authorized by this document.

## Routine rollback

Roll back the application deployments and configuration to their recorded prior versions, in an order compatible with the database; verify VT AUTO and the legacy request flow. **Keep `public.white_label_sites`, its trigger, saved branding and R2 objects intact.** The 045 rollback SQL is intentionally a no-op. Any future destructive cleanup requires a verified backup, separate review and explicit approval.
