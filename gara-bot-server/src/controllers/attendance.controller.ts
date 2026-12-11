import { Request, Response } from 'express';
import { getDatabasePool, query } from '../database/index.js';
import { enqueueNotificationSafely } from '../notifications/notificationDispatcher.js';

function getTodaySeoulDateStr(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function parseTimeMinutes(val: unknown): number | null {
  if (typeof val !== 'string' || !val.trim()) return null;
  const m = val.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

/**
 * Tính thời gian hiện diện chính xác từ giờ vào & giờ ra.
 * Không tự suy đoán nếu thiếu 1 trong 2 mốc, và ghi rõ chưa trừ giờ nghỉ.
 */
export function calculateAttendancePresenceText(
  checkInVal: unknown,
  checkOutVal: unknown,
): string | null {
  const inMin = parseTimeMinutes(checkInVal);
  const outMin = parseTimeMinutes(checkOutVal);
  if (inMin === null || outMin === null) return null;

  let diffMin = outMin - inMin;
  let overnight = false;
  if (diffMin < 0) {
    diffMin = 1440 - inMin + outMin;
    overnight = true;
  }

  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  const durationLabel = mins > 0 ? `${hours} giờ ${mins} phút` : `${hours} giờ`;
  return overnight
    ? `${durationLabel} (qua ngày, thời gian hiện diện — chưa trừ giờ nghỉ)`
    : `${durationLabel} (thời gian hiện diện — chưa trừ giờ nghỉ)`;
}

export function mapAttendanceRow(row: any) {
  return {
    id: row.id,
    employeeId: row.user_id,
    user_id: row.user_id,
    date: row.date,
    checkIn: row.check_in ?? null,
    check_in: row.check_in ?? null,
    checkOut: row.check_out ?? null,
    check_out: row.check_out ?? null,
    note: row.note ?? undefined,
  };
}

export async function getAttendance(req: Request, res: Response) {
  try {
    const { date, employeeId, user_id } = req.query;
    let sql = 'SELECT * FROM attendance';
    const params: any[] = [];
    const conditions: string[] = [];

    if (date && typeof date === 'string') {
      params.push(date);
      conditions.push(`date = $${params.length}`);
    }

    const targetUser = employeeId || user_id;
    if (targetUser && typeof targetUser === 'string') {
      params.push(targetUser);
      conditions.push(`user_id = $${params.length}`);
    }

    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }

    sql += ' ORDER BY date DESC, created_at DESC';

    const result = await query(sql, params);
    const data = result.rows.map(mapAttendanceRow);

    return res.status(200).json({
      ok: true,
      data,
    });
  } catch (err: any) {
    console.error('[Attendance Controller] getAttendance error:', err);
    return res.status(500).json({
      ok: false,
      error: 'internal_error',
      message: 'Không thể tải dữ liệu chấm công',
    });
  }
}

export async function createOrUpdateAttendance(req: Request, res: Response) {
  try {
    const { employeeId, user_id, date, checkIn, check_in, checkOut, check_out, note } = req.body;
    const targetUser = employeeId ?? user_id ?? req.user?.id;
    const targetDate = date ?? getTodaySeoulDateStr();
    const targetCheckIn = checkIn ?? check_in ?? null;
    const targetCheckOut = checkOut ?? check_out ?? null;

    if (!targetUser) {
      return res.status(400).json({
        ok: false,
        error: 'validation_error',
        message: 'employeeId là bắt buộc',
      });
    }

    const upsertSql = `
      INSERT INTO attendance (user_id, date, check_in, check_out, note, updated_at)
      VALUES ($1, $2, $3, $4, $5, now())
      ON CONFLICT (user_id, date)
      DO UPDATE SET
        check_in = COALESCE($3, attendance.check_in),
        check_out = COALESCE($4, attendance.check_out),
        note = COALESCE($5, attendance.note),
        updated_at = now()
      RETURNING *
    `;

    const pool = getDatabasePool();
    const client = await pool.connect();
    let row: any;

    try {
      await client.query('BEGIN');

      const beforeRes = await client.query<{ id: string; check_in: string | null; check_out: string | null }>(
        `SELECT id, check_in::text, check_out::text
         FROM public.attendance
         WHERE user_id = $1 AND date = $2
         FOR UPDATE`,
        [targetUser, targetDate],
      );
      const before = beforeRes.rows[0] || null;

      const result = await client.query(upsertSql, [targetUser, targetDate, targetCheckIn, targetCheckOut, note ?? null]);
      row = result.rows[0];

      const didClockIn = !before?.check_in && Boolean(row.check_in);
      const didClockOut = !before?.check_out && Boolean(row.check_out);

      if (didClockIn || didClockOut) {
        const userRes = await client.query<{ name: string }>(
          'SELECT name FROM public.users WHERE id = $1 LIMIT 1',
          [targetUser],
        );
        const employeeName = userRes.rows[0]?.name || req.user?.name || 'Nhân viên';

        if (didClockIn) {
          await enqueueNotificationSafely(
            {
              eventType: 'attendance.clock_in',
              entityId: row.id,
              idempotencyKey: `attendance.clock_in:${row.id}`,
              payload: {
                employeeName,
                workDate: row.date,
                checkInTime: String(row.check_in),
              },
            },
            { tx: client },
          );
        }

        if (didClockOut) {
          const presenceText = calculateAttendancePresenceText(row.check_in, row.check_out);
          await enqueueNotificationSafely(
            {
              eventType: 'attendance.clock_out',
              entityId: row.id,
              idempotencyKey: `attendance.clock_out:${row.id}`,
              payload: {
                employeeName,
                workDate: row.date,
                checkInTime: row.check_in ? String(row.check_in) : null,
                checkOutTime: String(row.check_out),
                presenceDurationText: presenceText,
              },
            },
            { tx: client },
          );
        }
      }

      await client.query('COMMIT');
    } catch (txErr) {
      await client.query('ROLLBACK').catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }

    const data = mapAttendanceRow(row);

    return res.status(200).json({
      ok: true,
      data,
    });
  } catch (err: any) {
    console.error('[Attendance Controller] createOrUpdateAttendance error:', err);
    return res.status(500).json({
      ok: false,
      error: 'internal_error',
      message: 'Không thể cập nhật chấm công',
    });
  }
}
