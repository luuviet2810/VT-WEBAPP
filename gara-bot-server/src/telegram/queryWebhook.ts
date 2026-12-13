import { Router } from 'express';
import { timingSafeEqual } from 'crypto';
import { query } from '../database/index.js';

const router = Router();
const help = 'Tra cứu: “xe 30A-12345”, “xe Hyundai”, “xe sắp hết đăng kiểm” hoặc “xe quá hạn 성능”. Sắp hết tính 30 ngày gồm hôm nay, theo giờ Hàn Quốc.';
type Intent = { type: 'vehicle'; plate: string } | { type: 'vehicle_suffix'; suffix: string; name?: string } | { type: 'model'; name: string } | { type: 'expiry'; column: 'registration_expiry_date' | 'song_nung_expiry_date'; period: 'expired' | 'upcoming'; all?: boolean } | { type: 'count' } | { type: 'help' };
type Button = { text: string; callback_data?: string; url?: string };
type Answer = { text: string; buttons?: Button[][] };
const escapeHtml = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function displayDate(v: unknown): string {
  const m = String(v ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : 'Chưa cập nhật';
}
function carName(v: any): string { return escapeHtml(([v.brand, v.model].filter(Boolean).join(' ') || 'Xe').slice(0, 100)); }
function plate(v: any): string { return escapeHtml(String(v.plate || 'Chưa có biển số').slice(0, 40)); }
function adminLink(id: string): Button { return { text: 'Mở hồ sơ xe', url: `${(env('ADMIN_WEB_URL') || 'https://admin-vtauto.vercel.app').replace(/\/$/, '')}/xe/${encodeURIComponent(id)}` }; }

export function parseIntent(text: string): Intent {
  const normalized = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const plateMatch = text.toUpperCase().match(/(?:^|\s)(\d{2,3}[A-Z가-힣]{1,3}[- .]?\d{2,5}(?:[. -]\d{2,3})?)(?=$|\s|[?!,])/u)?.[1];
  if (plateMatch) return { type: 'vehicle', plate: plateMatch.replace(/[^A-Z0-9가-힣]/gu, '') };
  const suffix = normalized.match(/(?:^|\D)(\d{4})(?!\d)/)?.[1];
  const explicitList = /\b(?:xe nao|danh sach|nhung xe|cac xe|xe sap het|xe qua han|xe het han|xe da het han)\b/.test(normalized);
  const afterXe = text.match(/\bxe\s+([^?!,.]+)/i)?.[1]?.trim();
  const vehicleName = afterXe?.replace(/\b\d{4}\b/g, '').replace(/\s+/g, ' ').trim();
  const usableName = vehicleName && !/^(?:nào|nao|đã|da|đang|dang|sắp|sap|hết|het|quá|qua|có|co)\b/i.test(vehicleName) ? vehicleName : undefined;
  if (suffix) return { type: 'vehicle_suffix', suffix, ...(usableName ? { name: usableName } : {}) };
  if (!explicitList && usableName && usableName.length <= 100) return { type: 'model', name: usableName };
  const period = /qua han|het han|da het|expired/.test(normalized) && !/sap het han/.test(normalized) ? 'expired' : 'upcoming';
  const all = /tat ca trang thai|bao gom xe da ban|ca xe da ban/.test(normalized);
  if (explicitList && /dang kiem|dang ky/.test(normalized)) return { type: 'expiry', column: 'registration_expiry_date', period, all };
  if (explicitList && (/song nung/.test(normalized) || text.includes('성능'))) return { type: 'expiry', column: 'song_nung_expiry_date', period, all };
  if (/bao nhieu|so luong|tong so/.test(normalized) && /xe/.test(normalized)) return { type: 'count' };
  return { type: 'help' };
}

export async function answerQuery(text: string, db: typeof query = query, callback?: string): Promise<Answer> {
  const pageMatch = callback?.match(/^exp:([rs]):([eu]):([01]):(\d{1,5})$/);
  const vehicleMatch = callback?.match(/^car:([0-9a-f-]{36})$/i);
  const intent: Intent = pageMatch ? { type: 'expiry', column: pageMatch[1] === 'r' ? 'registration_expiry_date' : 'song_nung_expiry_date', period: pageMatch[2] === 'e' ? 'expired' : 'upcoming', all: pageMatch[3] === '1' } : parseIntent(text);
  const page = pageMatch ? Math.max(1, Number(pageMatch[4])) : 1;
  if (vehicleMatch) {
    const result = await db('SELECT id, plate, brand, model, registration_expiry_date::text, song_nung_expiry_date::text FROM vehicles WHERE id::text = $1 AND status <> $2', [vehicleMatch[1], 'sold']);
    const v = result.rows[0];
    return v ? { text: `<b>${carName(v)} · ${plate(v)}</b>\nĐăng kiểm: ${displayDate(v.registration_expiry_date)}\n성능: ${displayDate(v.song_nung_expiry_date)}`, buttons: [[adminLink(String(v.id))]] } : { text: 'Không tìm thấy hồ sơ xe đang quản lý.' };
  }
  if (callback && !pageMatch) return { text: 'Lựa chọn không hợp lệ.' };
  if (intent.type === 'help') return { text: escapeHtml(help) };
  if (intent.type === 'count') {
    const result = await db("SELECT count(*)::int AS count FROM vehicles WHERE status <> 'sold'");
    return { text: `<b>🚘 XE ĐANG QUẢN LÝ</b>\nTổng số: ${Number(result.rows[0].count)}` };
  }
  if (intent.type === 'vehicle' || intent.type === 'vehicle_suffix' || intent.type === 'model') {
    let where: string;
    let params: string[];
    if (intent.type === 'vehicle') {
      where = "regexp_replace(upper(plate), '[^A-Z0-9가-힣]', '', 'g') = $1";
      params = [intent.plate];
    } else if (intent.type === 'vehicle_suffix') {
      where = "right(regexp_replace(plate, '[^0-9]', '', 'g'), 4) = $1";
      params = [intent.suffix];
      if (intent.name) {
        where += " AND (brand ILIKE $2 ESCAPE '\\' OR model ILIKE $2 ESCAPE '\\')";
        params.push(`%${intent.name.replace(/[\\%_]/g, '\\$&')}%`);
      }
    } else {
      where = "(brand ILIKE $1 ESCAPE '\\' OR model ILIKE $1 ESCAPE '\\')";
      params = [`%${intent.name.replace(/[\\%_]/g, '\\$&')}%`];
    }
    const result = await db(`SELECT id, plate, brand, model, registration_expiry_date::text, song_nung_expiry_date::text FROM vehicles WHERE ${where} AND status <> 'sold' ORDER BY created_at DESC LIMIT 11`, params);
    if (!result.rows.length) return { text: 'Không tìm thấy hồ sơ xe đang quản lý.' };
    if (result.rows.length === 1) {
      const v = result.rows[0];
      return { text: `<b>🚘 ${carName(v)} · ${plate(v)}</b>\nĐăng kiểm: ${displayDate(v.registration_expiry_date)}\n성능: ${displayDate(v.song_nung_expiry_date)}`, buttons: [[adminLink(String(v.id))]] };
    }
    return { text: `<b>🔎 NHIỀU XE PHÙ HỢP</b>\nChọn xe để xem chi tiết:\n\n${result.rows.slice(0, 10).map((v: any, i: number) => `${i + 1}. <b>${carName(v)} · ${plate(v)}</b>`).join('\n\n')}${result.rows.length > 10 ? '\n\nCòn kết quả khác, hãy tìm cụ thể hơn.' : ''}`, buttons: result.rows.slice(0, 10).map((v: any, i: number) => [{ text: `Chọn xe ${i + 1}`, callback_data: `car:${v.id}` }]) };
  }
  const column = intent.column;
  const condition = intent.period === 'expired' ? `${column} < (now() AT TIME ZONE 'Asia/Seoul')::date` : `${column} >= (now() AT TIME ZONE 'Asia/Seoul')::date AND ${column} < (now() AT TIME ZONE 'Asia/Seoul')::date + 30`;
  const filter = `${condition}${intent.all ? '' : " AND status <> 'sold'"}`;
  const totalResult = await db(`SELECT count(*)::int AS total FROM vehicles WHERE ${filter}`);
  const total = Number(totalResult.rows[0].total);
  const maxPage = Math.max(1, Math.ceil(total / 10));
  const current = Math.min(page, maxPage);
  const result = await db(`SELECT id, plate, brand, model, ${column}::text AS expiry, ((now() AT TIME ZONE 'Asia/Seoul')::date - ${column})::int AS days_overdue FROM vehicles WHERE ${filter} ORDER BY ${column} ASC, id ASC LIMIT 10 OFFSET $1`, [(current - 1) * 10]);
  const label = column === 'registration_expiry_date' ? 'ĐĂNG KIỂM' : '성능';
  const title = intent.period === 'expired' ? 'ĐÃ HẾT HẠN' : 'SẮP HẾT HẠN';
  const rows = result.rows.map((v: any, i: number) => `${(current - 1) * 10 + i + 1}. <b>${carName(v)} · ${plate(v)}</b>\nHạn ${escapeHtml(label)}: ${displayDate(v.expiry)}\n${Number(v.days_overdue) > 0 ? `Quá hạn ${Number(v.days_overdue)} ngày` : Number(v.days_overdue) === 0 ? 'Hết hạn hôm nay' : `Còn ${-Number(v.days_overdue)} ngày`}`);
  const code = `exp:${column === 'registration_expiry_date' ? 'r' : 's'}:${intent.period === 'expired' ? 'e' : 'u'}:${intent.all ? '1' : '0'}`;
  const nav: Button[] = [];
  if (current > 1) nav.push({ text: '‹ Trước', callback_data: `${code}:${current - 1}` });
  if (current < maxPage) nav.push({ text: 'Sau ›', callback_data: `${code}:${current + 1}` });
  return { text: `<b>📋 ${escapeHtml(label)} ${title}</b>\nTổng: ${total} xe · Trang ${current}/${maxPage}${intent.all ? ' · Mọi trạng thái' : ' · Đang quản lý'}${rows.length ? `\n\n${rows.join('\n\n')}` : '\n\nKhông có xe phù hợp.'}`, buttons: [...result.rows.map((v: any, i: number) => [{ ...adminLink(String(v.id)), text: `Mở xe ${(current - 1) * 10 + i + 1}` }]), ...(nav.length ? [nav] : [])] };
}

function env(name: string): string {
  try { return (globalThis as any).Deno?.env?.get?.(name) ?? process.env[name] ?? ''; } catch { return process.env[name] ?? ''; }
}

router.post('/api/telegram/webhook', async (req, res) => {
  const secret = env('TELEGRAM_WEBHOOK_SECRET');
  const chatId = env('TELEGRAM_HUB_CHAT_ID').trim();
  const token = env('TELEGRAM_HUB_BOT_TOKEN').trim();
  const allowedUserId = env('TELEGRAM_QUERY_ALLOWED_USER_ID').trim();
  if (!secret || !/^-[0-9]+$/.test(chatId) || !token || !/^[1-9][0-9]*$/.test(allowedUserId)) return res.status(503).json({ ok: false });
  const supplied = req.get('X-Telegram-Bot-Api-Secret-Token') || '';
  const expectedBytes = new TextEncoder().encode(secret);
  const suppliedBytes = new TextEncoder().encode(supplied);
  if (expectedBytes.length !== suppliedBytes.length || !timingSafeEqual(expectedBytes, suppliedBytes)) return res.status(401).json({ ok: false });
  const callback = req.body?.callback_query;
  const message = callback?.message ?? req.body?.message;
  const sender = callback?.from ?? message?.from;
  const privateChat = message?.chat?.type === 'private' && String(message.chat.id) === allowedUserId;
  const authorizedGroup = ['group', 'supergroup'].includes(message?.chat?.type) && String(message.chat.id) === chatId;
  if (!message || String(sender?.id) !== allowedUserId || sender?.is_bot !== false || (!privateChat && !authorizedGroup) || (callback ? typeof callback.data !== 'string' : typeof message.text !== 'string' || !message.text.trim())) return res.json({ ok: true });
  try {
    const answer = await answerQuery((message.text || '').slice(0, 1000), query, callback?.data);
    const payload: Record<string, unknown> = { chat_id: message.chat.id, text: answer.text, parse_mode: 'HTML' };
    if (answer.buttons?.length) payload.reply_markup = { inline_keyboard: answer.buttons };
    if (callback) payload.message_id = message.message_id;
    else { payload.reply_to_message_id = message.message_id; if (Number.isSafeInteger(message.message_thread_id) && message.message_thread_id > 0) payload.message_thread_id = message.message_thread_id; }
    const method = callback ? 'editMessageText' : 'sendMessage';
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(10000) });
    if (!response.ok || !(await response.json() as any).ok) throw new Error('telegram_send_failed');
    if (callback?.id) await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ callback_query_id: callback.id }), signal: AbortSignal.timeout(10000) }).catch(() => {});
    return res.json({ ok: true });
  } catch {
    console.error('[telegram-query] request failed');
    return res.status(500).json({ ok: false });
  }
});

export default router;
