export const SITE_FIELD_LABELS: Record<string, string> = {
  brand_key: 'Mã thương hiệu',
  name: 'Tên website',
  origin: 'Tên miền website',
  status: 'Trạng thái website',
  siteName: 'Tên thương hiệu',
  slogan: 'Slogan',
  logoUrl: 'Logo',
  faviconUrl: 'Favicon',
  primaryColor: 'Màu chủ đạo',
  socialTitle: 'Tiêu đề SEO',
  socialDescription: 'Mô tả SEO',
  socialImageUrl: 'Ảnh chia sẻ (OG)',
  phoneDisplay: 'Số điện thoại',
  phoneRaw: 'Số điện thoại (gọi)',
  address1: 'Địa chỉ 1',
  address2: 'Địa chỉ 2',
  facebookUrl: 'Facebook',
  messengerUrl: 'Messenger',
  zaloUrl: 'Zalo',
  kakaoUrl: 'KakaoTalk',
  tiktokUrl: 'TikTok',
  tiktokDisplay: 'TikTok hiển thị',
  telegram_chat_id: 'Telegram Chat ID',
  telegram_topic_id: 'Telegram Topic ID',
  telegram_enabled: 'Bật thông báo Telegram',
  telegram_copy_primary: 'Gửi bản sao về VT AUTO',
};

export interface SiteChangeEntry {
  field: string;
  label: string;
  kind: 'added' | 'removed' | 'changed';
  previous: string | boolean | null;
  next: string | boolean | null;
}

export function maskTelegramValue(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  if (raw.length <= 4) return '***';
  if (raw.startsWith('-100') && raw.length > 8) {
    return `-100***${raw.slice(-4)}`;
  }
  if (raw.length <= 6) {
    return `***${raw.slice(-2)}`;
  }
  return `${raw.slice(0, 2)}***${raw.slice(-3)}`;
}

function normalizeComparable(value: unknown): string | boolean | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return value;
  const s = String(value).trim();
  return s === '' ? null : s;
}

export function buildSiteChangeEntries(
  previous: Record<string, unknown>,
  next: Record<string, unknown>,
  fields: readonly string[],
  options?: { sensitiveFields?: ReadonlySet<string> },
): SiteChangeEntry[] {
  const sensitive = options?.sensitiveFields;
  const changes: SiteChangeEntry[] = [];

  for (const field of fields) {
    const prevVal = normalizeComparable(previous[field]);
    const nextVal = normalizeComparable(next[field]);
    if (prevVal === nextVal) continue;

    const kind: SiteChangeEntry['kind'] =
      prevVal === null ? 'added' : nextVal === null ? 'removed' : 'changed';

    const isSensitive = sensitive?.has(field) ?? false;
    changes.push({
      field,
      label: SITE_FIELD_LABELS[field] || field,
      kind,
      previous: isSensitive ? maskTelegramValue(prevVal) : prevVal,
      next: isSensitive ? maskTelegramValue(nextVal) : nextVal,
    });
  }

  return changes;
}
