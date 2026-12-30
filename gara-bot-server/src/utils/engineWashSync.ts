import type pg from 'pg';

export const ENGINE_WASH_RULE_ID = 'in_engine_wash';
export const WINDOW_TINT_RULE_ID = 'in_window_tint';
export const ENGINE_WASH_STATUS_NOT_WASHED = 'not_washed';
export const ENGINE_WASH_STATUS_WASHED = 'washed';

export function getEngineWashTaskTitle(location?: string | null): string {
  if (location === 'couple') return 'Rửa máy – 2 vợ chồng';
  if (location === 'upstairs') return 'Rửa máy – Trên kia';
  return 'Rửa máy';
}

export function getRequiredSongNungLocation(needsWash?: string | null, location?: string | null): 'big_lot' | 'near_dirt_lot' | null {
  if (needsWash === 'no' || (needsWash === 'yes' && location === 'couple')) return 'big_lot';
  if (needsWash === 'yes' && location === 'upstairs') return 'near_dirt_lot';
  return null;
}

async function cancelPending(tx: pg.PoolClient, vehicleId: string, ruleId: string) {
  await tx.query(
    `DELETE FROM public.tasks WHERE vehicle_id = $1 AND rule_id = $2 AND status <> 'done'`,
    [vehicleId, ruleId],
  );
}

async function ensurePrepTask(tx: pg.PoolClient, row: any, ruleId: string, title: string, description: string, priority: 'high' | 'medium', canCreate: boolean) {
  const vehicle = await tx.query<{ model: string; plate: string; status: string }>(
    'SELECT model, plate, status FROM public.vehicles WHERE id = $1 LIMIT 1 FOR UPDATE',
    [row.vehicle_id],
  );
  const veh = vehicle.rows[0];
  if (!veh || veh.status === 'sold') return;
  const existing = await tx.query(
    `SELECT * FROM public.tasks WHERE vehicle_id = $1 AND rule_id = $2
      ORDER BY CASE WHEN status <> 'done' THEN 0 ELSE 1 END, created_at DESC LIMIT 1 FOR UPDATE`,
    [row.vehicle_id, ruleId],
  );
  const task = existing.rows[0];
  if (task) {
    if (task.status === 'done' && !canCreate) return;
    // Re-use the canonical task when explicitly requested again: the deployed schema
    // may have a unique (vehicle_id, rule_id) index. Keep assignment and activity log.
    await tx.query(
      `UPDATE public.tasks SET title = $1,
        status = CASE WHEN status = 'done' THEN 'todo' ELSE status END,
        deferred = CASE WHEN status = 'done' THEN false ELSE deferred END
        WHERE id = $2`,
      [title, task.id],
    );
    return;
  }
  if (!canCreate) return;
  await tx.query(
    `INSERT INTO public.tasks (
       title, description, checklist, priority, status, vehicle_id, rule_id, source, deferred,
       sold_handled, vehicle_model_snapshot, vehicle_plate_snapshot, created_at
     ) VALUES ($1, $2, '[]'::jsonb, $3, 'todo', $4, $5, 'rule_engine', false, false, $6, $7, now())`,
    [title, description, veh.status === 'deposited' ? 'high' : priority, row.vehicle_id, ruleId, veh.model, veh.plate],
  );
}

/** In the checksheet transaction; preserve completed history and unset legacy fields. */
export async function syncEngineWashTaskInTx(tx: pg.PoolClient, row: any): Promise<any> {
  if (row.type !== 'in') return row;
  if (row.needs_engine_wash === 'no') {
    await cancelPending(tx, row.vehicle_id, ENGINE_WASH_RULE_ID);
    if (row.engine_wash_status != null || row.engine_wash_location != null) {
      const r = await tx.query(
        'UPDATE public.check_sheets SET engine_wash_status = NULL, engine_wash_location = NULL, updated_at = now() WHERE id = $1 RETURNING *',
        [row.id],
      );
      return r.rows[0] ?? row;
    }
    return row;
  }
  if (row.needs_engine_wash !== 'yes') return row;

  if (row.engine_wash_status === ENGINE_WASH_STATUS_WASHED) {
    await tx.query(
      `UPDATE public.tasks SET status = 'done', deferred = false
       WHERE vehicle_id = $1 AND rule_id = $2 AND status <> 'done'`,
      [row.vehicle_id, ENGINE_WASH_RULE_ID],
    );
    return row;
  }

  const hasLocation = ['couple', 'upstairs'].includes(row.engine_wash_location);
  await ensurePrepTask(tx, row, ENGINE_WASH_RULE_ID, getEngineWashTaskTitle(row.engine_wash_location),
    'Rửa máy theo Checksheet đầu vào', 'high', hasLocation);
  if (row.engine_wash_status !== ENGINE_WASH_STATUS_NOT_WASHED) {
    const r = await tx.query(
      'UPDATE public.check_sheets SET engine_wash_status = $1, updated_at = now() WHERE id = $2 RETURNING *',
      [ENGINE_WASH_STATUS_NOT_WASHED, row.id],
    );
    return r.rows[0] ?? row;
  }
  return row;
}

export async function syncWindowTintTaskInTx(tx: pg.PoolClient, row: any): Promise<void> {
  if (row.type !== 'in') return;
  if (row.needs_window_tint === 'yes') {
    await ensurePrepTask(tx, row, WINDOW_TINT_RULE_ID, 'Dán kính', 'Dán kính theo Checksheet đầu vào', 'medium', true);
  } else if (row.needs_window_tint === 'no') {
    await cancelPending(tx, row.vehicle_id, WINDOW_TINT_RULE_ID);
  }
}

/** Synchronize only real status transitions, atomically with the task update. */
export async function syncPreparationTaskStatus(tx: pg.PoolClient, task: any, previousStatus: string): Promise<void> {
  if (!task.vehicle_id || task.status === previousStatus) return;
  if (task.rule_id === ENGINE_WASH_RULE_ID) {
    const status = task.status === 'done' ? ENGINE_WASH_STATUS_WASHED : ENGINE_WASH_STATUS_NOT_WASHED;
    await tx.query(
      `UPDATE public.check_sheets SET engine_wash_status = $1, updated_at = now()
       WHERE id = (SELECT id FROM public.check_sheets WHERE vehicle_id = $2 AND type = 'in' ORDER BY created_at DESC LIMIT 1)
         AND needs_engine_wash = 'yes'`,
      [status, task.vehicle_id],
    );
  }
  if (task.rule_id === WINDOW_TINT_RULE_ID && (task.status === 'done' || previousStatus === 'done')) {
    await tx.query(
      `UPDATE public.check_sheets SET needs_window_tint = $1, updated_at = now()
       WHERE id = (SELECT id FROM public.check_sheets WHERE vehicle_id = $2 AND type = 'in' ORDER BY created_at DESC LIMIT 1)
         AND needs_window_tint IS NOT NULL`,
      [task.status === 'done' ? 'no' : 'yes', task.vehicle_id],
    );
  }
}
