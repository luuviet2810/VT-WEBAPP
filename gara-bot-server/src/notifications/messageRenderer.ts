import type { NotificationEventType, TelegramInlineButton } from './types.js';
import { CAR_BRAND_CATALOG } from '../utils/carCatalog.js';

function catalogSummary(brands: unknown, models: unknown): string | null {
  if (!Array.isArray(brands) && !Array.isArray(models)) return null;
  const brandLabels = (Array.isArray(brands) ? brands : []).flatMap((id) => {
    if (id === 'any') return ['Không quan trọng'];
    if (id === 'other') return ['Hãng khác'];
    const brand = CAR_BRAND_CATALOG.find((item) => item.id === id);
    return brand ? [brand.label] : [];
  });
  const modelLabels = (Array.isArray(models) ? models : []).flatMap((key) => {
    if (key === 'any') return ['Dòng xe: Không quan trọng'];
    if (key === 'other') return ['Dòng xe khác'];
    for (const brand of CAR_BRAND_CATALOG) {
      const model = brand.models.find((name) => key === `${brand.id}::${name}`);
      if (model) return [model];
    }
    return [];
  });
  return [brandLabels.join(', ') || 'Chưa chọn hãng', modelLabels.join(', ')].filter(Boolean).join(' | ');
}

const MAX_TELEGRAM_TEXT_LENGTH = 3800;

export function escapeTelegramHtml(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function extractPlateLast4(plate: unknown): string {
  const raw = String(plate ?? '').trim();
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 4) return digits.slice(-4);
  return raw.slice(-4);
}

/**
 * Tên xe theo quy ước VT AUTO: Model + 4 số cuối biển số.
 */
export function formatVehicleShortName(model: unknown, plate: unknown, fallbackLabel?: unknown): string {
  const m = String(model ?? '').trim();
  const last4 = extractPlateLast4(plate);
  if (m && last4) return `${m} ${last4}`;
  if (m) return m;
  if (last4) return `Xe ${last4}`;
  const fb = String(fallbackLabel ?? '').trim();
  return fb || 'Xe chưa rõ tên';
}

export function formatKoreaDateTime(isoOrDate?: unknown): string {
  let dt = new Date();
  if (isoOrDate !== undefined && isoOrDate !== null && String(isoOrDate).trim() !== '') {
    const parsed = new Date(String(isoOrDate));
    if (!Number.isNaN(parsed.getTime())) dt = parsed;
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dt);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')} (KST)`;
}

function formatKrw(value: unknown, allowZero = false): string {
  if (value === null || value === undefined || value === '') return 'Chưa có';
  const num = Number(value);
  if (!Number.isFinite(num)) return 'Chưa có';
  if (num === 0 && !allowZero) return 'Chưa có';
  return `${Math.round(num).toLocaleString('vi-VN')} ₩`;
}

function formatPriceDiff(oldVal: unknown, newVal: unknown): string | null {
  const o = Number(oldVal);
  const n = Number(newVal);
  if (!Number.isFinite(o) || !Number.isFinite(n)) return null;
  const diff = Math.round(n - o);
  if (diff > 0) return `Tăng +${diff.toLocaleString('vi-VN')} ₩`;
  if (diff < 0) return `Giảm -${Math.abs(diff).toLocaleString('vi-VN')} ₩`;
  return '0 ₩';
}

function formatSignedKrw(diffVal: number): string {
  const rounded = Math.round(diffVal);
  if (rounded > 0) return `+${rounded.toLocaleString('vi-VN')} ₩`;
  if (rounded < 0) return `-${Math.abs(rounded).toLocaleString('vi-VN')} ₩`;
  return '0 ₩';
}

function formatVehicleStatusVi(status: unknown): string {
  switch (String(status ?? '').trim()) {
    case 'available':
      return 'Chưa bán';
    case 'deposited':
      return 'Đã cọc';
    case 'sold':
      return 'Đã bán';
    default:
      return String(status || 'Không rõ');
  }
}

function formatMileage(mileage: unknown): string | null {
  if (mileage === null || mileage === undefined || mileage === '') return null;
  const n = Number(mileage);
  if (Number.isFinite(n) && n >= 0) {
    return `${Math.round(n).toLocaleString('vi-VN')} km`;
  }
  return null;
}

