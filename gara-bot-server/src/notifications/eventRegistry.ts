import type { NotificationEventType, NotificationTopicKey } from './types.js';

export interface NotificationEventDefinition {
  eventType: NotificationEventType;
  topicKey: NotificationTopicKey;
  topicLabel: string;
  entityType: 'vehicle' | 'vehicle_request' | 'attendance' | 'task' | 'check_sheet' | 'user' | 'daily_report';
  defaultEnabled: boolean;
  defaultSoundMode: 'normal' | 'silent';
  respectsQuietHours: boolean;
  description: string;
}

export const EVENT_REGISTRY: Record<NotificationEventType, NotificationEventDefinition> = {
  // 1. Mua bán xe (TOPIC_VEHICLES)
  'vehicle.created': {
    eventType: 'vehicle.created',
    topicKey: 'vehicles',
    topicLabel: 'Mua bán xe',
    entityType: 'vehicle',
    defaultEnabled: true,
    defaultSoundMode: 'normal',
    respectsQuietHours: true,
    description: 'Thông báo khi thêm xe mới vào kho bãi.',
  },
  'vehicle.deposited': {
    eventType: 'vehicle.deposited',
    topicKey: 'vehicles',
    topicLabel: 'Mua bán xe',
    entityType: 'vehicle',
    defaultEnabled: true,
    defaultSoundMode: 'normal',
    respectsQuietHours: true,
    description: 'Thông báo khi xe chuyển trạng thái đặt cọc.',
  },
  'vehicle.sold': {
    eventType: 'vehicle.sold',
    topicKey: 'vehicles',
    topicLabel: 'Mua bán xe',
    entityType: 'vehicle',
    defaultEnabled: true,
    defaultSoundMode: 'normal',
    respectsQuietHours: true,
    description: 'Thông báo khi xe hoàn tất giao dịch đã bán.',
  },
  'vehicle.purchase_price_changed': {
    eventType: 'vehicle.purchase_price_changed',
    topicKey: 'vehicles',
    topicLabel: 'Mua bán xe',
    entityType: 'vehicle',
    defaultEnabled: true,
    defaultSoundMode: 'normal',
    respectsQuietHours: true,
    description: 'Thông báo khi cập nhật giá nhập xe.',
  },
  'vehicle.selling_price_changed': {
    eventType: 'vehicle.selling_price_changed',
    topicKey: 'vehicles',
    topicLabel: 'Mua bán xe',
    entityType: 'vehicle',
    defaultEnabled: true,
    defaultSoundMode: 'normal',
    respectsQuietHours: true,
    description: 'Thông báo khi cập nhật giá bán niêm yết của xe.',
  },
  'vehicle.deleted': {
    eventType: 'vehicle.deleted',
    topicKey: 'vehicles',
    topicLabel: 'Mua bán xe',
    entityType: 'vehicle',
    defaultEnabled: true,
    defaultSoundMode: 'normal',
    respectsQuietHours: true,
    description: 'Thông báo khi xóa hồ sơ xe khỏi hệ thống.',
  },

  // 2. Khách hàng (TOPIC_CUSTOMERS)
  'customer_request.created': {
    eventType: 'customer_request.created',
    topicKey: 'customers',
    topicLabel: 'KHÁCH TÌM XE',
    entityType: 'vehicle_request',
    defaultEnabled: true,
    defaultSoundMode: 'normal',
    respectsQuietHours: false,
    description: 'Thông báo khi có yêu cầu tìm xe mới từ khách (không gồm SĐT/visa).',
  },

  // 3. Nhân viên (TOPIC_STAFF)
  'attendance.clock_in': {
    eventType: 'attendance.clock_in',
    topicKey: 'staff',
    topicLabel: 'NHÂN VIÊN',
    entityType: 'attendance',
    defaultEnabled: true,
    defaultSoundMode: 'silent',
    respectsQuietHours: true,
    description: 'Thông báo nhân viên chấm công vào ca.',
  },
  'attendance.clock_out': {
    eventType: 'attendance.clock_out',
    topicKey: 'staff',
    topicLabel: 'NHÂN VIÊN',
    entityType: 'attendance',
    defaultEnabled: true,
    defaultSoundMode: 'silent',
    respectsQuietHours: true,
    description: 'Thông báo nhân viên chấm công tan ca.',
  },
  'task.overdue': {
    eventType: 'task.overdue',
    topicKey: 'reminders',
    topicLabel: 'NHẮC NHỞ',
    entityType: 'task',
    defaultEnabled: true,
    defaultSoundMode: 'normal',
    respectsQuietHours: true,
    description: 'Thông báo công việc/nhiệm vụ bị quá hạn.',
  },
  'checksheet.completed': {
    eventType: 'checksheet.completed',
    topicKey: 'staff',
    topicLabel: 'NHÂN VIÊN',
    entityType: 'check_sheet',
    defaultEnabled: true,
    defaultSoundMode: 'silent',
    respectsQuietHours: true,
    description: 'Thông báo hoàn tất phiếu kiểm tra xe đầu vào/đầu ra.',
  },
  'account.pending_approval': {
    eventType: 'account.pending_approval',
    topicKey: 'staff',
    topicLabel: 'NHÂN VIÊN',
    entityType: 'user',
    defaultEnabled: true,
    defaultSoundMode: 'normal',
    respectsQuietHours: true,
    description: 'Thông báo có tài khoản nhân viên mới đăng ký chờ Admin duyệt.',
  },

  // 4. Nhắc nhở (TOPIC_REMINDERS)
  'reminder.songnung_expiring': {
    eventType: 'reminder.songnung_expiring',
    topicKey: 'reminders',
    topicLabel: 'NHẮC NHỞ',
    entityType: 'vehicle',
    defaultEnabled: true,
    defaultSoundMode: 'normal',
    respectsQuietHours: true,
    description: 'Nhắc nhở xe sắp đến hạn Song nưng.',
  },
  'reminder.inspection_expiring': {
    eventType: 'reminder.inspection_expiring',
    topicKey: 'reminders',
    topicLabel: 'NHẮC NHỞ',
    entityType: 'vehicle',
    defaultEnabled: true,
    defaultSoundMode: 'normal',
    respectsQuietHours: true,
    description: 'Nhắc nhở xe sắp đến hạn đăng kiểm.',
  },

  // 5. Báo cáo (TOPIC_REPORTS)
  'report.daily': {
    eventType: 'report.daily',
    topicKey: 'reports',
    topicLabel: 'BÁO CÁO',
    entityType: 'daily_report',
    defaultEnabled: true,
    defaultSoundMode: 'silent',
    respectsQuietHours: true,
    description: 'Báo cáo tổng hợp vận hành cuối ngày.',
  },
};

