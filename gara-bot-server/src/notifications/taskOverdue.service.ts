import { getDatabasePool } from '../database/index.js';
import { formatVehicleShortName } from './messageRenderer.js';
import { enqueueNotificationSafely } from './notificationDispatcher.js';
import type { DbQueryExecutor } from './types.js';

export interface OverdueTaskItem {
  taskId: string;
  title: string;
  vehicleLabel: string;
  assigneeName: string;
  deadlineDisplay: string;
  overdueDurationText: string;
}

export interface OverdueTasksSummaryResult {
  seoulDate: string;
  totalOverdue: number;
  items: OverdueTaskItem[];
}

function getSeoulClockParts(now: Date): {
  dateStr: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const y = Number(get('year'));
  const m = Number(get('month'));
  const d = Number(get('day'));
  let hh = Number(get('hour'));
  if (hh === 24) hh = 0;
  const mm = Number(get('minute'));
  const ss = Number(get('second'));
  return {
    dateStr: `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    year: y,
    month: m,
    day: d,
    hour: hh,
    minute: mm,
    second: ss,
  };
}

function normalizeDateStr(val: unknown): string | null {
  if (!val) return null;
  if (typeof val === 'string') {
    const m = val.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return getSeoulClockParts(val).dateStr;
  }
  return null;
}

function normalizeTimeStr(val: unknown): string | null {
  if (!val || typeof val !== 'string') return null;
  const m = val.trim().match(/^(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return `${m[1]}:${m[2]}`;
}

export function formatOverdueDurationVi(diffMs: number): string {
  const totalMinutes = Math.max(1, Math.floor(diffMs / 60_000));
  const days = Math.floor(totalMinutes / (24 * 60));
  const remHours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const remMins = totalMinutes % 60;

  if (days > 0) {
    return remHours > 0 ? `Quá hạn ${days} ngày ${remHours} giờ` : `Quá hạn ${days} ngày`;
  }
  if (remHours > 0) {
    return remMins > 0 ? `Quá hạn ${remHours} giờ ${remMins} phút` : `Quá hạn ${remHours} giờ`;
  }
  return `Quá hạn ${remMins} phút`;
}

/**
 * Truy vấn các công việc đang tồn đọng (`status <> 'done'`) bị quá hạn tính theo múi giờ Asia/Seoul.
 * - Công việc hoàn thành (`done`) không bao giờ xuất hiện.
 * - Công việc chưa đặt `due_date` không bị suy đoán quá hạn.
 */
export async function queryOverdueTasksForSummary(params?: {
  now?: Date;
  db?: DbQueryExecutor;
}): Promise<OverdueTasksSummaryResult> {
  const now = params?.now ?? new Date();
  const db = params?.db ?? getDatabasePool();
  const seoul = getSeoulClockParts(now);

  const res = await db.query<any>(
    `SELECT t.id, t.title, t.status::text AS status, t.due_date, t.due_time,
            t.vehicle_model_snapshot, t.vehicle_plate_snapshot,
            v.model AS vehicle_model, v.plate AS vehicle_plate,
            u.name AS assignee_name
     FROM public.tasks t
     LEFT JOIN public.vehicles v ON v.id = t.vehicle_id
     LEFT JOIN public.users u ON u.id = t.assignee_id
     WHERE t.status <> 'done'
       AND t.due_date IS NOT NULL
     ORDER BY t.due_date ASC, t.due_time ASC NULLS LAST, t.created_at ASC`,
  );

  const overdueItems: OverdueTaskItem[] = [];

  for (const row of res.rows) {
    const dueDateStr = normalizeDateStr(row.due_date);
    if (!dueDateStr) continue;

    const dueTimeStr = normalizeTimeStr(row.due_time);
    const deadlineIso = dueTimeStr
      ? `${dueDateStr}T${dueTimeStr}:00+09:00`
      : `${dueDateStr}T23:59:59+09:00`;

    const deadlineDate = new Date(deadlineIso);
    if (Number.isNaN(deadlineDate.getTime())) continue;

    const diffMs = now.getTime() - deadlineDate.getTime();
    if (diffMs <= 0) continue;

    const [yy, mm, dd] = dueDateStr.split('-');
    const deadlineDisplay = dueTimeStr ? `${dd}/${mm}/${yy} ${dueTimeStr}` : `${dd}/${mm}/${yy}`;

    const vehicleLabel =
      row.vehicle_model || row.vehicle_plate || row.vehicle_model_snapshot || row.vehicle_plate_snapshot
        ? formatVehicleShortName(
            row.vehicle_model ?? row.vehicle_model_snapshot,
            row.vehicle_plate ?? row.vehicle_plate_snapshot,
          )
        : 'Không gắn xe';

    overdueItems.push({
      taskId: row.id,
      title: String(row.title || 'Công việc không tên'),
      vehicleLabel,
      assigneeName: row.assignee_name ? String(row.assignee_name) : 'Chưa phân công',
      deadlineDisplay,
      overdueDurationText: formatOverdueDurationVi(diffMs),
    });
  }

  return {
    seoulDate: seoul.dateStr,
    totalOverdue: overdueItems.length,
    items: overdueItems,
  };
}

/**
 * Tổng hợp và xếp hàng 1 báo cáo công việc quá hạn duy nhất mỗi ngày (08:00 KST) vào Notification Outbox.
 * Dùng idempotencyKey theo ngày Hàn Quốc để chống trùng tuyệt đối giữa nhiều lần kích hoạt / nhiều instance.
 */
export async function enqueueDailyOverdueTasksSummary(params?: {
  now?: Date;
  db?: DbQueryExecutor;
  tx?: DbQueryExecutor;
  env?: Record<string, string | undefined>;
}) {
  const summary = await queryOverdueTasksForSummary({
    now: params?.now,
    db: params?.tx ?? params?.db,
  });

  if (summary.totalOverdue === 0) {
    return {
      enqueued: false,
      deduplicated: false,
      totalOverdue: 0,
      skippedReason: 'no_overdue_tasks' as const,
    };
  }

  const maxPreview = 10;
  const previewItems = summary.items.slice(0, maxPreview).map((item) => ({
    title: item.title,
    vehicleLabel: item.vehicleLabel,
    assigneeName: item.assigneeName,
    deadlineDisplay: item.deadlineDisplay,
    overdueDurationText: item.overdueDurationText,
  }));

  const enq = await enqueueNotificationSafely(
    {
      eventType: 'task.overdue',
      entityId: `overdue:${summary.seoulDate}`,
      entityType: 'daily_report',
      idempotencyKey: `task.overdue:daily:${summary.seoulDate}`,
      payload: {
        reportDate: summary.seoulDate,
        totalOverdue: summary.totalOverdue,
        tasks: previewItems,
        remainingCount: Math.max(0, summary.totalOverdue - previewItems.length),
        occurredAt: (params?.now ?? new Date()).toISOString(),
      },
    },
    { tx: params?.tx, db: params?.db, env: params?.env },
  );

  return {
    ...enq,
    totalOverdue: summary.totalOverdue,
    seoulDate: summary.seoulDate,
  };
}
