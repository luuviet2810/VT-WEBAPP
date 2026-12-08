import type { WelcomePopupConfig } from '../types/carRequest'

/**
 * Cấu hình Welcome Popup chuẩn bị sẵn cho Admin cấu hình bật/tắt,
 * thời gian trễ và tần suất ở Giai đoạn 2–3. Không lưu PII khách hàng.
 */
export const DEFAULT_WELCOME_POPUP_CONFIG: WelcomePopupConfig = {
  enabled: true,
  delayMs: 2000,
  cooldownHours: 24,
  storageKey: 'vtauto_welcome_popup_dismissed_at',
}

export function shouldAutoShowWelcomePopup(
  config: WelcomePopupConfig = DEFAULT_WELCOME_POPUP_CONFIG,
  nowMs: number = Date.now(),
): boolean {
  if (!config.enabled) return false
  try {
    const raw = window.localStorage.getItem(config.storageKey)
    if (!raw) return true
    const dismissedAt = Number(raw)
    if (!Number.isFinite(dismissedAt) || dismissedAt <= 0) return true
    const cooldownMs = config.cooldownHours * 60 * 60 * 1000
    return nowMs - dismissedAt >= cooldownMs
  } catch {
    return true
  }
}

export function markWelcomePopupDismissed(
  config: WelcomePopupConfig = DEFAULT_WELCOME_POPUP_CONFIG,
  nowMs: number = Date.now(),
): void {
  try {
    window.localStorage.setItem(config.storageKey, String(nowMs))
  } catch {
    // Ignore storage quota/private mode errors gracefully
  }
}

export type WelcomePopupEventName =
  | 'popup_impression'
  | 'popup_dismiss_browse'
  | 'popup_dismiss_close'
  | 'form_open'
  | 'form_step_1_complete'
  | 'form_submit_success'

/**
 * Analytics hook chuẩn bị sẵn (tuyệt đối không nhận hay ghi PII: tên, SĐT, visa, ghi chú).
 */
export function trackCarRequestFunnelEvent(_event: WelcomePopupEventName): void {
  // Placeholder for future aggregate analytics in Stage 2/3
}
