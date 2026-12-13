import test from 'node:test';
import assert from 'node:assert/strict';
import { runScheduledNotificationProducers } from '../dist/notifications/scheduledProducers.service.js';

const env = { ENABLE_TELEGRAM_NOTIFICATION_HUB: 'true', NOTIFICATION_SCHEDULE_ACTIVATED_AT: '2026-12-01T00:00:00Z' };
function database() {
  const keys = new Set();
  const inserts = [];
  const queries = [];
  return {
    inserts, queries,
    async query(sql, params = []) {
      queries.push([sql, params]);
      if (sql.includes('INSERT INTO public.notification_outbox')) {
        const key = params[5];
        if (keys.has(key)) return { rows: [] };
        keys.add(key); inserts.push(params);
        return { rows: [{ id: 'outbox', idempotency_key: key }] };
      }
      if (sql.includes('FROM public.vehicles\n       WHERE')) return { rows: [
        { id: 'v1', model: 'Car', plate: '123', song_nung_expiry_date: '2026-12-13', registration_expiry_date: '2026-12-13' },
        { id: 'v2', song_nung_expiry_date: '2026-12-12', registration_expiry_date: null },
      ] };
      if (sql.includes('FROM public.tasks t')) return { rows: [] };
      if (sql.includes('available_count')) return { rows: [{ available_count: '2', deposited_count: '1', sold_today_count: '3', new_requests_count: '4', pending_tasks_count: '5' }] };
      throw new Error(`Unexpected query ${sql}`);
    },
  };
}

test('08 KST produces only current-day expiry events and deduplicates retries', async () => {
  const db = database();
  const now = new Date('2026-12-12T23:00:20Z');
  await runScheduledNotificationProducers({ now, db, env });
  await runScheduledNotificationProducers({ now, db, env });
  assert.deepEqual(db.inserts.map(x => x[0]), ['reminder.songnung_expiring', 'reminder.inspection_expiring']);
  assert.deepEqual(db.queries[0][1], ['2026-12-13']);
  assert.ok(db.queries[0][0].includes('song_nung_expiry_date = $1::date'));
  assert.equal(JSON.parse(db.inserts[0][4]).daysRemaining, 0);
});

test('21 KST produces one daily report with Seoul-date counts', async () => {
  const db = database();
  const now = new Date('2026-12-13T12:00:00Z');
  await runScheduledNotificationProducers({ now, db, env });
  await runScheduledNotificationProducers({ now, db, env });
  const reports = db.inserts.filter(x => x[0] === 'report.daily');
  assert.equal(reports.length, 1);
  assert.equal(JSON.parse(reports[0][4]).newRequestsCount, 4);
  assert.ok(db.queries.some(([sql]) => /AT TIME ZONE 'Asia\/Seoul'/.test(sql)));
});

test('activation after scheduled time does not backfill earlier events', async () => {
  const db = database();
  const lateEnv = { ...env, NOTIFICATION_SCHEDULE_ACTIVATED_AT: '2026-12-13T02:00:00Z' };
  await runScheduledNotificationProducers({ now: new Date('2026-12-13T12:30:00Z'), db, env: lateEnv });
  assert.deepEqual(db.inserts.map(x => x[0]), ['report.daily']);
});

test('late ticks catch up once on the same Seoul day; early and disabled ticks do nothing', async () => {
  const db = database();
  assert.equal((await runScheduledNotificationProducers({ now: new Date('2026-12-12T22:59:00Z'), db, env })).ran, false);
  assert.equal((await runScheduledNotificationProducers({ now: new Date('2026-12-12T23:00:00Z'), db, env: {} })).ran, false);
  assert.equal(db.queries.length, 0);
  await runScheduledNotificationProducers({ now: new Date('2026-12-12T23:15:00Z'), db, env });
  await runScheduledNotificationProducers({ now: new Date('2026-12-13T12:45:00Z'), db, env });
  await runScheduledNotificationProducers({ now: new Date('2026-12-13T13:00:00Z'), db, env });
  assert.deepEqual(db.inserts.map(x => x[0]), ['reminder.songnung_expiring', 'reminder.inspection_expiring', 'report.daily']);
});
