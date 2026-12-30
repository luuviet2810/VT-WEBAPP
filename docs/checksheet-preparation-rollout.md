# Preparation workflow (engine wash, Song nưng, window tint)
 
- UI: Có/Không/Đã rửa is one selection; the existing needs_engine_wash and engine_wash_status columns retain backward-compatible yes/no and status.
- Active wash uses engine_wash_location (couple/upstairs). No new wash task until a location is picked; legacy tasks remain visible. Completed wash retains historical location.
- No wash / couple -> Bãi lớn; upstairs -> Gần bãi đất. Preserve printed Song nưng history. If location is unknown, keep a manually selected draft location; never guess.
- needs_window_tint yes/no; null is unanswered on legacy sheets, not automatically No. Yes creates Dán kính (medium priority, high on deposited vehicles), done changes to No.
- Existing canonical task per rule is updated rather than duplicated; if explicitly needed again, reopen the completed task to remain compatible with the unique index. No new prep tasks for sold cars. Completed tasks are retained when a requirement is cancelled.
- New fields are nullable. No bulk data update or migration of completed tasks.

## Verification and rollout
1. Test: `./gara-bot-server/node_modules/.bin/tsx --test tests/checksheet-preparation.test.mjs`; build frontend and backend; rebuild bundled Edge Function with `node scripts/build-edge-function.mjs`.
2. With owner approval, verify backup/target Supabase project (`yagemqvxkgowmjemzxzo`); apply `scripts/migration/18_checksheet_preparation_tasks.sql` only to that database.
3. Deploy rebuilt `vtauto-api` Edge Function and verify API read/write of the new nullable fields on a designated test vehicle. Do not deploy to Neon/Render.
4. Merge frontend to main only after API support is verified; smoke test admin desktop/mobile, task completion/reopening, location change, reload and legacy sheets.
5. Rollback application versions without dropping new columns or resetting saved answers.