function formatDisplayDateVi(dateStr: unknown): string {
  const s = String(dateStr ?? '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return s || 'Chưa rõ';
}

function formatClockHhMm(timeStr: unknown): string | null {
  const s = String(timeStr ?? '').trim();
  if (!s) return null;
  const m = s.match(/^(\d{2}:\d{2})/);
  return m ? m[1] : s;
}

function safeLine(label: string, value: unknown): string | null {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  return `• <b>${escapeTelegramHtml(label)}:</b> ${escapeTelegramHtml(value)}`;
}

/**
 * Xây dựng nút mở Admin hợp lệ:
 * - Chỉ chấp nhận http(s) URL hợp lệ (ưu tiên https, hoặc localhost khi dev)
 * - Tuyệt đối không đưa JWT, token, authorization hoặc secret vào URL
 */
export function buildSafeAdminButton(
  adminBaseUrl: string,
  relativePath: string,
  buttonText = 'Mở trong Admin',
): TelegramInlineButton | null {
  try {
    const cleanBase = (adminBaseUrl || '').trim();
    if (!cleanBase) return null;
    const base = new URL(cleanBase);
    if (base.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(base.hostname)) {
      return null;
    }
    const target = new URL(relativePath, base);
    if (target.origin !== base.origin) return null;

    const lowerUrl = target.toString().toLowerCase();
    if (/(?:token|jwt|auth|secret|password|key)=/i.test(lowerUrl) || /eyJ[A-Za-z0-9_-]{10,}\./.test(lowerUrl)) {
      return null;
    }

    return {
      text: buttonText,
      url: target.toString(),
    };
  } catch {
    return null;
  }
}

function clampHtmlLines(lines: Array<string | null>, maxLen = MAX_TELEGRAM_TEXT_LENGTH): string {
  const nonEmpty = lines.filter((l): l is string => Boolean(l));
  const kept: string[] = [];
  let len = 0;

  for (const line of nonEmpty) {
    const candidateLen = len + (kept.length > 0 ? 1 : 0) + line.length;
    if (candidateLen > maxLen - 30) {
      kept.push('<i>...(đã rút gọn nội dung dài)</i>');
      break;
    }
    kept.push(line);
    len = candidateLen;
  }

  return kept.join('\n');
}

export interface RenderedTelegramMessage {
  html: string;
  inlineButton: TelegramInlineButton | null;
}

export interface PartnerCustomerLeadDetails {
  customerName: string;
  phoneFormatted: string;
  visaSummary: string;
  customBrand: string | null;
  customModel: string | null;
  customerNote: string | null;
}

export function renderNotificationMessage(params: {
  eventType: NotificationEventType;
  entityId: string;
  payload: Record<string, unknown>;
  adminWebUrl: string;
  partnerLead?: PartnerCustomerLeadDetails | null;
}): RenderedTelegramMessage {
  const { eventType, entityId, payload, adminWebUrl, partnerLead } = params;
  const p = payload || {};

  // Vehicle model and label are free text; only show the numeric plate suffix.
  const plateDigits = String(p.plate ?? '').replace(/\D/g, '');
  const vehicleName = plateDigits.length >= 4 ? `Xe ${plateDigits.slice(-4)}` : 'Xe chưa rõ tên';
  const timeText = formatKoreaDateTime(p.occurredAt);
  const actorText = p.actorName || 'Hệ thống';

  switch (eventType) {
    // --- 1. Mua bán xe (6 events) ---
    case 'vehicle.created':
      return {
        html: clampHtmlLines([
          `🚘 <b>NHẬP XE MỚI</b>`,
          safeLine('Tên xe', vehicleName),
          safeLine('Đời xe', p.year),
          safeLine('ODO', formatMileage(p.mileage)),
          safeLine('Giá nhập', formatKrw(p.costPrice, true)),
          Number(p.sellPrice) > 0 ? safeLine('Giá bán dự kiến', formatKrw(p.sellPrice)) : null,
          safeLine('Người thực hiện', actorText),
          safeLine('Thời gian', timeText),
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, `/xe/${encodeURIComponent(entityId)}`, 'Xem chi tiết xe'),
      };

    case 'vehicle.deposited':
      return {
        html: clampHtmlLines([
          `🟡 <b>XE ĐẶT CỌC</b>`,
          safeLine('Tên xe', vehicleName),
          safeLine('Giá bán dự kiến', Number(p.sellPrice) > 0 ? formatKrw(p.sellPrice) : 'Chưa đặt'),
          p.depositAmountKrw != null && Number(p.depositAmountKrw) > 0
            ? safeLine('Tiền đặt cọc', formatKrw(p.depositAmountKrw))
            : null,
          safeLine('Người thực hiện', actorText),
          safeLine('Thời gian', timeText),
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, `/xe/${encodeURIComponent(entityId)}`, 'Xem xe'),
      };

    case 'vehicle.sold': {
      const hasCost = p.costPrice != null && Number(p.costPrice) > 0;
      const hasSell = p.sellPrice != null && Number(p.sellPrice) > 0;
      const priceDiff = hasCost && hasSell ? Number(p.sellPrice) - Number(p.costPrice) : null;
      return {
        html: clampHtmlLines([
          `🟢 <b>XE ĐÃ BÁN</b>`,
          safeLine('Tên xe', vehicleName),
          safeLine('Giá nhập', hasCost ? formatKrw(p.costPrice) : 'Chưa có'),
          hasSell ? safeLine('Giá bán thực tế', formatKrw(p.sellPrice)) : null,
          priceDiff !== null ? safeLine('Chênh lệch mua bán', formatSignedKrw(priceDiff)) : null,
          safeLine('Người thực hiện', actorText),
          safeLine('Thời gian', timeText),
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, `/xe/${encodeURIComponent(entityId)}`, 'Xem lịch sử xe'),
      };
    }

    case 'vehicle.purchase_price_changed':
      return {
        html: clampHtmlLines([
          `💱 <b>THAY ĐỔI GIÁ NHẬP</b>`,
          safeLine('Tên xe', vehicleName),
          safeLine('Giá cũ', formatKrw(p.oldPriceKrw, true)),
          safeLine('Giá mới', formatKrw(p.newPriceKrw, true)),
          safeLine('Biến động', formatPriceDiff(p.oldPriceKrw, p.newPriceKrw)),
          safeLine('Người chỉnh sửa', actorText),
          safeLine('Thời gian', timeText),
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, `/xe/${encodeURIComponent(entityId)}`, 'Xem xe'),
      };

    case 'vehicle.selling_price_changed':
      return {
        html: clampHtmlLines([
          `🏷️ <b>THAY ĐỔI GIÁ BÁN</b>`,
          safeLine('Tên xe', vehicleName),
          safeLine('Giá cũ', formatKrw(p.oldPriceKrw, true)),
          safeLine('Giá mới', formatKrw(p.newPriceKrw, true)),
          safeLine('Biến động', formatPriceDiff(p.oldPriceKrw, p.newPriceKrw)),
          safeLine('Người chỉnh sửa', actorText),
          safeLine('Thời gian', timeText),
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, `/xe/${encodeURIComponent(entityId)}`, 'Xem xe'),
      };

    case 'vehicle.deleted':
      return {
        html: clampHtmlLines([
          `🗑️ <b>XÓA HỒ SƠ XE</b>`,
          safeLine('Tên xe', vehicleName),
          safeLine('Trạng thái trước khi xóa', formatVehicleStatusVi(p.previousStatus)),
          safeLine('Người thực hiện', actorText),
          safeLine('Thời gian', timeText),
        ]),
        inlineButton: null,
      };

    // --- 2. Khách hàng (VT AUTO: không PII; Đối tác: gửi đủ thông tin khách để đối tác liên hệ) ---
    case 'customer_request.created': {
      const hasPartnerSite = Boolean(p.siteId);
      const isPrimaryCopy = p.routeTarget === 'primary_copy';
      if (hasPartnerSite && !isPrimaryCopy && partnerLead) {
        const brandModelBase = catalogSummary(p.preferredBrands, p.preferredModels);
        const customParts = [
          partnerLead.customBrand ? `Hãng khác: ${partnerLead.customBrand}` : null,
          partnerLead.customModel ? `Dòng khác: ${partnerLead.customModel}` : null,
        ].filter(Boolean);
        const fullBrandModel = customParts.length > 0
          ? `${brandModelBase} (${customParts.join(' • ')})`
          : brandModelBase;

        return {
          html: clampHtmlLines([
            `🛎️ <b>KHÁCH TÌM XE MỚI</b>`,
            safeLine('Nguồn website', p.siteName || `Site #${p.siteId}`),
            safeLine('Mã yêu cầu', p.requestCode || entityId),
            safeLine('Khách hàng', partnerLead.customerName),
            safeLine('Số điện thoại', partnerLead.phoneFormatted),
            safeLine('Visa / Đứng tên', partnerLead.visaSummary),
            safeLine('Số chỗ mong muốn', p.seatsSummary),
            safeLine('Hãng và dòng xe', fullBrandModel),
            safeLine('Ngân sách', p.budgetSummary),
            safeLine('Nhiên liệu', p.fuelsSummary),
            safeLine('Thanh toán', p.paymentSummary),
            p.downPaymentKrw != null && Number(p.downPaymentKrw) > 0
              ? safeLine('Trả trước dự kiến', formatKrw(p.downPaymentKrw))
              : null,
            partnerLead.customerNote ? safeLine('Ghi chú', partnerLead.customerNote) : null,
            safeLine('Thời gian gửi', timeText),
          ]),
          inlineButton: null,
        };
      }

      const title = isPrimaryCopy
        ? `🛎️ <b>KHÁCH TÌM XE MỚI (BẢN SAO ĐỐI TÁC)</b>`
        : `🛎️ <b>KHÁCH TÌM XE MỚI</b>`;
      return {
        html: clampHtmlLines([
          title,
          hasPartnerSite ? safeLine('Nguồn website', p.siteName || `Site #${p.siteId}`) : null,
          safeLine('Mã yêu cầu', p.requestCode || entityId),
          safeLine('Số chỗ mong muốn', p.seatsSummary),
          safeLine('Hãng và dòng xe', catalogSummary(p.preferredBrands, p.preferredModels)),
          safeLine('Ngân sách', p.budgetSummary),
          safeLine('Nhiên liệu', p.fuelsSummary),
          safeLine('Thanh toán', p.paymentSummary),
          p.downPaymentKrw != null && Number(p.downPaymentKrw) > 0
            ? safeLine('Trả trước dự kiến', formatKrw(p.downPaymentKrw))
            : null,
          safeLine('Thời gian gửi', timeText),
        ]),
        inlineButton:
          hasPartnerSite && !isPrimaryCopy
            ? null
            : buildSafeAdminButton(
                adminWebUrl,
                `/khach-hang-tim-xe/${encodeURIComponent(entityId)}`,
                'Mở yêu cầu trong Admin',
              ),
      };
    }

    // --- 3. Nhân viên (5 events — Topic NHÂN VIÊN) ---
    case 'attendance.clock_in':
      return {
        html: clampHtmlLines([
          `🟢 <b>NHÂN VIÊN VÀO LÀM</b>`,
          safeLine('Tên nhân viên', p.employeeName || 'Nhân viên'),
          safeLine('Giờ vào làm', formatClockHhMm(p.checkInTime)),
          safeLine('Ngày chấm công', formatDisplayDateVi(p.workDate)),
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, '/cham-cong', 'Xem chấm công'),
      };

    case 'attendance.clock_out':
      return {
        html: clampHtmlLines([
          `🔵 <b>NHÂN VIÊN RA VỀ</b>`,
          safeLine('Tên nhân viên', p.employeeName || 'Nhân viên'),
          safeLine('Giờ vào', formatClockHhMm(p.checkInTime) || 'Chưa có'),
          safeLine('Giờ ra', formatClockHhMm(p.checkOutTime)),
          p.presenceDurationText ? safeLine('Thời gian hiện diện', p.presenceDurationText) : null,
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, '/cham-cong', 'Xem chấm công'),
      };

    case 'task.overdue': {
      const taskList = Array.isArray(p.tasks) ? (p.tasks as Array<Record<string, unknown>>) : [];
      const totalOverdue = Number(p.totalOverdue ?? taskList.length ?? 0);
      const lines: Array<string | null> = [
        `⚠️ <b>CÔNG VIỆC QUÁ HẠN</b>`,
        safeLine('Tổng số công việc quá hạn', `${totalOverdue} công việc`),
      ];
      if (taskList.length > 0) {
        taskList.forEach((t, idx) => {
          const assignee = escapeTelegramHtml(t.assigneeName || 'Chưa phân công');
          const deadline = escapeTelegramHtml(t.deadlineDisplay || 'Chưa rõ');
          const overdue = escapeTelegramHtml(t.overdueDurationText || 'Quá hạn');
          lines.push(
            `${idx + 1}. <b>Công việc</b>\n   Phụ trách: ${assignee} | Hạn: ${deadline} (${overdue})`,
          );
        });
        const rem = Number(p.remainingCount ?? 0);
        if (rem > 0) {
          lines.push(`<i>...và còn ${rem} công việc quá hạn khác.</i>`);
        }
      } else {
        lines.push(
          safeLine('Phụ trách', p.assigneeName || 'Chưa phân công'),
          safeLine('Deadline', [p.dueDate, p.dueTime].filter(Boolean).join(' ')),
          safeLine('Quá hạn', p.overdueDurationText),
        );
      }
      lines.push(safeLine('Thời gian tổng hợp', timeText));
      return {
        html: clampHtmlLines(lines),
        inlineButton: buildSafeAdminButton(adminWebUrl, '/nhiem-vu', 'Mở danh sách công việc'),
      };
    }

    case 'checksheet.completed':
      return {
        html: clampHtmlLines([
          `✅ <b>HOÀN THÀNH CHECKSHEET</b>`,
          safeLine('Tên xe', vehicleName),
          safeLine('Loại phiếu', p.checkType === 'out' ? 'Đầu ra' : 'Đầu vào'),
          safeLine('Người kiểm tra', p.checkerName || 'Chưa rõ'),
          safeLine('Thời gian hoàn thành', timeText),
          p.issueCount !== undefined && p.issueCount !== null
            ? safeLine('Số vấn đề phát hiện', `${p.issueCount} vấn đề`)
            : null,
        ]),
        inlineButton: buildSafeAdminButton(
          adminWebUrl,
          p.vehicleId
            ? `/xe/${encodeURIComponent(String(p.vehicleId))}?tab=${p.checkType === 'out' ? 'checkout' : 'checkin'}`
            : '/xe',
          'Mở checksheet',
        ),
      };

    case 'account.pending_approval':
      return {
        html: clampHtmlLines([
          `👤 <b>TÀI KHOẢN MỚI CHỜ DUYỆT</b>`,
          safeLine('Tên hiển thị', p.staffName),
          safeLine('Thời gian đăng ký', timeText),
          safeLine('Trạng thái', 'Chờ duyệt'),
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, '/nhan-vien', 'Quản lý tài khoản'),
      };

    // --- 4. Nhắc nhở (2 events) ---
    case 'reminder.songnung_expiring':
      return {
        html: clampHtmlLines([
          `⚠️ <b>SẮP HẾT HẠN SONG NƯNG</b>`,
          safeLine('Xe', vehicleName),
          safeLine('Ngày hết hạn', p.expiryDate),
          p.daysRemaining !== undefined ? safeLine('Còn lại', `${p.daysRemaining} ngày`) : null,
          safeLine('Thời gian', timeText),
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, `/xe/${encodeURIComponent(entityId)}`, 'Mở hồ sơ xe'),
      };

    case 'reminder.inspection_expiring':
      return {
        html: clampHtmlLines([
          `🔧 <b>SẮP HẾT HẠN ĐĂNG KIỂM</b>`,
          safeLine('Xe', vehicleName),
          safeLine('Ngày hết hạn', p.expiryDate),
          p.daysRemaining !== undefined ? safeLine('Còn lại', `${p.daysRemaining} ngày`) : null,
          safeLine('Thời gian', timeText),
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, `/xe/${encodeURIComponent(entityId)}`, 'Mở hồ sơ xe'),
      };

    // --- 5. Báo cáo (1 event) ---
    case 'report.daily':
      return {
        html: clampHtmlLines([
          `📊 <b>BÁO CÁO VẬN HÀNH NGÀY ${escapeTelegramHtml(p.reportDate || '')}</b>`,
          safeLine('Xe đang sẵn bán', p.availableCount),
          safeLine('Xe đang đặt cọc', p.depositedCount),
          safeLine('Xe bán hôm nay', p.soldTodayCount),
          safeLine('Yêu cầu tìm xe mới', p.newRequestsCount),
          safeLine('Việc đang tồn / quá hạn', `${p.pendingTasksCount ?? 0} / ${p.overdueTasksCount ?? 0}`),
          safeLine('Thời gian', timeText),
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, '/', 'Xem Dashboard'),
      };
  }
}
