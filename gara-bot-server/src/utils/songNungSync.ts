import type pg from 'pg';
import { getRequiredSongNungLocation } from './engineWashSync.js';

export const SONG_NUNG_DRAFT_RULE_ID = 'song_nung_draft';
export const SONG_NUNG_NEEDED_RULE_ID = 'song_nung_needed';

export function getSongNungDraftTitle(location?: string | null): string {
  if (location === 'big_lot') return 'Cần in Song nưng Bãi lớn';
  if (location === 'near_dirt_lot') return 'Cần in Song nưng gần bãi đất';
  return 'Cần in Song nưng – Chưa chọn địa điểm';
}

export function inferSongNungLocationFromTitle(title?: string | null): 'big_lot' | 'near_dirt_lot' | null {
  if (!title) return null;
  const lower = title.toLowerCase();
  if (lower.includes('bãi lớn')) return 'big_lot';
  if (lower.includes('gần bãi đất')) return 'near_dirt_lot';
  return null;
}

/**
 * Keep the input checksheet and its canonical Song Nưng task synchronized.
 * Must be called inside the checksheet create/update transaction.
 */
export async function syncSongNungTaskInTx(tx: pg.PoolClient, row: any): Promise<any> {
  if (row.type !== 'in') return row;

  const status = row.song_nung_result_status;
  // A known wash destination determines Song nưng; never rewrite already-printed history.
  const requiredLocation = getRequiredSongNungLocation(row.needs_engine_wash, row.engine_wash_location);
  if ((status === 'draft' || status === 'none') && requiredLocation && row.song_nung_location !== requiredLocation) {
    const result = await tx.query(
      'UPDATE public.check_sheets SET song_nung_location = $1, updated_at = now() WHERE id = $2 RETURNING *',
      [requiredLocation, row.id],
    );
    row = result.rows[0] ?? row;
  }

  if (status === 'printed') {
    await tx.query(
      `UPDATE public.tasks
       SET status = 'done', deferred = false
       WHERE vehicle_id = $1
         AND rule_id IN ($2, $3)
         AND status <> 'done'`,
      [row.vehicle_id, SONG_NUNG_DRAFT_RULE_ID, SONG_NUNG_NEEDED_RULE_ID],
    );
    return row;
  }

  if (status !== 'draft') {
    return row;
  }

  const expectedTitle = getSongNungDraftTitle(row.song_nung_location);

  // Consolidate any unfinished song_nung_needed / song_nung_draft tasks for this vehicle into one song_nung_draft task.
  const pendingRes = await tx.query(
    `SELECT * FROM public.tasks
     WHERE vehicle_id = $1
       AND rule_id IN ($2, $3)
       AND status <> 'done'
     ORDER BY
       CASE WHEN rule_id = $2 THEN 0 ELSE 1 END,
       CASE WHEN status = 'doing' THEN 0 ELSE 1 END,
       CASE WHEN assignee_id IS NOT NULL THEN 0 ELSE 1 END,
       created_at ASC
     FOR UPDATE`,
    [row.vehicle_id, SONG_NUNG_DRAFT_RULE_ID, SONG_NUNG_NEEDED_RULE_ID],
  );

  if (pendingRes.rows.length > 0) {
    const primary = pendingRes.rows[0];
    const duplicates = pendingRes.rows.slice(1);

    const mergedAssignee = primary.assignee_id ?? duplicates.find((d) => d.assignee_id)?.assignee_id ?? null;
    const mergedDueDate = primary.due_date ?? duplicates.find((d) => d.due_date)?.due_date ?? null;
    const mergedDueTime = primary.due_time ?? duplicates.find((d) => d.due_time)?.due_time ?? null;

    await tx.query(
      `UPDATE public.tasks
       SET title = $1,
           rule_id = $2,
           priority = 'high',
           deferred = false,
           assignee_id = $3,
           due_date = $4,
           due_time = $5
       WHERE id = $6`,
      [expectedTitle, SONG_NUNG_DRAFT_RULE_ID, mergedAssignee, mergedDueDate, mergedDueTime, primary.id],
    );

    if (duplicates.length > 0) {
      const dupIds = duplicates.map((d) => d.id);
      await tx.query(
        `UPDATE public.task_activity_logs
         SET task_id = $1
         WHERE task_id = ANY($2::uuid[])`,
        [primary.id, dupIds],
      );
      await tx.query(
        `DELETE FROM public.tasks
         WHERE id = ANY($1::uuid[])`,
        [dupIds],
      );
    }
    return row;
  }

  // Check vehicle status — do not create new tasks for sold vehicles
  const vehRes = await tx.query<{ model: string; plate: string; status: string }>(
    'SELECT model, plate, status FROM public.vehicles WHERE id = $1 LIMIT 1',
    [row.vehicle_id],
  );
  const veh = vehRes.rows[0];
  if (veh?.status === 'sold') return row;

  await tx.query(
    `INSERT INTO public.tasks (
      title, description, checklist, priority, status, vehicle_id,
      rule_id, source, deferred, sold_handled,
      vehicle_model_snapshot, vehicle_plate_snapshot, created_at
    ) VALUES ($1, $2, '[]'::jsonb, 'high', 'todo', $3, $4, 'rule_engine', false, false, $5, $6, now())`,
    [
      expectedTitle,
      'Đã có bản nháp song nưng, cần in bản chính',
      row.vehicle_id,
      SONG_NUNG_DRAFT_RULE_ID,
      veh?.model ?? null,
      veh?.plate ?? null,
    ],
  );

  return row;
}
