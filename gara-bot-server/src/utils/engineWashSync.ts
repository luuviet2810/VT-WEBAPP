import type pg from 'pg';

export const ENGINE_WASH_RULE_ID = 'in_engine_wash';
export const ENGINE_WASH_STATUS_NOT_WASHED = 'not_washed';
export const ENGINE_WASH_STATUS_WASHED = 'washed';

/**
 * Keep the input checksheet and its canonical engine-wash task synchronized.
 * Must be called inside the checksheet create/update transaction.
 */
export async function syncEngineWashTaskInTx(tx: pg.PoolClient, row: any): Promise<any> {
  if (row.type !== 'in') return row;

  if (row.needs_engine_wash === 'no') {
    // Remove only unfinished generated work. A completed task is history and stays intact.
    await tx.query(
      `DELETE FROM public.tasks
       WHERE vehicle_id = $1 AND rule_id = $2 AND status <> 'done'`,
      [row.vehicle_id, ENGINE_WASH_RULE_ID],
    );
    if (row.engine_wash_status !== null) {
      const result = await tx.query(
        `UPDATE public.check_sheets
         SET engine_wash_status = NULL, updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [row.id],
      );
      return result.rows[0] ?? row;
    }
    return row;
  }

  if (row.needs_engine_wash !== 'yes') return row;

  const existing = await tx.query(
    `SELECT * FROM public.tasks
     WHERE vehicle_id = $1 AND rule_id = $2
     ORDER BY created_at DESC
     LIMIT 1
     FOR UPDATE`,
    [row.vehicle_id, ENGINE_WASH_RULE_ID],
  );

  const task = existing.rows[0];
  if (!task) {
    const vehicle = await tx.query<{ model: string; plate: string }>(
      'SELECT model, plate FROM public.vehicles WHERE id = $1 LIMIT 1',
      [row.vehicle_id],
    );
    const vehicleRow = vehicle.rows[0] ?? { model: null, plate: null };
    await tx.query(
      `INSERT INTO public.tasks (
        title, description, checklist, priority, status, vehicle_id,
        rule_id, source, deferred, sold_handled,
        vehicle_model_snapshot, vehicle_plate_snapshot, created_at
      ) VALUES ($1, $2, '[]'::jsonb, 'high', 'todo', $3, $4, 'rule_engine', false, false, $5, $6, now())`,
      [
        'Rửa máy',
        'Rửa máy theo Checksheet đầu vào',
        row.vehicle_id,
        ENGINE_WASH_RULE_ID,
        vehicleRow.model,
        vehicleRow.plate,
      ],
    );
  }

  const status = task?.status === 'done'
    ? ENGINE_WASH_STATUS_WASHED
    : ENGINE_WASH_STATUS_NOT_WASHED;
  if (row.engine_wash_status !== status) {
    const result = await tx.query(
      `UPDATE public.check_sheets
       SET engine_wash_status = $1, updated_at = now()
       WHERE id = $2
       RETURNING *`,
      [status, row.id],
    );
    return result.rows[0] ?? row;
  }
  return row;
}