export const ALL_NOTIFICATION_EVENTS = Object.keys(EVENT_REGISTRY) as NotificationEventType[];

export function isRegisteredEventType(eventType: string): eventType is NotificationEventType {
  return Object.prototype.hasOwnProperty.call(EVENT_REGISTRY, eventType);
}

export function getEventDefinition(eventType: NotificationEventType): NotificationEventDefinition {
  const def = EVENT_REGISTRY[eventType];
  if (!def) {
    throw new Error(`Unregistered notification event type: ${String(eventType)}`);
  }
  return def;
}

/**
 * Các khóa bị cấm tuyệt đối không cho lọt vào payload outbox / tin nhắn Telegram
 * để ngăn rò rỉ PII khách hàng, token, hoặc dữ liệu nhị phân/Base64.
 */
const BLOCKED_PAYLOAD_KEYS = new Set([
  'phone',
  'phonenumber',
  'phoneraw',
  'phonenormalized',
  'tel',
  'visa',
  'visatype',
  'othervisa',
  'customvisa',
  'fullname',
  'customername',
  'customernote',
  'othernotes',
  'email',
  'password',
  'passwordhash',
  'jwt',
  'token',
  'bottoken',
  'secret',
  'authorization',
  'cookie',
  'address',
  'base64',
  'imagebase64',
  'imagedata',
  'avatar',
]);

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === undefined || value === null) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    // Chặn data URI / Base64 dài
    if (/^data:image\//i.test(trimmed) || (trimmed.length > 500 && /^[A-Za-z0-9+/=]+$/.test(trimmed))) {
      return '[OMITTED_BINARY]';
    }
    return trimmed.length > 400 ? `${trimmed.slice(0, 397)}...` : trimmed;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const cleanObj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const normalizedKey = k.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (BLOCKED_PAYLOAD_KEYS.has(normalizedKey)) continue;
      cleanObj[k] = sanitizeValue(v, depth + 1);
    }
    return cleanObj;
  }
  return String(value).slice(0, 200);
}

export function sanitizeNotificationPayload(rawPayload: Record<string, unknown>): Record<string, unknown> {
  const sanitized = sanitizeValue(rawPayload, 0);
  const result =
    sanitized && typeof sanitized === 'object' && !Array.isArray(sanitized)
      ? (sanitized as Record<string, unknown>)
      : {};
  const byteSize = new TextEncoder().encode(JSON.stringify(result)).byteLength;
  if (byteSize > 8000) {
    throw new Error(`Notification payload exceeds minimal 8KB limit (${byteSize} bytes)`);
  }
  return result;
}
