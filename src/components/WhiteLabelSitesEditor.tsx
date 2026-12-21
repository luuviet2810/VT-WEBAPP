import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  Facebook,
  Globe2,
  History,
  ImagePlus,
  Loader2,
  MailPlus,
  MapPin,
  MessageCircle,
  MessageSquare,
  Monitor,
  Music2,
  Palette,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  Send,
  Settings2,
  ShieldBan,
  Smartphone,
  Sparkles,
  Trash2,
  Undo2,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { apiDelete, apiGet, apiPost, apiPut, getApiBaseUrl } from '../services/api.client'
import { useIsAdminMode } from '../hooks/useAuthRole'
import {
  THEME_PRESETS,
  clampNumber,
  deriveThemeFromBranding,
  type BackgroundAttachmentMode,
  type BackgroundPositionMode,
  type BackgroundSizeMode,
  type ThemePresetId,
} from '../public/themeUtils'

export type SiteStatus = 'draft' | 'active' | 'disabled'
export type TabKey = 'branding' | 'contact' | 'settings'
export type UploadField = 'logoUrl' | 'faviconUrl' | 'socialImageUrl' | 'bgDesktopUrl' | 'bgMobileUrl' | 'bgFooterUrl'

export type WhiteLabelSite = {
  id: string | number
  brand_key: string
  origin: string | null
  name: string
  status: SiteStatus
  branding: Record<string, unknown>
  ui_version?: string | null
  previous_ui_version?: string | null
  auto_update_ui?: boolean
  telegram_chat_id?: string | null
  telegram_topic_id?: number | null
  telegram_enabled?: boolean
  telegram_copy_primary?: boolean
  telegram_confirmed_at?: string | null
  telegram_last_status?: 'untested' | 'confirmed' | 'failed' | null
  telegram_last_error?: string | null
  telegram_last_tested_at?: string | null
}

export interface EditorForm {
  brandKey: string
  domainInput: string
  status: SiteStatus
  siteName: string
  slogan: string
  logoUrl: string
  faviconUrl: string
  primaryColor: string
  themePreset: ThemePresetId
  themeSecondaryColor: string
  themeAccentColor: string
  themePageBackground: string
  themeFooterBackground: string
  themeTextColor: string
  themeGradient: string
  bgDesktopUrl: string
  bgMobileUrl: string
  bgFooterUrl: string
  bgOpacity: number
  bgSize: BackgroundSizeMode
  bgPosition: BackgroundPositionMode
  bgOverlayColor: string
  bgOverlayOpacity: number
  bgBlur: number
  bgAttachment: BackgroundAttachmentMode
  bgFooterOpacity: number
  phone: string
  address1: string
  address2: string
  facebookUrl: string
  messengerUrl: string
  zaloUrl: string
  kakaoUrl: string
  tiktokUrl: string
  socialTitle: string
  socialDescription: string
  socialImageUrl: string
}

type InvitationRow = {
  id: string
  email: string
  status: 'pending' | 'accepted' | 'revoked' | 'expired'
  expires_at: string
  accepted_at: string | null
  revoked_at: string | null
  created_at: string
}

type MemberRow = {
  id: string
  user_id: string
  role: string
  status: 'active' | 'revoked'
  accepted_at: string | null
  revoked_at: string | null
  user_name: string
  user_email: string
  user_role?: string
}

type ActivityRow = {
  id: string
  actor_email: string | null
  action: string
  details: Record<string, unknown>
  created_at: string
}

const PRESET_THEMES = THEME_PRESETS

const PRESET_COLORS = [
  { hex: '#1f59a8', label: 'Xanh dương' },
  { hex: '#0f172a', label: 'Đen xám' },
  { hex: '#059669', label: 'Xanh ngọc' },
  { hex: '#dc2626', label: 'Đỏ' },
  { hex: '#d97706', label: 'Vàng cam' },
  { hex: '#7c3aed', label: 'Tím' },
  { hex: '#0d9488', label: 'Xanh cổ vịt' },
]

