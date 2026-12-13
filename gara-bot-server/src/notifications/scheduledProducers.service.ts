import { getDatabasePool } from '../database/index.js';
import { buildDeterministicIdempotencyKey, enqueueNotification } from './notificationDispatcher.js';
import { isNotificationHubEnabled } from './notificationSettings.service.js';
import { enqueueDailyOverdueTasksSummary, queryOverdueTasksForSummary } from './taskOverdue.service.js';
import type { DbQueryExecutor, NotificationEventType } from './types.js';

interface Options {
  now?: Date;
  db?: DbQueryExecutor;
  env?: Record<string, string | undefined>;
}

/** Run from a scheduler once per minute. Only the current Seoul minute is eligible. */
export async function runScheduledNotificationProducers(options: Options = {}) {
  const now = options.now ?? new Date();
  if (Number.isNaN(now.getTime())) throw new Error('Invalid scheduler time');
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const part = (name: string) => parts.find(p => p.type === name)!.value;
  const date = `${part('year')}-${part('month')}-${part('day')}`;
  const time = `${part('hour')}:${part('minute')}`;
  if (!isNotificationHubEnabled(options.env) || time < '08:00') {
    return { date, time, ran: false };
  }
  const activationRaw = options.env?.NOTIFICATION_SCHEDULE_ACTIVATED_AT ??
    (globalThis as any).Deno?.env?.get?.('NOTIFICATION_SCHEDULE_ACTIVATED_AT') ?? process.env.NOTIFICATION_SCHEDULE_ACTIVATED_AT;
  const activation = new Date(activationRaw || '').getTime();
  if (!Number.isFinite(activation)) return { date, time, ran: false };
  const midnight = new Date(`${date}T00:00:00+09:00`).getTime();
  const morningEligible = activation <= midnight + 8 * 3600_000;
  const eveningEligible = activation <= midnight + 21 * 3600_000;
  const db = options.db ?? getDatabasePool();
  const morning = morningEligible ? await (async () => {
    const vehicles = await db.query<any>(
      `SELECT id, model, plate, song_nung_expiry_date::text, registration_expiry_date::text
       FROM public.vehicles
       WHERE status <> 'sold' AND (song_nung_expiry_date = $1::date OR registration_expiry_date = $1::date)
       ORDER BY id`, [date],
    );
    const results = [];
    for (const vehicle of vehicles.rows) {
      const kinds: Array<[NotificationEventType, string | null]> = [
        ['reminder.songnung_expiring', vehicle.song_nung_expiry_date],
        ['reminder.inspection_expiring', vehicle.registration_expiry_date],
      ];
      for (const [eventType, expiryDate] of kinds) {
        if (expiryDate !== date) continue;
        results.push(await enqueueNotification({
          eventType, entityId: String(vehicle.id),
          idempotencyKey: buildDeterministicIdempotencyKey(eventType, String(vehicle.id), date),
          payload: { vehicleId: vehicle.id, model: vehicle.model, plate: vehicle.plate, expiryDate: date, daysRemaining: 0, occurredAt: now.toISOString() },
        }, { db, env: options.env }));
      }
    }
    const overdue = await enqueueDailyOverdueTasksSummary({ now, db, env: options.env });
    return { reminders: results, overdue };
  })() : {};
  if (time < '21:00' || !eveningEligible) return { date, time, ran: morningEligible, ...morning };

  const counts = await db.query<any>(
    `SELECT
       (SELECT count(*) FROM public.vehicles WHERE status = 'available') AS available_count,
       (SELECT count(*) FROM public.vehicles WHERE status = 'deposited') AS deposited_count,
       (SELECT count(*) FROM public.vehicles WHERE status = 'sold' AND sold_date = $1::date) AS sold_today_count,
       (SELECT count(*) FROM public.vehicle_requests WHERE created_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Seoul') AND created_at < (($1::date + 1)::timestamp AT TIME ZONE 'Asia/Seoul')) AS new_requests_count,
       (SELECT count(*) FROM public.tasks WHERE status <> 'done') AS pending_tasks_count`, [date],
  );
  const overdue = await queryOverdueTasksForSummary({ now, db });
  const row = counts.rows[0];
  const report = await enqueueNotification({
    eventType: 'report.daily', entityId: date,
    idempotencyKey: buildDeterministicIdempotencyKey('report.daily', date),
    payload: { reportDate: date, availableCount: Number(row.available_count), depositedCount: Number(row.deposited_count), soldTodayCount: Number(row.sold_today_count), newRequestsCount: Number(row.new_requests_count), pendingTasksCount: Number(row.pending_tasks_count), overdueTasksCount: overdue.totalOverdue, occurredAt: now.toISOString() },
  }, { db, env: options.env });
  return { date, time, ran: true, ...morning, report };
}
