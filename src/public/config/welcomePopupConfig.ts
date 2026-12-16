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
): boolean {
  return config.enabled
}

export function markWelcomePopupDismissed(
  _config: WelcomePopupConfig = DEFAULT_WELCOME_POPUP_CONFIG,
): void {
  // Dismissal is tracked in React state/ref for the current page lifecycle only
  // so refreshing or reopening the website shows the Welcome Popup again.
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
