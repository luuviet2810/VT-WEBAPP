export type UiFamily = 'v1' | 'v2'

export interface UiVersionDefinition {
  id: string
  family: UiFamily
  scope: 'shared' | string
  name: string
  description: string
  released: boolean
  isCustom: boolean
}

export const SAFE_UI_VERSION_RE = /^[a-z0-9][a-z0-9-]{1,48}$/

export const UI_VERSION_REGISTRY: readonly UiVersionDefinition[] = [
  {
    id: 'vtauto-v2',
    family: 'v2',
    scope: 'vtauto',
    name: 'VT AUTO V2 (Mobile-first)',
    description: 'Header trắng gọn, tìm kiếm + icon lọc, sắp xếp giá, lọc nhiên liệu 1 hàng, thẻ 3 cột đáy đồng đều.',
    released: true,
    isCustom: false,
  },
  {
    id: 'vtauto-v1',
    family: 'v1',
    scope: 'vtauto',
    name: 'VT AUTO V1 (Cổ điển)',
    description: 'Giao diện VT AUTO V1 nguyên bản trước đợt nâng cấp V2.',
    released: true,
    isCustom: false,
  },
  {
    id: 'tauto-v1',
    family: 'v1',
    scope: 't_auto',
    name: 'T-AUTO V1 (Độc lập)',
    description: 'Giao diện V1 độc lập dành riêng cho website T-AUTO, không bị ảnh hưởng khi VT AUTO nâng cấp V2.',
    released: true,
    isCustom: false,
  },
  {
    id: 'v1',
    family: 'v1',
    scope: 'shared',
    name: 'Giao diện V1 (Chuẩn đối tác)',
    description: 'Bố cục V1 ổn định dùng chung cho các website đối tác.',
    released: true,
    isCustom: false,
  },
  {
    id: 'v2',
    family: 'v2',
    scope: 'shared',
    name: 'Giao diện V2 (Mobile-first chuẩn)',
    description: 'Phiên bản V2 Mobile-first có thể áp dụng thủ công hoặc đồng bộ tự động khi Admin cho phép.',
    released: true,
    isCustom: false,
  },
]

const REGISTRY_BY_ID = new Map(UI_VERSION_REGISTRY.map((entry) => [entry.id, entry]))

export function normalizeSiteCode(brandKey?: string | null, isPrimaryVtAuto = false): string {
  if (isPrimaryVtAuto) return 'vtauto'
  const cleaned = typeof brandKey === 'string' ? brandKey.trim().toLowerCase() : ''
  return cleaned || 'partner'
}

export function getDefaultUiVersionId(siteCode?: string | null, isPrimaryVtAuto = false): string {
  const code = normalizeSiteCode(siteCode, isPrimaryVtAuto)
  if (code === 'vtauto') return 'vtauto-v2'
  if (code === 't_auto') return 'tauto-v1'
  return 'v1'
}

export function isVersionCompatibleWithSite(
  entry: UiVersionDefinition,
  siteCode?: string | null,
  isPrimaryVtAuto = false,
): boolean {
  const code = normalizeSiteCode(siteCode, isPrimaryVtAuto)
  return entry.scope === 'shared' || entry.scope === code
}

export function getAvailableUiVersions(siteCode?: string | null, isPrimaryVtAuto = false): UiVersionDefinition[] {
  return UI_VERSION_REGISTRY.filter(
    (entry) => entry.released && isVersionCompatibleWithSite(entry, siteCode, isPrimaryVtAuto),
  )
}

export function resolveSiteUiVersion(
  rawVersion: unknown,
  siteCode?: string | null,
  isPrimaryVtAuto = false,
  autoUpdateUi = false,
): UiVersionDefinition {
  const candidateId = typeof rawVersion === 'string' ? rawVersion.trim().toLowerCase() : ''
  const candidate = SAFE_UI_VERSION_RE.test(candidateId) ? REGISTRY_BY_ID.get(candidateId) : undefined
  const baseEntry =
    candidate && candidate.released && isVersionCompatibleWithSite(candidate, siteCode, isPrimaryVtAuto)
      ? candidate
      : REGISTRY_BY_ID.get(getDefaultUiVersionId(siteCode, isPrimaryVtAuto))!

  if (autoUpdateUi && !baseEntry.isCustom) {
    const code = normalizeSiteCode(siteCode, isPrimaryVtAuto)
    const autoTarget = code === 'vtauto' ? REGISTRY_BY_ID.get('vtauto-v2') : REGISTRY_BY_ID.get('v2')
    if (autoTarget && autoTarget.released) return autoTarget
  }
  return baseEntry
}
