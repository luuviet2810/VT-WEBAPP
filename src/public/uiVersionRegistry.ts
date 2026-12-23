export type UiFamily = 'v1' | 'v2'
export type UiLayoutPreset = 'vtauto-v2' | 'vtauto-v1' | 'tauto-v1' | 'v1' | 'v2'

export interface UiVersionDefinition {
  id: string
  family: UiFamily
  layoutPreset?: UiLayoutPreset
  scope: 'shared' | string
  name: string
  description: string
  released: boolean
  isCustom: boolean
  immutable?: boolean
  revision?: string
  sourceVersionId?: string
  cloneTargetId?: string
}

export const SAFE_UI_VERSION_RE = /^[a-z0-9][a-z0-9-]{1,48}$/
export const SAFE_UI_SHARE_CODE_RE = /^[a-z0-9][a-z0-9_:-]{1,79}$/

export const UI_VERSION_REGISTRY: readonly UiVersionDefinition[] = [
  {
    id: 'vtauto-v2',
    family: 'v2',
    layoutPreset: 'vtauto-v2',
    scope: 'vtauto',
    name: 'VT AUTO V2 (Mobile-first)',
    description: 'Header trắng gọn, tìm kiếm + icon lọc, sắp xếp giá, lọc nhiên liệu 1 hàng, thẻ 3 cột đáy đồng đều.',
    released: true,
    isCustom: false,
    cloneTargetId: 'vtauto-v2-r1',
  },
  {
    id: 'vtauto-v2-r1',
    family: 'v2',
    layoutPreset: 'vtauto-v2',
    scope: 'shared',
    name: 'VT AUTO V2 (Bản sao bất biến R1)',
    description:
      'Bản sao cố định từ giao diện VT AUTO V2 (header, footer, card 3 cột, tìm kiếm/lọc, chi tiết xe, trả góp, giới thiệu). Tự động cập nhật mặc định TẮT.',
    released: true,
    isCustom: true,
    immutable: true,
    revision: 'r1',
    sourceVersionId: 'vtauto-v2',
  },
  {
    id: 'vtauto-v1',
    family: 'v1',
    layoutPreset: 'vtauto-v1',
    scope: 'vtauto',
    name: 'VT AUTO V1 (Cổ điển)',
    description: 'Giao diện VT AUTO V1 nguyên bản trước đợt nâng cấp V2.',
    released: true,
    isCustom: false,
    cloneTargetId: 'v1',
  },
  {
    id: 'tauto-v1',
    family: 'v1',
    layoutPreset: 'tauto-v1',
    scope: 't_auto',
    name: 'T-AUTO V1 (Độc lập)',
    description: 'Giao diện V1 độc lập dành riêng cho website T-AUTO, không bị ảnh hưởng khi VT AUTO nâng cấp V2.',
    released: true,
    isCustom: false,
  },
  {
    id: 'v1',
    family: 'v1',
    layoutPreset: 'v1',
    scope: 'shared',
    name: 'Giao diện V1 (Chuẩn đối tác)',
    description: 'Bố cục V1 ổn định dùng chung cho các website đối tác.',
    released: true,
    isCustom: false,
  },
  {
    id: 'v2',
    family: 'v2',
    layoutPreset: 'v2',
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

export function isVtAutoV2Template(uiVersion?: Pick<UiVersionDefinition, 'id' | 'layoutPreset'> | null): boolean {
  if (!uiVersion) return false
  return uiVersion.layoutPreset === 'vtauto-v2' || uiVersion.id === 'vtauto-v2' || uiVersion.id === 'vtauto-v2-r1'
}

export function formatUiShareCode(
  siteCode?: string | null,
  uiVersionId?: string | null,
  isPrimaryVtAuto = false,
): string {
  const code = normalizeSiteCode(siteCode, isPrimaryVtAuto)
  const resolved = resolveSiteUiVersion(uiVersionId, code, isPrimaryVtAuto, false)
  const shareVersionId = resolved.cloneTargetId || resolved.id
  return `${code}:${shareVersionId}`
}

export function parseAndResolveUiShareCode(
  rawCode: unknown,
  targetSiteCode?: string | null,
  targetIsPrimaryVtAuto = false,
):
  | {
      ok: true
      normalizedCode: string
      sourceSiteCode: string | null
      requestedVersionId: string
      targetVersion: UiVersionDefinition
    }
  | { ok: false; error: string; message: string } {
  if (typeof rawCode !== 'string') {
    return { ok: false, error: 'invalid_ui_code', message: 'Mã giao diện không hợp lệ.' }
  }
  const clean = rawCode.trim().toLowerCase()
  if (!SAFE_UI_SHARE_CODE_RE.test(clean)) {
    return {
      ok: false,
      error: 'invalid_ui_code',
      message: 'Mã giao diện chỉ được chứa chữ thường, số và ký tự "-", "_", ":".',
    }
  }

  let sourceSiteCode: string | null = null
  let versionPart = clean
  if (clean.includes(':')) {
    const parts = clean.split(':')
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return { ok: false, error: 'invalid_ui_code', message: 'Định dạng mã giao diện không hợp lệ (ví dụ: vtauto:vtauto-v2-r1).' }
    }
    sourceSiteCode = parts[0]
    versionPart = parts[1]
  }

  if (!SAFE_UI_VERSION_RE.test(versionPart)) {
    return { ok: false, error: 'invalid_ui_code', message: 'Mã phiên bản trong mã giao diện không hợp lệ.' }
  }

  const rawEntry = REGISTRY_BY_ID.get(versionPart)
  if (!rawEntry || !rawEntry.released) {
    return { ok: false, error: 'ui_code_not_found', message: 'Không tìm thấy phiên bản giao diện tương ứng với mã này.' }
  }

  const targetId = rawEntry.cloneTargetId || rawEntry.id
  const targetEntry = REGISTRY_BY_ID.get(targetId)
  if (!targetEntry || !targetEntry.released || !isVersionCompatibleWithSite(targetEntry, targetSiteCode, targetIsPrimaryVtAuto)) {
    return {
      ok: false,
      error: 'incompatible_ui_code',
      message: 'Phiên bản giao diện này không khả dụng để áp dụng cho website đích.',
    }
  }

  return {
    ok: true,
    normalizedCode: sourceSiteCode ? `${sourceSiteCode}:${targetEntry.id}` : targetEntry.id,
    sourceSiteCode,
    requestedVersionId: versionPart,
    targetVersion: targetEntry,
  }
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
