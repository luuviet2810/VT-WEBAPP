// Only send fields edited by the current primary-site panel. Explicit empty strings
// are values (clear), not missing data. A stale identity/banner save must never
// reintroduce a social link deleted by a previous contact save.
const FIELD_MAP: Record<string, string> = {
  siteName: 'site_name', slogan: 'slogan', logoUrl: 'logo_url', logoHeight: 'logo_height',
  address1: 'office_address_1', address2: 'office_address_2', phoneDisplay: 'phone_display', phoneRaw: 'phone_raw',
  kakaoUrl: 'kakao_url', zaloUrl: 'zalo_url', tiktokUrl: 'tiktok_url', tiktokDisplay: 'tiktok_display',
  facebookUrl: 'facebook_url', messengerUrl: 'messenger_url', socialTitle: 'social_title',
  socialDescription: 'social_description', socialImageUrl: 'social_image_url', faviconUrl: 'favicon_url',
  bannerEnabled: 'banner_enabled', bannerImages: 'banner_images',
}

export function buildPrimarySiteSettingsPatch(
  patch: Record<string, unknown>,
  prepared: Record<string, unknown>,
  nextSiteName?: string,
): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [key, dbKey] of Object.entries(FIELD_MAP)) {
    if (Object.prototype.hasOwnProperty.call(patch, key) && patch[key] !== undefined) {
      result[dbKey] = prepared[dbKey]
    }
  }
  if (nextSiteName !== undefined) result.site_name = prepared.site_name
  if (typeof result.tiktok_url === 'string') {
    result.tiktok_url = result.tiktok_url.trim()
    if (!result.tiktok_url) result.tiktok_display = ''
  }
  if (typeof result.tiktok_display === 'string') result.tiktok_display = result.tiktok_display.trim()
  return result
}

export function verifyPrimarySocialSave(request: Record<string, unknown>, saved: Record<string, unknown> | null | undefined): void {
  for (const field of ['kakao_url', 'zalo_url', 'tiktok_url', 'tiktok_display', 'facebook_url', 'messenger_url']) {
    if (Object.prototype.hasOwnProperty.call(request, field) && saved?.[field] !== request[field]) {
      throw new Error('Máy chủ chưa xác nhận thông tin mạng xã hội vừa lưu. Vui lòng tải lại và thử lại.')
    }
  }
}