const STATUS_META: Record<SiteStatus, { label: string; badge: string }> = {
  draft: { label: 'Bản nháp', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  active: { label: 'Hoạt động', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  disabled: { label: 'Đã tắt', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
}

const INVITE_STATUS_META: Record<InvitationRow['status'], { label: string; badge: string }> = {
  pending: { label: 'Đang chờ', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  accepted: { label: 'Đã chấp nhận', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  revoked: { label: 'Đã thu hồi', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
  expired: { label: 'Hết hạn', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
}

const ACTION_LABELS: Record<string, string> = {
  invitation_created: 'Đã tạo liên kết mời đối tác',
  invitation_resent: 'Đã tạo lại liên kết mời đối tác',
  invitation_accepted: 'Đối tác đã chấp nhận lời mời',
  invitation_revoked: 'Đã thu hồi lời mời',
  invitation_archived: 'Đã lưu trữ lời mời',
  access_revoked: 'Đã thu hồi quyền truy cập đối tác',
  access_restored: 'Đã khôi phục quyền truy cập đối tác',
  partner_deleted: 'Đã xóa đối tác',
  site_updated: 'Đã cập nhật thông tin website',
  branding_updated: 'Đã cập nhật thương hiệu website',
  telegram_config_updated: 'Đã cập nhật thông báo Telegram',
  telegram_test_succeeded: 'Kiểm tra Telegram thành công',
  telegram_test_failed: 'Kiểm tra Telegram thất bại',
  asset_uploaded: 'Đã tải lên hình ảnh thương hiệu',
  preview_opened: 'Đã mở xem trước website',
}

function formatManagerApiError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : ''
  if (!raw) return fallback
  const map: Record<string, string> = {
    invitation_not_found: 'Không tìm thấy lời mời này. Danh sách đã được làm mới.',
    invitation_already_accepted: 'Lời mời này đã được đối tác chấp nhận.',
    invitation_not_archivable: 'Chỉ có thể lưu trữ lời mời đã hết hạn hoặc đã thu hồi.',
    member_not_found: 'Không tìm thấy thành viên hoặc quyền truy cập này.',
    member_not_revoked: 'Chỉ có thể xóa đối tác đã bị thu hồi quyền truy cập.',
    email_belongs_to_staff_or_admin: 'Email này đang thuộc tài khoản Admin/Staff nội bộ. Vui lòng dùng email riêng cho đối tác.',
    invalid_email: 'Địa chỉ email không hợp lệ.',
    invalid_request: 'Yêu cầu không hợp lệ. Vui lòng tải lại trang và thử lại.',
  }
  return map[raw] || raw
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

export function fromSite(site: WhiteLabelSite): EditorForm {
  const b = site.branding || {}
  const derived = deriveThemeFromBranding(b)
  return {
    brandKey: site.brand_key,
    domainInput: site.origin || '',
    status: site.status || 'draft',
    siteName: str(b.siteName) || site.name || '',
    slogan: str(b.slogan) || str(b.tagline),
    logoUrl: str(b.logoUrl),
    faviconUrl: str(b.faviconUrl),
    primaryColor: derived.primary,
    themePreset: derived.preset,
    themeSecondaryColor: derived.secondary,
    themeAccentColor: derived.accent,
    themePageBackground: derived.pageBackground,
    themeFooterBackground: derived.footerBackground,
    themeTextColor: derived.text,
    themeGradient: derived.gradient,
    bgDesktopUrl: derived.bgDesktopUrl,
    bgMobileUrl: derived.bgMobileUrl,
    bgFooterUrl: derived.bgFooterUrl,
    bgOpacity: derived.bgOpacity,
    bgSize: derived.bgSize,
    bgPosition: derived.bgPosition,
    bgOverlayColor: derived.bgOverlayColor,
    bgOverlayOpacity: derived.bgOverlayOpacity,
    bgBlur: derived.bgBlur,
    bgAttachment: derived.bgAttachment,
    bgFooterOpacity: derived.bgFooterOpacity,
    phone: str(b.phoneDisplay) || str(b.phoneRaw),
    address1: str(b.address1),
    address2: str(b.address2),
    facebookUrl: str(b.facebookUrl),
    messengerUrl: str(b.messengerUrl),
    zaloUrl: str(b.zaloUrl),
    kakaoUrl: str(b.kakaoUrl),
    tiktokUrl: str(b.tiktokUrl),
    socialTitle: str(b.socialTitle),
    socialDescription: str(b.socialDescription),
    socialImageUrl: str(b.socialImageUrl),
  }
}

export function blankForm(preset: ThemePresetId = 'default'): EditorForm {
  const base = THEME_PRESETS[preset]
  return {
    brandKey: '',
    domainInput: '',
    status: 'draft',
    siteName: '',
    slogan: '',
    logoUrl: '',
    faviconUrl: '',
    primaryColor: base.primary,
    themePreset: preset,
    themeSecondaryColor: base.secondary,
    themeAccentColor: base.accent,
    themePageBackground: base.pageBackground,
    themeFooterBackground: base.footerBackground,
    themeTextColor: base.text,
    themeGradient: base.gradient,
    bgDesktopUrl: '',
    bgMobileUrl: '',
    bgFooterUrl: '',
    bgOpacity: 18,
    bgSize: 'cover',
    bgPosition: 'center',
    bgOverlayColor: '#ffffff',
    bgOverlayOpacity: 65,
    bgBlur: 0,
    bgAttachment: 'scroll',
    bgFooterOpacity: 22,
    phone: '',
    address1: '',
    address2: '',
    facebookUrl: '',
    messengerUrl: '',
    zaloUrl: '',
    kakaoUrl: '',
    tiktokUrl: '',
    socialTitle: '',
    socialDescription: '',
    socialImageUrl: '',
  }
}

export function buildBrandingPayload(form: EditorForm): Record<string, unknown> {
  const siteName = form.siteName.trim()
  const phoneDisplay = form.phone.trim()
  const phoneRaw = normalizePhoneRaw(phoneDisplay)
  const tiktokUrl = form.tiktokUrl.trim()
  const tiktokDisplay = deriveTiktokDisplay(tiktokUrl)
  const derived = deriveThemeFromBranding({
    themePreset: form.themePreset,
    primaryColor: form.primaryColor,
    themeSecondaryColor: form.themeSecondaryColor,
    themeAccentColor: form.themeAccentColor,
    themePageBackground: form.themePageBackground,
    themeFooterBackground: form.themeFooterBackground,
    themeTextColor: form.themeTextColor,
    bgDesktopUrl: form.bgDesktopUrl,
    bgMobileUrl: form.bgMobileUrl,
    bgFooterUrl: form.bgFooterUrl,
    bgOpacity: form.bgOpacity,
    bgSize: form.bgSize,
    bgPosition: form.bgPosition,
    bgOverlayColor: form.bgOverlayColor,
    bgOverlayOpacity: form.bgOverlayOpacity,
    bgBlur: form.bgBlur,
    bgAttachment: form.bgAttachment,
    bgFooterOpacity: form.bgFooterOpacity,
  })
  return {
    siteName,
    tagline: '',
    slogan: form.slogan.trim(),
    logoUrl: form.logoUrl.trim(),
    faviconUrl: form.faviconUrl.trim(),
    primaryColor: derived.primary,
    themePreset: derived.preset,
    themeSecondaryColor: derived.secondary,
    themeAccentColor: derived.accent,
    themePageBackground: derived.pageBackground,
    themeFooterBackground: derived.footerBackground,
    themeTextColor: derived.text,
    themeGradient: derived.gradient,
    bgDesktopUrl: derived.bgDesktopUrl,
    bgMobileUrl: derived.bgMobileUrl,
    bgFooterUrl: derived.bgFooterUrl,
    bgOpacity: clampNumber(derived.bgOpacity, 0, 100, 18),
    bgSize: derived.bgSize,
    bgPosition: derived.bgPosition,
    bgOverlayColor: derived.bgOverlayColor,
    bgOverlayOpacity: clampNumber(derived.bgOverlayOpacity, 0, 95, 65),
    bgBlur: clampNumber(derived.bgBlur, 0, 16, 0),
    bgAttachment: derived.bgAttachment,
    bgFooterOpacity: clampNumber(derived.bgFooterOpacity, 0, 100, 22),
    socialTitle: form.socialTitle.trim(),
    socialDescription: form.socialDescription.trim(),
    socialImageUrl: form.socialImageUrl.trim(),
    address1: form.address1.trim(),
    address2: form.address2.trim(),
    phoneDisplay,
    phoneRaw,
    facebookUrl: form.facebookUrl.trim(),
    messengerUrl: form.messengerUrl.trim(),
    zaloUrl: form.zaloUrl.trim(),
    kakaoUrl: form.kakaoUrl.trim(),
    tiktokUrl,
    tiktokDisplay,
  }
}

function generateBrandKey(siteName: string): string {
  const ascii = siteName
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32)
  const suffix = Math.random().toString(36).slice(2, 6)
  return `${ascii || 'brand'}_${suffix}`
}

export function normalizePhoneRaw(display: string): string {
  const trimmed = display.trim()
  if (!trimmed) return ''
  const digits = trimmed.replace(/\D/g, '')
  if (!digits) return ''
  if (trimmed.startsWith('+')) return `+${digits}`
  if (digits.startsWith('0')) return `+82${digits.slice(1)}`
  if (digits.startsWith('82')) return `+${digits}`
  return `+${digits}`
}

export function deriveTiktokDisplay(url: string): string {
  const trimmed = url.trim()
  if (!trimmed) return ''
  const match = trimmed.match(/tiktok\.com\/(@[^/?#\s]+)/i)
  return match ? match[1] : ''
}

export function normalizeDomainToOrigin(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  const url = new URL(withScheme)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hostname.includes('*')) {
    throw new Error('invalid_domain')
  }
  return url.origin
}

export function isValidWebUrl(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return true
  try {
    const u = new URL(trimmed)
    return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password
  } catch {
    return false
  }
}

export function serializeForm(form: EditorForm): string {
  return JSON.stringify(form)
}

export async function directPutToPresignedR2(
  uploadUrl: string,
  file: File,
  outerSignal: AbortSignal,
  timeoutMs = 25000,
): Promise<void> {
  const putController = new AbortController()
  let putTimedOut = false
  const putTimer = setTimeout(() => {
    putTimedOut = true
    putController.abort()
  }, timeoutMs)
  const onOuterAbort = () => putController.abort()
  outerSignal.addEventListener('abort', onOuterAbort, { once: true })
  try {
    const r2Res = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type },
      body: file,
      signal: putController.signal,
    })
    if (!r2Res.ok) {
      throw new Error(`Tải ảnh lên lưu trữ thất bại (HTTP ${r2Res.status}).`)
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      if (putTimedOut) throw new Error('Tải ảnh lên lưu trữ bị quá thời gian (25s). Vui lòng thử lại.')
      const abortErr = new Error('Yêu cầu đã bị hủy.') as Error & { errorCode?: string }
      abortErr.errorCode = 'aborted'
      throw abortErr
    }
    throw err
  } finally {
    clearTimeout(putTimer)
    outerSignal.removeEventListener('abort', onOuterAbort)
  }
}

export function ImageUploadCard({
  label,
  hint,
  value,
  uploading,
  compact = false,
  onUpload,
  onRemove,
}: {
  label: string
  hint: string
  value: string
  uploading: boolean
  compact?: boolean
  onUpload: (file: File) => void
  onRemove: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-slate-800">{label}</div>
          <div className="mt-0.5 text-xs text-slate-500">{hint}</div>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          disabled={uploading}
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onUpload(file)
            e.target.value = ''
          }}
        />
      </div>

      <div className={`mt-3 flex ${compact ? 'items-center gap-3' : 'flex-col sm:flex-row sm:items-center gap-4'}`}>
        <div
          className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-white ${
            compact ? 'h-14 w-14' : 'h-24 w-44'
          }`}
        >
          {value ? (
            <img src={value} alt={label} className="max-h-full max-w-full object-contain p-1.5" />
          ) : (
            <div className="flex flex-col items-center gap-1 text-slate-400">
              <ImagePlus size={compact ? 18 : 22} />
              {!compact && <span className="text-[11px]">Chưa có ảnh</span>}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="btn-secondary !min-h-[38px] !px-3.5 !py-2 text-xs"
          >
            {uploading ? (
              <Loader2 size={14} className="animate-spin" />
            ) : value ? (
              <RefreshCw size={14} />
            ) : (
              <ImagePlus size={14} />
            )}
            {uploading ? 'Đang tải ảnh...' : value ? 'Thay đổi ảnh' : 'Tải ảnh lên'}
          </button>
          {value && (
            <button
              type="button"
              disabled={uploading}
              onClick={onRemove}
              className="btn-danger !min-h-[38px] !px-3.5 !py-2 text-xs"
            >
              <Trash2 size={14} />
              Xóa
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export function SiteTelegramSettingsSection({
  mode = 'admin',
  site,
  onSiteUpdated,
}: {
  mode?: 'admin' | 'partner'
  site: WhiteLabelSite
  onSiteUpdated: (updated: WhiteLabelSite) => void
}) {
  const apiPrefix = mode === 'partner' ? '/api/partner/sites' : '/api/branding/sites'
  const [chatIdInput, setChatIdInput] = useState(site.telegram_chat_id || '')
  const [topicIdInput, setTopicIdInput] = useState(
    site.telegram_topic_id != null ? String(site.telegram_topic_id) : '',
  )
  const [enabled, setEnabled] = useState(Boolean(site.telegram_enabled))
  const [copyPrimary, setCopyPrimary] = useState(Boolean(site.telegram_copy_primary))
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    setChatIdInput(site.telegram_chat_id || '')
    setTopicIdInput(site.telegram_topic_id != null ? String(site.telegram_topic_id) : '')
    setEnabled(Boolean(site.telegram_enabled))
    setCopyPrimary(Boolean(site.telegram_copy_primary))
    setNotice(null)
  }, [site.id, site.telegram_chat_id, site.telegram_topic_id, site.telegram_enabled, site.telegram_copy_primary])

  const trimmedChatId = chatIdInput.trim()
  const trimmedTopicId = topicIdInput.trim()
  const parsedTopicId = trimmedTopicId === '' ? null : Number(trimmedTopicId)
  const isDestinationMatchingSaved =
    (site.telegram_chat_id || '') === trimmedChatId &&
    (site.telegram_topic_id ?? null) === parsedTopicId
  const isConfirmed = Boolean(site.telegram_confirmed_at) && isDestinationMatchingSaved && Boolean(trimmedChatId)

  const handleTest = async () => {
    setNotice(null)
    if (!/^-?[1-9]\d{4,18}$/.test(trimmedChatId)) {
      setNotice({ kind: 'error', text: 'Telegram Chat ID không hợp lệ (ví dụ: -1001234567890 hoặc ID số).' })
      return
    }
    if (trimmedTopicId !== '' && (!Number.isInteger(parsedTopicId) || (parsedTopicId ?? 0) <= 1)) {
      setNotice({ kind: 'error', text: 'Topic ID phải là số nguyên lớn hơn 1 (hoặc để trống).' })
      return
    }
    setTesting(true)
    try {
      const res = await apiPost<{ confirmed: boolean; site: WhiteLabelSite }>(
        `${apiPrefix}/${encodeURIComponent(String(site.id))}/telegram/test`,
        {
          telegram_chat_id: trimmedChatId,
          telegram_topic_id: parsedTopicId,
        },
      )
      if (res?.site) onSiteUpdated(res.site)
      setNotice({
        kind: 'success',
        text: 'Đã gửi thông báo thử thành công. Bạn có thể bật nhận thông báo cho website này.',
      })
    } catch (err: any) {
      setEnabled(false)
      setNotice({
        kind: 'error',
        text: err?.message || 'Không thể gửi thông báo thử tới Telegram.',
      })
    } finally {
      setTesting(false)
    }
  }

  const handleSave = async () => {
    setNotice(null)
    if (trimmedChatId !== '' && !/^-?[1-9]\d{4,18}$/.test(trimmedChatId)) {
      setNotice({ kind: 'error', text: 'Telegram Chat ID không hợp lệ (ví dụ: -1001234567890 hoặc ID số).' })
      return
    }
    if (trimmedTopicId !== '' && (!Number.isInteger(parsedTopicId) || (parsedTopicId ?? 0) <= 1)) {
      setNotice({ kind: 'error', text: 'Topic ID phải là số nguyên lớn hơn 1 (hoặc để trống).' })
      return
    }
    if (enabled && !isConfirmed) {
      setNotice({
        kind: 'error',
        text: 'Vui lòng gửi thông báo thử thành công trước khi bật thông báo Telegram.',
      })
      return
    }
    setSaving(true)
    try {
      const payload =
        mode === 'partner'
          ? {
              telegram_chat_id: trimmedChatId || null,
              telegram_topic_id: trimmedChatId ? parsedTopicId : null,
              telegram_enabled: enabled,
            }
          : {
              telegram_chat_id: trimmedChatId || null,
              telegram_topic_id: trimmedChatId ? parsedTopicId : null,
              telegram_enabled: enabled,
              telegram_copy_primary: copyPrimary,
            }
      const updated = await apiPut<WhiteLabelSite>(
        `${apiPrefix}/${encodeURIComponent(String(site.id))}/telegram`,
        payload,
      )
      onSiteUpdated(updated)
      setNotice({ kind: 'success', text: 'Đã lưu cấu hình thông báo Telegram.' })
    } catch (err: any) {
      setNotice({ kind: 'error', text: err?.message || 'Không thể lưu cấu hình Telegram.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4" data-testid="site-telegram-settings">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Send size={15} className="text-brand-600" />
            Thông báo Telegram (Khách tìm xe)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {mode === 'admin'
              ? 'Chỉ Admin nhìn thấy và chỉnh sửa. Yêu cầu tìm xe từ website này sẽ gửi về Telegram riêng bên dưới.'
              : 'Yêu cầu tìm xe từ website này sẽ gửi về Telegram riêng bên dưới sau khi gửi thử thành công.'}
          </p>
        </div>

        {isConfirmed ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
            <Check size={12} />
            Đã xác nhận
          </span>
        ) : site.telegram_last_status === 'failed' && isDestinationMatchingSaved ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
            <AlertCircle size={12} />
            Lỗi gửi thử
          </span>
        ) : trimmedChatId ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
            <Clock size={12} />
            Chưa kiểm tra
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            Chưa cấu hình
          </span>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Telegram Chat ID</label>
          <input
            data-testid="site-telegram-chat-id-input"
            className="input font-mono text-sm"
            placeholder="Ví dụ: -1001234567890"
            value={chatIdInput}
            onChange={(e) => {
              setChatIdInput(e.target.value)
              setEnabled(false)
            }}
          />
        </div>
        <div>
          <label className="label">Topic ID (tùy chọn)</label>
          <input
            data-testid="site-telegram-topic-id-input"
            className="input font-mono text-sm"
            placeholder="Chỉ dùng cho nhóm Forum (> 1)"
            value={topicIdInput}
            onChange={(e) => {
              setTopicIdInput(e.target.value)
              setEnabled(false)
            }}
          />
        </div>
      </div>

      <div className="space-y-2.5 pt-1">
        <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            data-testid="site-telegram-enabled-toggle"
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            checked={enabled}
            disabled={!isConfirmed}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          <span>
            <span className="font-medium text-slate-900">Bật gửi thông báo khách tìm xe về Telegram này</span>
            {!isConfirmed && (
              <span className="block text-xs text-slate-500">
                Cần gửi thông báo thử thành công trước khi bật.
              </span>
            )}
          </span>
        </label>

        {mode === 'admin' && (
          <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              data-testid="site-telegram-copy-primary-toggle"
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              checked={copyPrimary}
              onChange={(e) => setCopyPrimary(e.target.checked)}
            />
            <span>
              <span className="font-medium text-slate-900">Gửi thêm bản sao về Telegram chính VT AUTO</span>
              <span className="block text-xs text-slate-500">
                Mặc định tắt — chỉ bật nếu Admin VT AUTO muốn theo dõi song song các yêu cầu từ website này.
              </span>
            </span>
          </label>
        )}
      </div>

      {site.telegram_last_error && site.telegram_last_status === 'failed' && !notice && (
        <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          Lỗi lần thử gần nhất: {site.telegram_last_error}
        </div>
      )}

      {notice && (
        <div
          className={`rounded-lg px-3 py-2 text-xs font-medium ${
            notice.kind === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <button
          type="button"
          data-testid="site-telegram-test-btn"
          disabled={testing || saving || !trimmedChatId}
          onClick={() => void handleTest()}
          className="btn-secondary text-xs"
        >
          {testing ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          <span>Gửi thông báo thử</span>
        </button>

        <button
          type="button"
          data-testid="site-telegram-save-btn"
          disabled={saving || testing}
          onClick={() => void handleSave()}
          className="btn-primary text-xs"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          <span>Lưu cấu hình Telegram</span>
        </button>
      </div>
    </div>
  )
}

function LivePreviewPanel({
  mode,
  site,
  form,
  previewing,
  onOpenNewTab,
}: {
  mode: 'admin' | 'partner'
  site?: WhiteLabelSite | null
  form: EditorForm
  previewing: boolean
  onOpenNewTab: () => void
}) {
  const [device, setDevice] = useState<'mobile' | 'desktop'>('desktop')
  const [previewToken, setPreviewToken] = useState<string>('')
  const [loadingToken, setLoadingToken] = useState(false)
  const [tokenError, setTokenError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const formRef = useRef(form)
  formRef.current = form

  const siteId = site?.id ? String(site.id) : ''

  const fetchToken = useCallback(async () => {
    if (!siteId) {
      setPreviewToken('')
      return
    }
    setLoadingToken(true)
    setTokenError(null)
    try {
      const endpoint =
        mode === 'partner'
          ? `/api/partner/sites/${encodeURIComponent(siteId)}/preview-token`
          : `/api/preview/sites/${encodeURIComponent(siteId)}/token`
      const { token } = await apiPost<{ token: string }>(endpoint, undefined, { timeoutMs: 15000 })
      setPreviewToken(token)
    } catch (err) {
      setTokenError(err instanceof Error ? err.message : 'Không thể tải bản xem trước.')
    } finally {
      setLoadingToken(false)
    }
  }, [mode, siteId])

  useEffect(() => {
    void fetchToken()
  }, [fetchToken, reloadNonce])

  const pushBrandingToIframe = useCallback((nextForm: EditorForm) => {
    const win = iframeRef.current?.contentWindow
    if (!win) return
    try {
      win.postMessage(
        { type: 'vt:preview-branding', branding: buildBrandingPayload(nextForm) },
        window.location.origin,
      )
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      if (event.data?.type === 'vt:preview-ready') {
        pushBrandingToIframe(formRef.current)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [pushBrandingToIframe])

  useEffect(() => {
    pushBrandingToIframe(form)
  }, [form, pushBrandingToIframe])

  const iframeSrc = previewToken
    ? `${window.location.origin}/?mode=public#preview=${encodeURIComponent(previewToken)}`
    : ''

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 sm:p-4 lg:sticky lg:top-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Xem trước thực tế
          </span>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
            Real-time
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setDevice('desktop')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                device === 'desktop' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Monitor size={13} />
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setDevice('mobile')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                device === 'mobile' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smartphone size={13} />
              Mobile
            </button>
          </div>
          <button
            type="button"
            disabled={!siteId || loadingToken}
            onClick={() => setReloadNonce((n) => n + 1)}
            title="Làm mới bản xem trước"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={13} className={loadingToken ? 'animate-spin' : ''} />
            Làm mới
          </button>
          {site?.origin && site?.status === 'active' && (
            <a
              href={site.origin}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink size={13} />
              Mở web
            </a>
          )}
          <button
            type="button"
            disabled={previewing || !siteId}
            onClick={onOpenNewTab}
            title="Mở bản xem trước ở tab mới"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Eye size={13} />
          </button>
        </div>
      </div>

      {!siteId ? (
        <div className="flex h-[540px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          Lưu website mới lần đầu để kích hoạt bản xem trước thực tế.
        </div>
      ) : tokenError ? (
        <div className="flex h-[540px] flex-col items-center justify-center gap-3 rounded-xl border border-rose-200 bg-white p-6 text-center text-sm text-rose-700">
          <p>{tokenError}</p>
          <button
            type="button"
            onClick={() => void fetchToken()}
            className="btn-secondary !min-h-[36px] !px-3 !py-1.5 text-xs"
          >
            Thử lại
          </button>
        </div>
      ) : !iframeSrc || loadingToken ? (
        <div className="flex h-[540px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-500">
          <Loader2 size={16} className="animate-spin" />
          Đang tải bản xem trước...
        </div>
      ) : (
        <div className="flex justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-200/60 p-2">
          <div
            className={`overflow-hidden rounded-xl border border-slate-300 bg-white shadow-lg transition-all duration-200 ${
              device === 'mobile' ? 'w-[390px] max-w-full' : 'w-full'
            }`}
          >
            <iframe
              key={`${siteId}-${reloadNonce}`}
              ref={iframeRef}
              title="Xem trước website khách hàng"
              src={iframeSrc}
              onLoad={() => pushBrandingToIframe(formRef.current)}
              className="h-[620px] w-full bg-white"
            />
          </div>
        </div>
      )}
      <p className="mt-2 text-[11px] text-slate-500">
        Mọi thay đổi màu sắc, logo và hình nền được cập nhật ngay lập tức trên bản xem trước mà không ảnh hưởng website thực tế cho tới khi bạn bấm Lưu.
      </p>
    </div>
  )
}

/**
 * Approved 3-tab Website Branding CMS reused by both Admin (`/website-doi-tac`)
 * and restricted Partner self-service (`/partner`).
 */
export function BrandingCmsEditor({
  mode,
  form,
  tab,
  uploadingField,
  saving,
  previewing,
  isDirty,
  feedback,
  site,
  onSiteUpdated,
  onTabChange,
  onUpdateField,
  onReplaceForm,
  onDiscard,
  onUpload,
  onSave,
  onPreview,
}: {
  mode: 'admin' | 'partner'
  form: EditorForm
  tab: TabKey
  uploadingField: UploadField | null
  saving: boolean
  previewing: boolean
  isDirty: boolean
  feedback: { kind: 'success' | 'error'; text: string; onRetry?: () => void } | null
  site?: WhiteLabelSite | null
  onSiteUpdated?: (updated: WhiteLabelSite) => void
  onTabChange: (t: TabKey) => void
  onUpdateField: <K extends keyof EditorForm>(key: K, value: EditorForm[K]) => void
  onReplaceForm?: (next: EditorForm) => void
  onDiscard?: () => void
  onUpload: (field: UploadField, file: File) => void
  onSave: () => void
  onPreview: () => void
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [bgAdvancedOpen, setBgAdvancedOpen] = useState(false)
  const [openSections, setOpenSections] = useState({
    theme: true,
    identity: true,
    background: false,
  })
  const [undoStack, setUndoStack] = useState<EditorForm[]>([])
  const lastSiteKeyRef = useRef<string>('')
  const [domainChecking, setDomainChecking] = useState(false)
  const [domainCheckResult, setDomainCheckResult] = useState<{ ok: boolean; text: string } | null>(null)
  const autoSeoTitle = [form.siteName.trim(), form.slogan.trim()].filter(Boolean).join(' — ') || 'Tên thương hiệu — Slogan'
  const autoSeoDesc = form.slogan.trim() || 'Mô tả tự động theo slogan của thương hiệu'

  const siteIdentity = site?.id ? String(site.id) : 'new'
  useEffect(() => {
    if (lastSiteKeyRef.current !== siteIdentity) {
      lastSiteKeyRef.current = siteIdentity
      setUndoStack([])
    }
  }, [siteIdentity])

  const applyFormPatch = useCallback(
    (patch: Partial<EditorForm>) => {
      setUndoStack((prev) => [...prev.slice(-24), form])
      if (onReplaceForm) {
        onReplaceForm({ ...form, ...patch })
      } else {
        for (const [k, v] of Object.entries(patch) as Array<[keyof EditorForm, EditorForm[keyof EditorForm]]>) {
          onUpdateField(k, v)
        }
      }
    },
    [form, onReplaceForm, onUpdateField],
  )

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return
    const previous = undoStack[undoStack.length - 1]
    setUndoStack((prev) => prev.slice(0, -1))
    if (onReplaceForm) {
      onReplaceForm(previous)
    }
  }, [undoStack, onReplaceForm])

  const handleResetAppearance = useCallback(() => {
    const base = THEME_PRESETS[form.themePreset]
    applyFormPatch({
      primaryColor: base.primary,
      themeSecondaryColor: base.secondary,
      themeAccentColor: base.accent,
      themePageBackground: base.pageBackground,
      themeFooterBackground: base.footerBackground,
      themeTextColor: base.text,
      themeGradient: base.gradient,
      bgDesktopUrl: '',
      bgMobileUrl: '',
      bgFooterUrl: '',
      bgOpacity: 18,
      bgSize: 'cover',
      bgPosition: 'center',
      bgOverlayColor: '#ffffff',
      bgOverlayOpacity: 65,
      bgBlur: 0,
      bgAttachment: 'scroll',
      bgFooterOpacity: 22,
    })
  }, [form.themePreset, applyFormPatch])

  const tabs: ReadonlyArray<readonly [TabKey, string, typeof Sparkles]> = [
    ['branding', 'Thương hiệu', Sparkles],
    ['contact', 'Liên hệ', Phone],
    ['settings', 'Cài đặt', Settings2],
  ]

  return (
    <>
      <section className="card overflow-hidden">
        <div className="flex border-b border-slate-200 bg-slate-50/60 px-3 pt-2 sm:px-5">
          {tabs.map(([key, label, Icon]) => {
            const active = tab === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => onTabChange(key)}
                className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
                  active
                    ? 'border-brand-600 text-brand-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon size={16} />
                {label}
              </button>
            )
          })}
        </div>

        <div className="p-4 sm:p-6">
          {tab === 'branding' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                {/* Action toolbar: Undo / Discard / Reset */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={undoStack.length === 0}
                      onClick={handleUndo}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <Undo2 size={13} />
                      Hoàn tác
                    </button>
                    {onDiscard && (
                      <button
                        type="button"
                        disabled={!isDirty}
                        onClick={() => {
                          setUndoStack([])
                          onDiscard()
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <X size={13} />
                        Hủy thay đổi
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleResetAppearance}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw size={13} />
                    Khôi phục mặc định
                  </button>
                </div>

                {/* Section 1: Theme Preset & Brand Colors (2-3 colors) */}
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <button
                    type="button"
                    aria-expanded={openSections.theme}
                    onClick={() => setOpenSections((s) => ({ ...s, theme: !s.theme }))}
                    className="flex w-full items-center justify-between bg-slate-50/70 px-4 py-3 text-left text-sm font-bold text-slate-800 hover:bg-slate-100/70"
                  >
                    <span className="flex items-center gap-2">
                      <Palette size={15} className="text-brand-600" />
                      Giao diện &amp; Màu thương hiệu
                    </span>
                    {openSections.theme ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </button>
                  {openSections.theme && (
                    <div className="space-y-4 border-t border-slate-200 p-4">
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {(Object.entries(PRESET_THEMES) as Array<[ThemePresetId, (typeof PRESET_THEMES)[ThemePresetId]]>).map(
                          ([key, preset]) => {
                            const selectedPreset = form.themePreset === key
                            return (
                              <button
                                key={key}
                                type="button"
                                aria-pressed={selectedPreset}
                                onClick={() => {
                                  applyFormPatch({
                                    themePreset: key,
                                    primaryColor: preset.primary,
                                    themeSecondaryColor: preset.secondary,
                                    themeAccentColor: preset.accent,
                                    themePageBackground: preset.pageBackground,
                                    themeFooterBackground: preset.footerBackground,
                                    themeTextColor: preset.text,
                                    themeGradient: preset.gradient,
                                  })
                                }}
                                className={`overflow-hidden rounded-xl border-2 text-left transition ${
                                  selectedPreset
                                    ? 'border-brand-600 ring-2 ring-brand-500/20'
                                    : 'border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                <div className="h-9" style={{ background: preset.gradient }} />
                                <div className="bg-white px-3 py-2">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-slate-800">{preset.label}</span>
                                    {selectedPreset && <Check size={14} className="text-brand-600" />}
                                  </div>
                                  <p className="mt-0.5 text-[10px] leading-snug text-slate-500">{preset.subtitle}</p>
                                </div>
                              </button>
                            )
                          },
                        )}
                      </div>

                      <div>
                        <div className="mb-2 text-xs font-semibold text-slate-600">
                          Màu thương hiệu (tự động phối màu toàn trang)
                        </div>
                        <div className="grid gap-2.5 sm:grid-cols-3">
                          {(
                            [
                              ['primaryColor', 'Màu chính'],
                              ['themeSecondaryColor', 'Màu tối / Footer'],
                              ['themeAccentColor', 'Màu nhấn'],
                            ] as const
                          ).map(([field, label]) => (
                            <label key={field} className="text-xs font-medium text-slate-600">
                              {label}
                              <span className="mt-1 flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2">
                                <input
                                  type="color"
                                  aria-label={label}
                                  value={form[field]}
                                  onChange={(e) => {
                                    const next = e.target.value
                                    const patch: Partial<EditorForm> = { [field]: next }
                                    if (field === 'themeSecondaryColor') {
                                      patch.themeFooterBackground = next
                                    }
                                    applyFormPatch(patch)
                                  }}
                                  className="h-6 w-6 shrink-0 cursor-pointer border-0 bg-transparent p-0"
                                />
                                <input
                                  type="text"
                                  aria-label={`${label} HEX`}
                                  value={form[field]}
                                  maxLength={7}
                                  onChange={(e) => {
                                    const val = e.target.value
                                    const patch: Partial<EditorForm> = { [field]: val }
                                    if (field === 'themeSecondaryColor' && /^#[0-9a-fA-F]{6}$/.test(val)) {
                                      patch.themeFooterBackground = val
                                    }
                                    applyFormPatch(patch)
                                  }}
                                  className="w-full min-w-0 border-0 bg-transparent font-mono text-[11px] text-slate-700 outline-none"
                                />
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Section 2: Logo & Brand Identity */}
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <button
                    type="button"
                    aria-expanded={openSections.identity}
                    onClick={() => setOpenSections((s) => ({ ...s, identity: !s.identity }))}
                    className="flex w-full items-center justify-between bg-slate-50/70 px-4 py-3 text-left text-sm font-bold text-slate-800 hover:bg-slate-100/70"
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles size={15} className="text-brand-600" />
                      Logo &amp; Thông tin thương hiệu
                    </span>
                    {openSections.identity ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </button>
                  {openSections.identity && (
                    <div className="space-y-4 border-t border-slate-200 p-4">
                      <ImageUploadCard
                        label="Logo thương hiệu"
                        hint="Hỗ trợ PNG, JPEG, WebP tối đa 2 MB."
                        value={form.logoUrl}
                        uploading={uploadingField === 'logoUrl'}
                        onUpload={(file) => onUpload('logoUrl', file)}
                        onRemove={() => applyFormPatch({ logoUrl: '' })}
                      />
                      {mode === 'partner' && (
                        <ImageUploadCard
                          label="Favicon tùy chỉnh (tùy chọn)"
                          hint="Mặc định tự động lấy theo logo thương hiệu."
                          value={form.faviconUrl}
                          uploading={uploadingField === 'faviconUrl'}
                          compact
                          onUpload={(file) => onUpload('faviconUrl', file)}
                          onRemove={() => applyFormPatch({ faviconUrl: '' })}
                        />
                      )}
                      <div>
                        <label className="label">
                          Tên thương hiệu <span className="text-rose-500">*</span>
                        </label>
                        <input
                          className="input"
                          required
                          maxLength={120}
                          placeholder="Ví dụ: T-auto"
                          value={form.siteName}
                          onChange={(e) => onUpdateField('siteName', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="label">Slogan</label>
                        <input
                          className="input"
                          maxLength={250}
                          placeholder="Ví dụ: Xe cũ tại Hàn Quốc"
                          value={form.slogan}
                          onChange={(e) => onUpdateField('slogan', e.target.value)}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Section 3: Background Image Customization */}
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <button
                    type="button"
                    aria-expanded={openSections.background}
                    onClick={() => setOpenSections((s) => ({ ...s, background: !s.background }))}
                    className="flex w-full items-center justify-between bg-slate-50/70 px-4 py-3 text-left text-sm font-bold text-slate-800 hover:bg-slate-100/70"
                  >
                    <span className="flex items-center gap-2">
                      <ImagePlus size={15} className="text-brand-600" />
                      Hình nền website
                    </span>
                    {openSections.background ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </button>
                  {openSections.background && (
                    <div className="space-y-4 border-t border-slate-200 p-4">
                      <ImageUploadCard
                        label="Hình nền Desktop"
                        hint="Hiển thị nhẹ phía sau danh sách xe trên máy tính (tối đa 2 MB)."
                        value={form.bgDesktopUrl}
                        uploading={uploadingField === 'bgDesktopUrl'}
                        compact
                        onUpload={(file) => onUpload('bgDesktopUrl', file)}
                        onRemove={() => applyFormPatch({ bgDesktopUrl: '' })}
                      />
                      <ImageUploadCard
                        label="Hình nền Mobile (tùy chọn)"
                        hint="Mặc định dùng chung hình nền Desktop nếu để trống."
                        value={form.bgMobileUrl}
                        uploading={uploadingField === 'bgMobileUrl'}
                        compact
                        onUpload={(file) => onUpload('bgMobileUrl', file)}
                        onRemove={() => applyFormPatch({ bgMobileUrl: '' })}
                      />
                      <ImageUploadCard
                        label="Hình nền Footer (tùy chọn)"
                        hint="Hiển thị chìm ở phần chân trang."
                        value={form.bgFooterUrl}
                        uploading={uploadingField === 'bgFooterUrl'}
                        compact
                        onUpload={(file) => onUpload('bgFooterUrl', file)}
                        onRemove={() => applyFormPatch({ bgFooterUrl: '' })}
                      />

                      <div className="rounded-xl border border-slate-200 bg-slate-50/60">
                        <button
                          type="button"
                          onClick={() => setBgAdvancedOpen((v) => !v)}
                          aria-expanded={bgAdvancedOpen}
                          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100/60"
                        >
                          <span>Tùy chỉnh nâng cao (độ mờ, lớp phủ, vị trí)</span>
                          {bgAdvancedOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </button>
                        {bgAdvancedOpen && (
                          <div className="space-y-3 border-t border-slate-200 bg-white p-3.5 text-xs">
                            <label className="block font-medium text-slate-600">
                              Độ rõ hình nền trang: <span className="font-bold text-slate-900">{form.bgOpacity}%</span>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                value={form.bgOpacity}
                                onChange={(e) => applyFormPatch({ bgOpacity: Number(e.target.value) })}
                                className="mt-1 w-full accent-brand-600"
                              />
                            </label>
                            <label className="block font-medium text-slate-600">
                              Độ rõ hình nền Footer: <span className="font-bold text-slate-900">{form.bgFooterOpacity}%</span>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                value={form.bgFooterOpacity}
                                onChange={(e) => applyFormPatch({ bgFooterOpacity: Number(e.target.value) })}
                                className="mt-1 w-full accent-brand-600"
                              />
                            </label>
                            <div className="grid gap-2.5 sm:grid-cols-2">
                              <label className="font-medium text-slate-600">
                                Kích thước
                                <select
                                  className="input mt-1 !py-1.5 text-xs"
                                  value={form.bgSize}
                                  onChange={(e) => applyFormPatch({ bgSize: e.target.value as BackgroundSizeMode })}
                                >
                                  <option value="cover">Cover (phủ kín)</option>
                                  <option value="contain">Contain (vừa khung)</option>
                                  <option value="auto">Original (gốc)</option>
                                </select>
                              </label>
                              <label className="font-medium text-slate-600">
                                Vị trí
                                <select
                                  className="input mt-1 !py-1.5 text-xs"
                                  value={form.bgPosition}
                                  onChange={(e) => applyFormPatch({ bgPosition: e.target.value as BackgroundPositionMode })}
                                >
                                  <option value="center">Giữa (Center)</option>
                                  <option value="top">Trên (Top)</option>
                                  <option value="bottom">Dưới (Bottom)</option>
                                  <option value="left">Trái (Left)</option>
                                  <option value="right">Phải (Right)</option>
                                </select>
                              </label>
                            </div>
                            <div className="grid gap-2.5 sm:grid-cols-2">
                              <label className="font-medium text-slate-600">
                                Màu lớp phủ bảo vệ chữ
                                <span className="mt-1 flex h-8 items-center gap-2 rounded-lg border border-slate-200 px-2">
                                  <input
                                    type="color"
                                    value={form.bgOverlayColor}
                                    onChange={(e) => applyFormPatch({ bgOverlayColor: e.target.value })}
                                    className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                                  />
                                  <span className="font-mono text-[11px]">{form.bgOverlayColor}</span>
                                </span>
                              </label>
                              <label className="font-medium text-slate-600">
                                Cuộn nền
                                <select
                                  className="input mt-1 !py-1.5 text-xs"
                                  value={form.bgAttachment}
                                  onChange={(e) => applyFormPatch({ bgAttachment: e.target.value as BackgroundAttachmentMode })}
                                >
                                  <option value="scroll">Cuộn theo trang (Scroll)</option>
                                  <option value="fixed">Cố định (Fixed)</option>
                                </select>
                              </label>
                            </div>
                            <label className="block font-medium text-slate-600">
                              Độ phủ lớp bảo vệ chữ: <span className="font-bold text-slate-900">{form.bgOverlayOpacity}%</span>
                              <input
                                type="range"
                                min={0}
                                max={95}
                                value={form.bgOverlayOpacity}
                                onChange={(e) => applyFormPatch({ bgOverlayOpacity: Number(e.target.value) })}
                                className="mt-1 w-full accent-brand-600"
                              />
                            </label>
                            <label className="block font-medium text-slate-600">
                              Độ làm mờ nhẹ (Blur): <span className="font-bold text-slate-900">{form.bgBlur}px</span>
                              <input
                                type="range"
                                min={0}
                                max={16}
                                value={form.bgBlur}
                                onChange={(e) => applyFormPatch({ bgBlur: Number(e.target.value) })}
                                className="mt-1 w-full accent-brand-600"
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {mode === 'partner' && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50">
                    <button
                      type="button"
                      onClick={() => setAdvancedOpen((v) => !v)}
                      aria-expanded={advancedOpen}
                      className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <span>Tùy chỉnh SEO &amp; Chia sẻ mạng xã hội (tùy chọn)</span>
                      {advancedOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </button>
                    {advancedOpen && (
                      <div className="space-y-4 border-t border-slate-200 bg-white p-4">
                        <div>
                          <label className="label">Tiêu đề SEO</label>
                          <input
                            className="input"
                            maxLength={200}
                            placeholder={autoSeoTitle}
                            value={form.socialTitle}
                            onChange={(e) => onUpdateField('socialTitle', e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="label">Mô tả SEO</label>
                          <textarea
                            className="input min-h-[84px]"
                            maxLength={500}
                            placeholder={autoSeoDesc}
                            value={form.socialDescription}
                            onChange={(e) => onUpdateField('socialDescription', e.target.value)}
                          />
                        </div>
                        <ImageUploadCard
                          label="Ảnh chia sẻ mạng xã hội"
                          hint="Hiển thị khi chia sẻ liên kết website trên mạng xã hội."
                          value={form.socialImageUrl}
                          uploading={uploadingField === 'socialImageUrl'}
                          compact
                          onUpload={(file) => onUpload('socialImageUrl', file)}
                          onRemove={() => onUpdateField('socialImageUrl', '')}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="lg:col-span-7">
                <LivePreviewPanel
                  mode={mode}
                  site={site}
                  form={form}
                  previewing={previewing}
                  onOpenNewTab={onPreview}
                />
              </div>
            </div>
          )}

          {tab === 'contact' && (
            <div className="max-w-3xl space-y-5">
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                Các trường để trống sẽ tự động ẩn trên website khách hàng và không hiển thị thông tin của đơn vị khác.
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="label flex items-center gap-1.5">
                    <Phone size={15} className="text-emerald-600" />
                    Số điện thoại liên hệ
                  </label>
                  <input
                    className="input"
                    maxLength={80}
                    placeholder="Ví dụ: 010-1234-5678 (Anh A)"
                    value={form.phone}
                    onChange={(e) => onUpdateField('phone', e.target.value)}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="label flex items-center gap-1.5">
                    <MapPin size={15} className="text-rose-500" />
                    Địa chỉ văn phòng 1
                  </label>
                  <input
                    className="input"
                    maxLength={300}
                    placeholder="Nhập địa chỉ cơ sở chính"
                    value={form.address1}
                    onChange={(e) => onUpdateField('address1', e.target.value)}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="label flex items-center gap-1.5">
                    <MapPin size={15} className="text-slate-400" />
                    Địa chỉ văn phòng 2 (tùy chọn)
                  </label>
                  <input
                    className="input"
                    maxLength={300}
                    placeholder="Nhập địa chỉ cơ sở 2 nếu có"
                    value={form.address2}
                    onChange={(e) => onUpdateField('address2', e.target.value)}
                  />
                </div>
              </div>

              <div className="border-t border-slate-200 pt-5">
                <div className="mb-3 text-sm font-semibold text-slate-800">Kênh mạng xã hội &amp; Nhắn tin</div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label flex items-center gap-1.5">
                      <Facebook size={15} className="text-[#1877F2]" />
                      Facebook
                    </label>
                    <input
                      className="input"
                      placeholder="https://www.facebook.com/..."
                      value={form.facebookUrl}
                      onChange={(e) => onUpdateField('facebookUrl', e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="label flex items-center gap-1.5">
                      <MessageCircle size={15} className="text-[#0084FF]" />
                      Messenger
                    </label>
                    <input
                      className="input"
                      placeholder="https://m.me/..."
                      value={form.messengerUrl}
                      onChange={(e) => onUpdateField('messengerUrl', e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="label flex items-center gap-1.5">
                      <MessageCircle size={15} className="text-sky-600" />
                      Zalo
                    </label>
                    <input
                      className="input"
                      placeholder="https://zalo.me/..."
                      value={form.zaloUrl}
                      onChange={(e) => onUpdateField('zaloUrl', e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="label flex items-center gap-1.5">
                      <MessageSquare size={15} className="text-amber-500" />
                      KakaoTalk
                    </label>
                    <input
                      className="input"
                      placeholder="https://open.kakao.com/o/..."
                      value={form.kakaoUrl}
                      onChange={(e) => onUpdateField('kakaoUrl', e.target.value)}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="label flex items-center gap-1.5">
                      <Music2 size={15} className="text-slate-900" />
                      TikTok
                    </label>
                    <input
                      className="input"
                      placeholder="https://www.tiktok.com/@ten_kenh"
                      value={form.tiktokUrl}
                      onChange={(e) => onUpdateField('tiktokUrl', e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="max-w-3xl space-y-6">
              <div>
                <label className="label flex items-center gap-1.5">
                  <Globe2 size={15} className="text-brand-600" />
                  Tên miền website (tùy chọn)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    className="input flex-1"
                    placeholder="Ví dụ: https://t-auto.kr (có thể để trống khi đang tạo bản nháp)"
                    value={form.domainInput}
                    onChange={(e) => {
                      setDomainCheckResult(null)
                      onUpdateField('domainInput', e.target.value)
                    }}
                  />
                  {mode === 'admin' && site?.id && form.domainInput.trim() && (
                    <button
                      type="button"
                      disabled={domainChecking}
                      onClick={async () => {
                        setDomainCheckResult(null)
                        let originToCheck: string | null = null
                        try {
                          originToCheck = normalizeDomainToOrigin(form.domainInput)
                        } catch {
                          setDomainCheckResult({ ok: false, text: 'Tên miền không đúng định dạng (ví dụ: https://tauto.fun).' })
                          return
                        }
                        if (!originToCheck) return
                        setDomainChecking(true)
                        try {
                          const res = await apiPost<{ reachable: boolean; statusCode: number | null; finalUrl: string }>(
                            `/api/branding/sites/${encodeURIComponent(String(site.id))}/verify-domain`,
                            { origin: originToCheck },
                          )
                          setDomainCheckResult(
                            res.reachable
                              ? { ok: true, text: `Tên miền hoạt động (${res.statusCode}) → ${res.finalUrl}` }
                              : { ok: false, text: `Chưa kết nối được tới ${originToCheck}. Vui lòng kiểm tra DNS/Vercel.` },
                          )
                        } catch (err: any) {
                          setDomainCheckResult({ ok: false, text: err?.message || 'Không thể kiểm tra tên miền.' })
                        } finally {
                          setDomainChecking(false)
                        }
                      }}
                      className="btn-secondary !min-h-[42px] shrink-0 text-xs"
                    >
                      {domainChecking ? <Loader2 size={14} className="animate-spin" /> : <Globe2 size={14} />}
                      Kiểm tra tên miền
                    </button>
                  )}
                </div>
                {domainCheckResult && (
                  <p className={`mt-1.5 text-xs font-medium ${domainCheckResult.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {domainCheckResult.text}
                  </p>
                )}
                <p className="mt-1.5 text-xs text-slate-500">
                  {mode === 'admin'
                    ? 'Không cần tên miền để lưu hoặc xem trước website đối tác. Chỉ gắn tên miền sau khi đã mua và trỏ DNS thành công.'
                    : 'Nhập tên miền website của bạn (ví dụ: https://ten-mien.com). Việc xác minh tên miền và kích hoạt công khai do Admin chính thực hiện.'}
                </p>
              </div>

              {mode === 'admin' && (
                <div>
                  <label className="label">Trạng thái website</label>
                <div className="grid gap-3 sm:grid-cols-3">
                  {(
                    [
                      {
                        value: 'draft',
                        title: 'Bản nháp',
                        desc: 'Chỉnh sửa và xem trước nội bộ',
                        disabled: false,
                      },
                      {
                        value: 'disabled',
                        title: 'Đã tắt',
                        desc: 'Ngừng hiển thị công khai',
                        disabled: false,
                      },
                      {
                        value: 'active',
                        title: 'Hoạt động công khai',
                        desc: form.domainInput.trim()
                          ? 'Hiển thị công khai trên tên miền đã cấu hình'
                          : 'Cần nhập tên miền trước khi kích hoạt',
                        disabled: !form.domainInput.trim(),
                      },
                    ] as const
                  ).map((opt) => {
                    const active = form.status === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={opt.disabled}
                        onClick={() => onUpdateField('status', opt.value)}
                        className={`rounded-xl border p-3.5 text-left transition ${
                          active
                            ? 'border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/20'
                            : opt.disabled
                              ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-60'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="text-sm font-semibold text-slate-900">{opt.title}</div>
                        <div className="mt-0.5 text-xs text-slate-500">{opt.desc}</div>
                      </button>
                    )
                  })}
                </div>
                {!form.domainInput.trim() && (
                  <p className="mt-2 text-xs text-amber-700">
                    Vui lòng nhập tên miền website hợp lệ trước khi chuyển sang trạng thái Hoạt động công khai.
                  </p>
                )}
              </div>
              )}

              {site && onSiteUpdated ? (
                <SiteTelegramSettingsSection mode={mode} site={site} onSiteUpdated={onSiteUpdated} />
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                  Lưu website trước để cấu hình thông báo Telegram riêng cho website này.
                </div>
              )}

              {mode === 'admin' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/50">
                <button
                  type="button"
                  onClick={() => setAdvancedOpen((v) => !v)}
                  aria-expanded={advancedOpen}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <span>Cài đặt nâng cao</span>
                  {advancedOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </button>

                {advancedOpen && (
                  <div className="space-y-4 border-t border-slate-200 bg-white p-4">
                    <div>
                      <label className="label">Tiêu đề SEO (tùy chọn)</label>
                      <input
                        className="input"
                        maxLength={200}
                        placeholder={autoSeoTitle}
                        value={form.socialTitle}
                        onChange={(e) => onUpdateField('socialTitle', e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="label">Mô tả SEO (tùy chọn)</label>
                      <textarea
                        className="input min-h-[84px]"
                        maxLength={500}
                        placeholder={autoSeoDesc}
                        value={form.socialDescription}
                        onChange={(e) => onUpdateField('socialDescription', e.target.value)}
                      />
                    </div>

                    <ImageUploadCard
                      label="Favicon tùy chỉnh (tùy chọn)"
                      hint="Mặc định tự động lấy theo logo thương hiệu. Chỉ tải lên nếu muốn dùng biểu tượng riêng."
                      value={form.faviconUrl}
                      uploading={uploadingField === 'faviconUrl'}
                      compact
                      onUpload={(file) => onUpload('faviconUrl', file)}
                      onRemove={() => onUpdateField('faviconUrl', '')}
                    />

                    <ImageUploadCard
                      label="Ảnh chia sẻ mạng xã hội (tùy chọn)"
                      hint="Hiển thị khi chia sẻ liên kết website trên mạng xã hội."
                      value={form.socialImageUrl}
                      uploading={uploadingField === 'socialImageUrl'}
                      compact
                      onUpload={(file) => onUpload('socialImageUrl', file)}
                      onRemove={() => onUpdateField('socialImageUrl', '')}
                    />

                    {form.brandKey && (
                      <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                        <span>Mã định danh nội bộ</span>
                        <code className="font-mono text-slate-700">{form.brandKey}</code>
                      </div>
                    )}
                  </div>
                )}
              </div>
              )}
            </div>
          )}
        </div>
      </section>

      <div className="sticky bottom-3 z-20 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur sm:px-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {feedback ? (
              <>
                <span
                  role="status"
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    feedback.kind === 'error' ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  {feedback.kind === 'error' ? <AlertCircle size={16} /> : <Check size={16} />}
                  {feedback.text}
                </span>
                {feedback.kind === 'error' && feedback.onRetry && (
                  <button
                    type="button"
                    onClick={feedback.onRetry}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <RefreshCw size={12} />
                    Thử lại
                  </button>
                )}
              </>
            ) : isDirty ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-700">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Có thay đổi chưa lưu
              </span>
            ) : (
              <span className="text-slate-500">Đã đồng bộ với bản lưu gần nhất</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={onSave}
              className="btn-primary !min-h-[42px] !px-4 !py-2"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
            <button
              type="button"
              disabled={previewing || saving}
              onClick={onPreview}
              className="btn-secondary !min-h-[42px] !px-4 !py-2"
            >
              {previewing ? <Loader2 size={16} className="animate-spin" /> : <Eye size={16} />}
              {previewing ? 'Đang mở...' : 'Xem trước website'}
              <ExternalLink size={14} className="text-slate-400" />
            </button>
          </div>
        </div>
      </div>
    </>
  )
}

export function WebsiteManagersSection({ siteId }: { siteId: string }) {
  const [inviteEmail, setInviteEmail] = useState('')
  const [latestInviteLink, setLatestInviteLink] = useState('')
  const [latestInvitePin, setLatestInvitePin] = useState('')
  const [inviteNotice, setInviteNotice] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [copiedPin, setCopiedPin] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [invitations, setInvitations] = useState<InvitationRow[]>([])
  const [members, setMembers] = useState<MemberRow[]>([])
  const [activityLogs, setActivityLogs] = useState<ActivityRow[]>([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const [confirmAction, setConfirmAction] = useState<{
    title: string
    description: string
    confirmLabel: string
    tone: 'danger' | 'primary'
    run: () => Promise<void>
  } | null>(null)

  const loadManagers = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiGet<{
        invitations: InvitationRow[]
        members: MemberRow[]
        activityLogs: ActivityRow[]
      }>(`/api/branding/sites/${encodeURIComponent(siteId)}/managers`)
      setInvitations(data.invitations || [])
      setMembers(data.members || [])
      setActivityLogs(data.activityLogs || [])
    } catch (err) {
      setError(formatManagerApiError(err, 'Không thể tải danh sách người quản lý website.'))
    } finally {
      setLoading(false)
    }
  }, [siteId])

  useEffect(() => {
    setLatestInviteLink('')
    setLatestInvitePin('')
    setInviteNotice(null)
    setConfirmAction(null)
    setInvitations([])
    setMembers([])
    setActivityLogs([])
    void loadManagers()
  }, [loadManagers])

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault()
    const email = inviteEmail.trim()
    if (!email) return
    setBusy(true)
    setError(null)
    setInviteNotice(null)
    try {
      const res = await apiPost<{ otp?: string; invitePin?: string; purpose?: 'activation' | 'password_reset'; expiresAt?: string }>(
        `/api/branding/sites/${encodeURIComponent(siteId)}/invitations`,
        { email, purpose: 'activation' },
      )
      const otpCode = res.otp || res.invitePin || ''
      setInviteEmail('')
      setLatestInviteLink('')
      setLatestInvitePin(otpCode)
      setInviteNotice(`Đã cấp quyền email ${email} và tạo OTP kích hoạt (hiệu lực 24 giờ). Mã OTP chỉ hiển thị một lần, vui lòng sao chép gửi cho đối tác.`)
      await loadManagers()
    } catch (err) {
      setError(formatManagerApiError(err, 'Không thể cấp quyền và tạo OTP.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleCreateResetOtp(email: string) {
    setBusy(true)
    setError(null)
    setInviteNotice(null)
    try {
      const res = await apiPost<{ otp?: string; invitePin?: string }>(
        `/api/branding/sites/${encodeURIComponent(siteId)}/invitations`,
        { email, purpose: 'password_reset' },
      )
      const otpCode = res.otp || res.invitePin || ''
      setLatestInviteLink('')
      setLatestInvitePin(otpCode)
      setInviteNotice(`Đã tạo OTP đặt lại mật khẩu cho ${email} (hiệu lực 15 phút). Mã OTP chỉ hiển thị một lần.`)
      await loadManagers()
    } catch (err) {
      setError(formatManagerApiError(err, 'Không thể tạo OTP đặt lại mật khẩu.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleResendInvitation(invitationId: string, email: string) {
    setBusy(true)
    setError(null)
    setInviteNotice(null)
    try {
      const res = await apiPost<{ otp?: string; invitePin?: string; purpose?: 'activation' | 'password_reset' }>(
        `/api/branding/sites/${encodeURIComponent(siteId)}/invitations/${encodeURIComponent(invitationId)}/resend`,
      )
      const otpCode = res.otp || res.invitePin || ''
      setLatestInviteLink('')
      setLatestInvitePin(otpCode)
      setInviteNotice(
        res.purpose === 'password_reset'
          ? `Đã tạo lại OTP đặt lại mật khẩu mới (hiệu lực 15 phút) cho ${email}. OTP cũ đã bị vô hiệu hóa.`
          : `Đã tạo lại OTP kích hoạt mới (hiệu lực 24 giờ) cho ${email}. OTP cũ đã bị vô hiệu hóa.`,
      )
      await loadManagers()
    } catch (err) {
      setError(formatManagerApiError(err, 'Không thể tạo lại OTP.'))
      await loadManagers()
    } finally {
      setBusy(false)
    }
  }

  async function handleCopyLink() {
    if (!latestInviteLink) return
    try {
      await navigator.clipboard.writeText(latestInviteLink)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Không thể tự động sao chép. Vui lòng chọn và sao chép liên kết thủ công.')
    }
  }

  async function handleCopyPin() {
    if (!latestInvitePin) return
    try {
      await navigator.clipboard.writeText(latestInvitePin)
      setCopiedPin(true)
      setTimeout(() => setCopiedPin(false), 2000)
    } catch {
      setError('Không thể tự động sao chép mã PIN. Vui lòng sao chép thủ công.')
    }
  }

  async function runRevokeInvitation(invitationId: string) {
    setBusy(true)
    setError(null)
    try {
      await apiPost(
        `/api/branding/sites/${encodeURIComponent(siteId)}/invitations/${encodeURIComponent(invitationId)}/revoke`,
      )
      await loadManagers()
    } catch (err) {
      setError(formatManagerApiError(err, 'Không thể thu hồi lời mời.'))
      await loadManagers()
    } finally {
      setBusy(false)
    }
  }

  async function handleArchiveInvitation(invitationId: string) {
    setBusy(true)
    setError(null)
    try {
      await apiPost(
        `/api/branding/sites/${encodeURIComponent(siteId)}/invitations/${encodeURIComponent(invitationId)}/archive`,
      )
      await loadManagers()
    } catch (err) {
      setError(formatManagerApiError(err, 'Không thể lưu trữ lời mời.'))
      await loadManagers()
    } finally {
      setBusy(false)
    }
  }

  async function runRevokeMember(memberId: string) {
    setBusy(true)
    setError(null)
    try {
      await apiPost(
        `/api/branding/sites/${encodeURIComponent(siteId)}/members/${encodeURIComponent(memberId)}/revoke`,
      )
      await loadManagers()
    } catch (err) {
      setError(formatManagerApiError(err, 'Không thể thu hồi quyền truy cập.'))
      await loadManagers()
    } finally {
      setBusy(false)
    }
  }

  async function runRestoreMember(memberId: string) {
    setBusy(true)
    setError(null)
    try {
      await apiPost(
        `/api/branding/sites/${encodeURIComponent(siteId)}/members/${encodeURIComponent(memberId)}/restore`,
      )
      await loadManagers()
    } catch (err) {
      setError(formatManagerApiError(err, 'Không thể khôi phục quyền truy cập.'))
      await loadManagers()
    } finally {
      setBusy(false)
    }
  }

  async function runDeleteMember(memberId: string) {
    setBusy(true)
    setError(null)
    try {
      await apiDelete(
        `/api/branding/sites/${encodeURIComponent(siteId)}/members/${encodeURIComponent(memberId)}`,
      )
      await loadManagers()
    } catch (err) {
      setError(formatManagerApiError(err, 'Không thể xóa đối tác.'))
      await loadManagers()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card space-y-5 p-4 sm:p-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Users size={18} className="text-brand-600" />
            Người quản lý website
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Mời đối tác tự quản lý thương hiệu và thông tin liên hệ cho website này. Đối tác không thể xem kho xe, giá nhập hay dữ liệu khách hàng VT AUTO.
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          <AlertCircle size={15} className="shrink-0" />
          {error}
        </div>
      )}

      {inviteNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          <Check size={15} className="shrink-0" />
          {inviteNotice}
        </div>
      )}

      <form onSubmit={handleInvite} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
        <div className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
          <MailPlus size={16} className="text-brand-600" />
          Mời đối tác
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="email"
            required
            className="input flex-1"
            placeholder="partner@example.com"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            disabled={busy}
          />
          <button type="submit" disabled={busy} className="btn-primary !min-h-[42px] shrink-0">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <MailPlus size={15} />}
            Cấp quyền & Tạo OTP
          </button>
        </div>
        <p className="text-[11px] text-slate-500">
          Cấp phép email đăng ký tài khoản Partner bằng mã OTP 6 chữ số (hiệu lực 24 giờ, chỉ dùng một lần). Đối tác tự đăng ký tại trang /admin của website đối tác.
        </p>

        {latestInvitePin && (
          <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-xs text-emerald-900">
                <span className="font-semibold">Mã OTP 6 chữ số (hiển thị 1 lần):</span>
                <code className="rounded border border-emerald-300 bg-white px-2.5 py-1 font-mono text-sm font-bold tracking-widest text-emerald-800">
                  {latestInvitePin}
                </code>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyPin()}
                className="btn-secondary !min-h-[34px] shrink-0 text-xs"
              >
                {copiedPin ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                {copiedPin ? 'Đã sao chép OTP' : 'Sao chép OTP'}
              </button>
            </div>
          </div>
        )}
      </form>

      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          className="rounded-xl border border-amber-200 bg-amber-50/90 p-4 shadow-sm"
        >
          <div className="text-sm font-bold text-slate-900">{confirmAction.title}</div>
          <p className="mt-1 text-xs text-slate-600">{confirmAction.description}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const fn = confirmAction.run
                setConfirmAction(null)
                void fn()
              }}
              className={confirmAction.tone === 'danger' ? 'btn-danger !min-h-[34px] !px-3 !py-1.5 text-xs' : 'btn-primary !min-h-[34px] !px-3 !py-1.5 text-xs'}
            >
              {confirmAction.confirmLabel}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmAction(null)}
              className="btn-secondary !min-h-[34px] !px-3 !py-1.5 text-xs"
            >
              Hủy
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-3 text-xs text-slate-500">
          <Loader2 size={14} className="animate-spin" />
          Đang tải danh sách quản lý...
        </div>
      ) : (
        (() => {
          const pendingInvitations = invitations.filter((inv) => inv.status === 'pending')
          const historyInvitations = invitations.filter((inv) => inv.status !== 'pending')
          return (
            <div className="space-y-5">
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="space-y-2.5">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    <Clock size={14} />
                    Email chờ kích hoạt / OTP đang hiệu lực ({pendingInvitations.length})
                  </h3>
                  {pendingInvitations.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-400">
                      Không có mã OTP nào đang chờ sử dụng.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {pendingInvitations.map((inv: any) => (
                        <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-slate-800">{inv.email}</div>
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              {inv.purpose === 'password_reset' ? 'OTP Đặt lại MK (15p)' : 'OTP Kích hoạt (24h)'} · Hết hạn: {new Date(inv.expires_at).toLocaleString('vi-VN')}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${INVITE_STATUS_META.pending.badge}`}>
                              Chưa kích hoạt
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleResendInvitation(inv.id, inv.email)}
                              className="btn-secondary !min-h-[30px] !px-2 !py-1 text-[11px]"
                              title="Tạo OTP mới và vô hiệu hóa OTP cũ"
                            >
                              <RotateCw size={11} />
                              Tạo lại OTP
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                setConfirmAction({
                                  title: 'Vô hiệu hóa mã OTP?',
                                  description: `Mã OTP cho ${inv.email} sẽ bị vô hiệu hóa ngay lập tức.`,
                                  confirmLabel: 'Xác nhận vô hiệu hóa',
                                  tone: 'danger',
                                  run: () => runRevokeInvitation(inv.id),
                                })
                              }
                              className="btn-danger !min-h-[30px] !px-2.5 !py-1 text-[11px]"
                            >
                              Vô hiệu hóa OTP
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2.5">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    <UserCheck size={14} />
                    Tài khoản đối tác ({members.length})
                  </h3>
                  {members.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-400">
                      Chưa có đối tác nào nhận quyền quản lý.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {members.map((m) => (
                        <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                          <div className="min-w-0 flex items-center gap-2">
                            <div className="truncate text-sm font-medium text-slate-800">{m.user_email}</div>
                            {m.user_role && m.user_role !== 'partner' && (
                              <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                                {m.user_role === 'admin' ? 'Admin' : 'Nhân viên'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                                m.status === 'active'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-rose-200 bg-rose-50 text-rose-700'
                              }`}
                            >
                              {m.status === 'active' ? 'Đang hoạt động' : 'Đã thu hồi'}
                            </span>
                            {m.status === 'active' ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleCreateResetOtp(m.user_email)}
                                  className="btn-secondary !min-h-[30px] !px-2.5 !py-1 text-[11px]"
                                >
                                  <RotateCw size={12} />
                                  Tạo OTP đặt lại MK
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    setConfirmAction({
                                      title: 'Thu hồi quyền truy cập website?',
                                      description: `Đối tác ${m.user_email} sẽ mất quyền chỉnh sửa và xem trước website này ngay lập tức. Dữ liệu website và hình ảnh vẫn được giữ nguyên.`,
                                      confirmLabel: 'Xác nhận thu hồi quyền',
                                      tone: 'danger',
                                      run: () => runRevokeMember(m.id),
                                    })
                                  }
                                  className="btn-danger !min-h-[30px] !px-2.5 !py-1 text-[11px]"
                                >
                                  <ShieldBan size={12} />
                                  Thu hồi quyền
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    setConfirmAction({
                                      title: 'Cấp lại quyền truy cập website?',
                                      description: `Cấp lại quyền quản lý website này cho đối tác ${m.user_email}.`,
                                      confirmLabel: 'Xác nhận cấp lại quyền',
                                      tone: 'primary',
                                      run: () => runRestoreMember(m.id),
                                    })
                                  }
                                  className="btn-secondary !min-h-[30px] !px-2.5 !py-1 text-[11px]"
                                >
                                  <RotateCw size={12} />
                                  Cấp lại quyền
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    setConfirmAction({
                                      title: 'Xóa đối tác khỏi website?',
                                      description: `Xóa quyền thành viên của ${m.user_email} khỏi website này và vô hiệu hóa mọi quyền truy cập liên quan. Dữ liệu website, nhật ký hoạt động và quyền truy cập các website khác (nếu có) vẫn được giữ nguyên. Nếu cần cấp quyền lại sau này, bạn sẽ phải gửi lời mời mới.`,
                                      confirmLabel: 'Xác nhận xóa đối tác',
                                      tone: 'danger',
                                      run: () => runDeleteMember(m.id),
                                    })
                                  }
                                  className="btn-danger !min-h-[30px] !px-2.5 !py-1 text-[11px]"
                                >
                                  <Trash2 size={12} />
                                  Xóa đối tác
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {historyInvitations.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/50">
                  <button
                    type="button"
                    onClick={() => setHistoryOpen((v) => !v)}
                    aria-expanded={historyOpen}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    <span>Lịch sử lời mời ({historyInvitations.length})</span>
                    {historyOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  </button>
                  {historyOpen && (
                    <div className="divide-y divide-slate-100 border-t border-slate-200 bg-white">
                      {historyInvitations.map((inv) => {
                        const meta = INVITE_STATUS_META[inv.status]
                        return (
                          <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium text-slate-800">{inv.email}</div>
                              {inv.status === 'accepted' && inv.accepted_at && (
                                <div className="mt-0.5 text-[11px] text-slate-400">
                                  Đã chấp nhận: {new Date(inv.accepted_at).toLocaleString('vi-VN')}
                                </div>
                              )}
                              {inv.status === 'revoked' && inv.revoked_at && (
                                <div className="mt-0.5 text-[11px] text-slate-400">
                                  Đã thu hồi: {new Date(inv.revoked_at).toLocaleString('vi-VN')}
                                </div>
                              )}
                              {inv.status === 'expired' && (
                                <div className="mt-0.5 text-[11px] text-slate-400">
                                  Hết hạn: {new Date(inv.expires_at).toLocaleString('vi-VN')}
                                </div>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.badge}`}>
                                {meta.label}
                              </span>
                              {(inv.status === 'expired' || inv.status === 'revoked') && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleResendInvitation(inv.id, inv.email)}
                                    className="btn-secondary !min-h-[30px] !px-2 !py-1 text-[11px]"
                                  >
                                    <RotateCw size={11} />
                                    Tạo lại liên kết
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleArchiveInvitation(inv.id)}
                                    className="btn-secondary !min-h-[30px] !px-2 !py-1 text-[11px]"
                                  >
                                    Lưu trữ
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })()
      )}

      {!loading && (
        <div className="space-y-2.5 border-t border-slate-200 pt-4">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
            <History size={14} />
            Lịch sử hoạt động gần đây
          </h3>
          {activityLogs.length === 0 ? (
            <div className="text-xs text-slate-400">Chưa ghi nhận hoạt động nào.</div>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50 p-3">
              {activityLogs.map((log) => {
                const changes = Array.isArray((log.details as Record<string, unknown>)?.changes)
                  ? ((log.details as Record<string, unknown>).changes as Array<{
                      field?: string
                      label?: string
                      kind?: 'added' | 'removed' | 'changed'
                      previous?: unknown
                      next?: unknown
                    }>)
                  : []
                return (
                  <div key={log.id} className="space-y-1 border-b border-slate-200/60 pb-2 last:border-b-0 last:pb-0 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 truncate text-slate-700">
                        <span className="font-semibold">{ACTION_LABELS[log.action] || log.action}</span>
                        {log.actor_email && <span className="text-slate-500"> · {log.actor_email}</span>}
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {new Date(log.created_at).toLocaleString('vi-VN')}
                      </span>
                    </div>
                    {changes.length > 0 && (
                      <ul className="space-y-0.5 pl-2 text-[11px] text-slate-600">
                        {changes.map((c, idx) => {
                          const prevStr = c.previous === true ? 'Bật' : c.previous === false ? 'Tắt' : String(c.previous ?? '')
                          const nextStr = c.next === true ? 'Bật' : c.next === false ? 'Tắt' : String(c.next ?? '')
                          return (
                            <li key={`${c.field || idx}-${idx}`} className="break-all">
                              <span className="font-medium text-slate-700">{c.label || c.field}:</span>{' '}
                              {c.kind === 'added' ? (
                                <span className="text-emerald-700">+ {nextStr}</span>
                              ) : c.kind === 'removed' ? (
                                <span className="text-rose-700">- {prevStr}</span>
                              ) : (
                                <span>
                                  <span className="text-slate-400 line-through">{prevStr}</span> →{' '}
                                  <span className="text-slate-800">{nextStr}</span>
                                </span>
                              )}
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export interface WhiteLabelSitesEditorProps {
  embedded?: boolean
  forcedSiteId?: string | 'new'
  hideSiteList?: boolean
  initialTab?: TabKey
  onSiteCreated?: (site: WhiteLabelSite) => void
  onSiteUpdated?: (site: WhiteLabelSite) => void
}

function Editor({
  embedded = false,
  forcedSiteId,
  hideSiteList = false,
  initialTab = 'branding',
  onSiteCreated,
  onSiteUpdated,
}: WhiteLabelSitesEditorProps) {
  const [sites, setSites] = useState<WhiteLabelSite[]>([])
  const [selected, setSelected] = useState<string>(forcedSiteId || 'new')
  const [form, setForm] = useState<EditorForm>(blankForm)
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => serializeForm(blankForm()))
  const [tab, setTab] = useState<TabKey>(initialTab)
  const [loading, setLoading] = useState(true)
  const [uploadingField, setUploadingField] = useState<UploadField | null>(null)
  const [saving, setSaving] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string; onRetry?: () => void } | null>(null)

  const savingRef = useRef(false)
  const uploadingRef = useRef(false)
  const previewingRef = useRef(false)
  const uploadAbortRef = useRef<AbortController | null>(null)
  const saveAbortRef = useRef<AbortController | null>(null)
  const previewAbortRef = useRef<AbortController | null>(null)

  const abortInFlight = () => {
    uploadAbortRef.current?.abort()
    saveAbortRef.current?.abort()
    previewAbortRef.current?.abort()
  }

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    apiGet<WhiteLabelSite[]>('/api/branding/sites', { signal: controller.signal, timeoutMs: 15000 })
      .then((rows) => {
        if (!active) return
        setSites(rows)
        if (forcedSiteId === 'new') {
          const nextForm = blankForm()
          setSelected('new')
          setForm(nextForm)
          setSavedSnapshot(serializeForm(nextForm))
        } else if (forcedSiteId) {
          const matched = rows.find((s) => String(s.id) === String(forcedSiteId))
          if (matched) {
            const nextForm = fromSite(matched)
            setSelected(String(matched.id))
            setForm(nextForm)
            setSavedSnapshot(serializeForm(nextForm))
          }
        } else if (rows.length > 0) {
          const first = rows.find((s) => s.brand_key === 't_auto') || rows[0]
          const nextForm = fromSite(first)
          setSelected(String(first.id))
          setForm(nextForm)
          setSavedSnapshot(serializeForm(nextForm))
        }
      })
      .catch(() => {
        if (active) {
          setFeedback({
            kind: 'error',
            text: 'Không thể tải danh sách website đối tác. Vui lòng kiểm tra kết nối.',
          })
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      controller.abort()
      abortInFlight()
    }
  }, [])

  useEffect(() => {
    if (!forcedSiteId || loading) return
    if (forcedSiteId === 'new') {
      selectSite('new')
      return
    }
    const matched = sites.find((s) => String(s.id) === String(forcedSiteId))
    if (matched && String(selected) !== String(matched.id)) {
      selectSite(String(matched.id))
    }
  }, [forcedSiteId, loading])

  const isDirty = useMemo(() => serializeForm(form) !== savedSnapshot, [form, savedSnapshot])

  function selectSite(id: string) {
    abortInFlight()
    setUploadingField(null)
    setSaving(false)
    setPreviewing(false)
    uploadingRef.current = false
    savingRef.current = false
    previewingRef.current = false
    setSelected(id)
    const site = sites.find((s) => String(s.id) === id)
    const nextForm = site ? fromSite(site) : blankForm()
    setForm(nextForm)
    setSavedSnapshot(serializeForm(nextForm))
    setFeedback(null)
  }

  function updateField<K extends keyof EditorForm>(key: K, value: EditorForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
    setFeedback(null)
  }

  function buildPayload(): { ok: true; payload: Record<string, unknown> } | { ok: false; error: string } {
    const siteName = form.siteName.trim()
    if (!siteName) {
      return { ok: false, error: 'Vui lòng nhập Tên thương hiệu trước khi lưu.' }
    }

    let origin: string | null = null
    if (form.domainInput.trim()) {
      try {
        origin = normalizeDomainToOrigin(form.domainInput)
      } catch {
        return {
          ok: false,
          error: 'Tên miền website chưa đúng định dạng (ví dụ: https://t-auto.kr).',
        }
      }
    }

    const socialChecks: Array<[string, string]> = [
      ['Facebook', form.facebookUrl],
      ['Messenger', form.messengerUrl],
      ['Zalo', form.zaloUrl],
      ['KakaoTalk', form.kakaoUrl],
      ['TikTok', form.tiktokUrl],
    ]
    for (const [label, url] of socialChecks) {
      if (!isValidWebUrl(url)) {
        return { ok: false, error: `Đường dẫn ${label} phải bắt đầu bằng https:// hoặc http://.` }
      }
    }

    const brandKey = selected === 'new' ? generateBrandKey(siteName) : form.brandKey
    const phoneDisplay = form.phone.trim()
    const phoneRaw = normalizePhoneRaw(phoneDisplay)
    const tiktokUrl = form.tiktokUrl.trim()
    const tiktokDisplay = deriveTiktokDisplay(tiktokUrl)
    const status: SiteStatus = form.status === 'active' && !origin ? 'draft' : form.status

    return {
      ok: true,
      payload: {
        brand_key: brandKey,
        origin,
        name: siteName,
        status,
        branding: buildBrandingPayload(form),
      },
    }
  }

  async function saveChanges(): Promise<WhiteLabelSite | null> {
    if (savingRef.current) return null
    const built = buildPayload()
    if (!built.ok) {
      setFeedback({ kind: 'error', text: built.error })
      return null
    }
    const controller = new AbortController()
    saveAbortRef.current = controller
    savingRef.current = true
    setSaving(true)
    setFeedback(null)
    try {
      const wasNew = selected === 'new'
      const saved =
        wasNew
          ? await apiPost<WhiteLabelSite>('/api/branding/sites', built.payload, { signal: controller.signal, timeoutMs: 20000 })
          : await apiPut<WhiteLabelSite>(`/api/branding/sites/${encodeURIComponent(selected)}`, built.payload, { signal: controller.signal, timeoutMs: 20000 })
      setSites((current) =>
        [...current.filter((s) => String(s.id) !== String(saved.id)), saved].sort(
          (a, b) => Number(a.id) - Number(b.id),
        ),
      )
      const nextForm = fromSite(saved)
      setSelected(String(saved.id))
      setForm(nextForm)
      setSavedSnapshot(serializeForm(nextForm))
      setFeedback({ kind: 'success', text: 'Đã lưu thay đổi thương hiệu.' })
      if (wasNew) onSiteCreated?.(saved)
      else onSiteUpdated?.(saved)
      return saved
    } catch (err) {
      if ((err as { errorCode?: string })?.errorCode !== 'aborted') {
        setFeedback({
          kind: 'error',
          text: `Không thể lưu thay đổi: ${err instanceof Error ? err.message : 'lỗi không xác định'}`,
          onRetry: () => void saveChanges(),
        })
      }
      return null
    } finally {
      savingRef.current = false
      setSaving(false)
      if (saveAbortRef.current === controller) saveAbortRef.current = null
    }
  }

  async function handleUpload(field: UploadField, file: File) {
    if (uploadingRef.current) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || !file.size || file.size > 2 * 1024 * 1024) {
      setFeedback({ kind: 'error', text: 'Vui lòng chọn ảnh PNG, JPEG hoặc WebP dung lượng tối đa 2 MB.' })
      return
    }
    const controller = new AbortController()
    uploadAbortRef.current = controller
    uploadingRef.current = true
    setUploadingField(field)
    setFeedback(null)
    try {
      const presigned = await apiPost<{ uploadUrl: string; key: string; path: string }>(
        '/api/branding-assets/presigned-upload',
        {
          siteId: selected !== 'new' && /^[1-9]\d{0,17}$/.test(selected) ? selected : null,
          fileName: file.name || `${field}.png`,
          fileSize: file.size,
          mimeType: file.type,
        },
        { signal: controller.signal, timeoutMs: 15000 },
      )
      await directPutToPresignedR2(presigned.uploadUrl, file, controller.signal, 25000)
      const confirmed = await apiPost<{ verified: boolean; path: string }>(
        '/api/branding-assets/confirm-upload',
        { key: presigned.key },
        { signal: controller.signal, timeoutMs: 15000 },
      )
      updateField(field, `${getApiBaseUrl()}${confirmed.path}`)
      setFeedback({ kind: 'success', text: 'Đã tải ảnh lên. Nhấn "Lưu thay đổi" để áp dụng.' })
    } catch (err) {
      if ((err as { errorCode?: string })?.errorCode !== 'aborted') {
        setFeedback({
          kind: 'error',
          text: `Không thể tải ảnh lên: ${err instanceof Error ? err.message : 'lỗi không xác định'}`,
          onRetry: () => void handleUpload(field, file),
        })
      }
    } finally {
      uploadingRef.current = false
      setUploadingField(null)
      if (uploadAbortRef.current === controller) uploadAbortRef.current = null
    }
  }

  async function openPreview() {
    if (previewingRef.current) return
    const tabWindow = window.open('', '_blank')
    if (!tabWindow) {
      setFeedback({ kind: 'error', text: 'Trình duyệt đã chặn cửa sổ xem trước. Vui lòng cho phép mở tab mới.' })
      return
    }
    tabWindow.opener = null

    let targetId = selected
    if (selected === 'new' || isDirty) {
      const saved = await saveChanges()
      if (!saved) {
        tabWindow.close()
        return
      }
      targetId = String(saved.id)
    }

    const controller = new AbortController()
    previewAbortRef.current = controller
    previewingRef.current = true
    setPreviewing(true)
    try {
      const { token } = await apiPost<{ token: string }>(
        `/api/preview/sites/${encodeURIComponent(targetId)}/token`,
        undefined,
        { signal: controller.signal, timeoutMs: 20000 },
      )
      tabWindow.location.replace(`${window.location.origin}/?mode=public#preview=${encodeURIComponent(token)}`)
    } catch (err) {
      tabWindow.close()
      if ((err as { errorCode?: string })?.errorCode !== 'aborted') {
        setFeedback({
          kind: 'error',
          text: `Không thể mở xem trước: ${err instanceof Error ? err.message : 'lỗi không xác định'}`,
          onRetry: () => void openPreview(),
        })
      }
    } finally {
      previewingRef.current = false
      setPreviewing(false)
      if (previewAbortRef.current === controller) previewAbortRef.current = null
    }
  }

  return (
    <div className={embedded ? 'space-y-5 pb-10' : 'mx-auto max-w-7xl space-y-5 pb-24'}>
      {!hideSiteList && (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Quản lý website đối tác</h1>
              <p className="mt-1 text-sm text-slate-500">
                Tùy chỉnh thương hiệu, liên hệ và cấu hình cho từng website đối tác. Kho xe và hình ảnh xe được đồng bộ tự động.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={selected && selected !== 'new' ? `/pre-web?tab=site:${selected}` : '/pre-web?tab=main'}
                className="btn-primary shrink-0 !min-h-[40px] !px-3.5 !py-2 text-sm"
              >
                <Sparkles size={16} />
                Mở Thiết kế website
              </Link>
              <button
                type="button"
                disabled={saving}
                onClick={() => selectSite('new')}
                className="btn-secondary shrink-0 !min-h-[40px] !px-3.5 !py-2 text-sm"
              >
                <Plus size={16} />
                Thêm website mới
              </button>
            </div>
          </div>

          <section className="card p-4">
        <div className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">
          Danh sách website đối tác
        </div>
        {loading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-slate-500">
            <Loader2 size={16} className="animate-spin" />
            Đang tải danh sách website...
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sites.map((site) => {
              const active = String(site.id) === selected
              const sLogo = str(site.branding?.logoUrl)
              const sName = str(site.branding?.siteName) || site.name
              const meta = STATUS_META[site.status] || STATUS_META.draft
              return (
                <button
                  key={site.id}
                  type="button"
                  disabled={saving}
                  onClick={() => selectSite(String(site.id))}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-brand-500 bg-brand-50/50 ring-2 ring-brand-500/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                    {sLogo ? (
                      <img src={sLogo} alt={sName} className="max-h-full max-w-full object-contain p-1" />
                    ) : (
                      <span className="text-sm font-bold text-slate-700">{sName.slice(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-slate-900">{sName}</span>
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.badge}`}>
                        {meta.label}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                      <Globe2 size={12} className="shrink-0" />
                      <span className="truncate">{site.origin || 'Chưa gắn tên miền'}</span>
                    </div>
                  </div>
                </button>
              )
            })}
            {selected === 'new' && (
              <div className="flex items-center gap-3 rounded-xl border border-brand-500 bg-brand-50/50 p-3 ring-2 ring-brand-500/20">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-dashed border-brand-300 bg-white text-brand-600">
                  <Plus size={18} />
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {form.siteName.trim() || 'Website đối tác mới'}
                  </div>
                  <div className="text-xs text-slate-500">Đang tạo bản nháp mới</div>
                </div>
              </div>
            )}
          </div>
        )}
          </section>
        </>
      )}

      {!loading && (
        <BrandingCmsEditor
          mode="admin"
          form={form}
          tab={tab}
          uploadingField={uploadingField}
          saving={saving}
          previewing={previewing}
          isDirty={isDirty}
          feedback={feedback}
          site={selected === 'new' ? null : sites.find((s) => String(s.id) === String(selected)) || null}
          onSiteUpdated={(updated) =>
            setSites((current) =>
              [...current.filter((s) => String(s.id) !== String(updated.id)), updated].sort(
                (a, b) => Number(a.id) - Number(b.id),
              ),
            )
          }
          onTabChange={setTab}
          onUpdateField={updateField}
          onReplaceForm={(next) => {
            setForm(next)
            setFeedback(null)
          }}
          onDiscard={() => {
            const site = sites.find((s) => String(s.id) === String(selected))
            const reset = site ? fromSite(site) : blankForm()
            setForm(reset)
            setFeedback(null)
          }}
          onUpload={(field, file) => void handleUpload(field, file)}
          onSave={() => void saveChanges()}
          onPreview={() => void openPreview()}
        />
      )}

      {!loading && selected !== 'new' && <WebsiteManagersSection siteId={selected} />}
    </div>
  )
}

export default function WhiteLabelSitesEditor(props: WhiteLabelSitesEditorProps = {}) {
  const isAdmin = useIsAdminMode()
  return isAdmin ? <Editor {...props} /> : null
}
