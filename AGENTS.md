# Repository agent instructions

Before modifying this repository, read `docs/CODING_RULES.md` and the Customer architecture invariant in `docs/PROJECT_CONTEXT.md`. The shared Customer application invariant applies to every coding agent: VT AUTO and all partners share one Customer deployment, UI and business logic; only the listed branding configuration and security-driven restrictions may differ. Never duplicate vehicle data or images. Keep T-auto private and preserve branding data on routine rollback. Follow `docs/white-label-rollout.md` for deployment gates; Origin is not authentication.
