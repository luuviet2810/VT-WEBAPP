export type UiFamily = 'v1' | 'v2';
export type UiLayoutPreset = 'vtauto-v2' | 'vtauto-v1' | 'tauto-v1' | 'v1' | 'v2';

export interface UiVersionDefinition {
  id: string;
  family: UiFamily;
  layoutPreset?: UiLayoutPreset;
  /** 'shared' works on any website; otherwise locked to exact siteCode (brand_key or 'vtauto') */
  scope: 'shared' | string;
  name: string;
  description: string;
  released: boolean;
  isCustom: boolean;
  immutable?: boolean;
  revision?: string;
  sourceVersionId?: string;
  cloneTargetId?: string;
}

export const SAFE_UI_VERSION_RE = /^[a-z0-9][a-z0-9-]{1,48}$/;
export const SAFE_UI_SHARE_CODE_RE = /^[a-z0-9][a-z0-9_:-]{1,79}$/;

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
];

const REGISTRY_BY_ID = new Map(UI_VERSION_REGISTRY.map((entry) => [entry.id, entry]));

export function normalizeSiteCode(brandKey?: string | null, isPrimaryVtAuto = false): string {
  if (isPrimaryVtAuto) return 'vtauto';
  const cleaned = typeof brandKey === 'string' ? brandKey.trim().toLowerCase() : '';
  return cleaned || 'partner';
}

export function getDefaultUiVersionId(siteCode?: string | null, isPrimaryVtAuto = false): string {
  const code = normalizeSiteCode(siteCode, isPrimaryVtAuto);
  if (code === 'vtauto') return 'vtauto-v2';
  if (code === 't_auto') return 'tauto-v1';
  return 'v1';
}

export function isVersionCompatibleWithSite(
  entry: UiVersionDefinition,
  siteCode?: string | null,
  isPrimaryVtAuto = false,
): boolean {
  const code = normalizeSiteCode(siteCode, isPrimaryVtAuto);
  return entry.scope === 'shared' || entry.scope === code;
}

export function getAvailableUiVersions(siteCode?: string | null, isPrimaryVtAuto = false): UiVersionDefinition[] {
  return UI_VERSION_REGISTRY.filter(
    (entry) => entry.released && isVersionCompatibleWithSite(entry, siteCode, isPrimaryVtAuto),
  );
}

export function getLatestAutoUpdateTarget(
  currentVersionId: string,
  siteCode?: string | null,
  isPrimaryVtAuto = false,
): UiVersionDefinition | null {
  const current = REGISTRY_BY_ID.get(currentVersionId);
  if (current?.isCustom) return null;
  const code = normalizeSiteCode(siteCode, isPrimaryVtAuto);
  if (code === 'vtauto') return REGISTRY_BY_ID.get('vtauto-v2') ?? null;
  return REGISTRY_BY_ID.get('v2') ?? null;
}

export function resolveSiteUiVersion(
  rawVersion: unknown,
  siteCode?: string | null,
  isPrimaryVtAuto = false,
  autoUpdateUi = false,
): UiVersionDefinition {
  const candidateId = typeof rawVersion === 'string' ? rawVersion.trim().toLowerCase() : '';
  const candidate = SAFE_UI_VERSION_RE.test(candidateId) ? REGISTRY_BY_ID.get(candidateId) : undefined;
  const baseEntry =
    candidate && candidate.released && isVersionCompatibleWithSite(candidate, siteCode, isPrimaryVtAuto)
      ? candidate
      : REGISTRY_BY_ID.get(getDefaultUiVersionId(siteCode, isPrimaryVtAuto))!;

  if (autoUpdateUi && !baseEntry.isCustom) {
    const autoTarget = getLatestAutoUpdateTarget(baseEntry.id, siteCode, isPrimaryVtAuto);
    if (autoTarget) return autoTarget;
  }
  return baseEntry;
}

export function validateRequestedUiVersion(
  versionId: unknown,
  siteCode?: string | null,
  isPrimaryVtAuto = false,
): UiVersionDefinition | null {
  if (typeof versionId !== 'string') return null;
  const clean = versionId.trim().toLowerCase();
  if (!SAFE_UI_VERSION_RE.test(clean)) return null;
  const entry = REGISTRY_BY_ID.get(clean);
  if (!entry || !entry.released) return null;
  if (!isVersionCompatibleWithSite(entry, siteCode, isPrimaryVtAuto)) return null;
  return entry;
}

export function parseAndResolveUiShareCode(
  rawCode: unknown,
  targetSiteCode?: string | null,
  targetIsPrimaryVtAuto = false,
):
  | {
      ok: true;
      normalizedCode: string;
      sourceSiteCode: string | null;
      requestedVersionId: string;
      targetVersion: UiVersionDefinition;
    }
  | { ok: false; error: string; message: string } {
  if (typeof rawCode !== 'string') {
    return { ok: false, error: 'invalid_ui_code', message: 'Mã giao diện không hợp lệ.' };
  }
  const clean = rawCode.trim().toLowerCase();
  if (!SAFE_UI_SHARE_CODE_RE.test(clean)) {
    return {
      ok: false,
      error: 'invalid_ui_code',
      message: 'Mã giao diện chỉ được chứa chữ thường, số và ký tự "-", "_", ":".',
    };
  }

  let sourceSiteCode: string | null = null;
  let versionPart = clean;
  if (clean.includes(':')) {
    const parts = clean.split(':');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return { ok: false, error: 'invalid_ui_code', message: 'Định dạng mã giao diện không hợp lệ (ví dụ: vtauto:vtauto-v2-r1).' };
    }
    sourceSiteCode = parts[0];
    versionPart = parts[1];
  }

  if (!SAFE_UI_VERSION_RE.test(versionPart)) {
    return { ok: false, error: 'invalid_ui_code', message: 'Mã phiên bản trong mã giao diện không hợp lệ.' };
  }

  const rawEntry = REGISTRY_BY_ID.get(versionPart);
  if (!rawEntry || !rawEntry.released) {
    return { ok: false, error: 'ui_code_not_found', message: 'Không tìm thấy phiên bản giao diện tương ứng với mã này.' };
  }

  const targetId = rawEntry.cloneTargetId || rawEntry.id;
  const targetEntry = REGISTRY_BY_ID.get(targetId);
  if (!targetEntry || !targetEntry.released || !isVersionCompatibleWithSite(targetEntry, targetSiteCode, targetIsPrimaryVtAuto)) {
    return {
      ok: false,
      error: 'incompatible_ui_code',
      message: 'Phiên bản giao diện này không khả dụng để áp dụng cho website đích.',
    };
  }

  return {
    ok: true,
    normalizedCode: sourceSiteCode ? `${sourceSiteCode}:${targetEntry.id}` : targetEntry.id,
    sourceSiteCode,
    requestedVersionId: versionPart,
    targetVersion: targetEntry,
  };
}

export function computeUiVersionUpdate(params: {
  currentVersion: unknown;
  previousVersion: unknown;
  currentAutoUpdate: boolean;
  siteCode?: string | null;
  isPrimaryVtAuto?: boolean;
  input: { uiVersion?: string; uiCode?: string; autoUpdateUi?: boolean; rollback?: boolean };
}):
  | {
      ok: true;
      nextUiVersion: string;
      nextPreviousUiVersion: string | null;
      nextAutoUpdateUi: boolean;
      resolved: UiVersionDefinition;
      clonedFromCode?: string;
    }
  | { ok: false; error: string; message: string } {
  const {
    currentVersion,
    previousVersion,
    currentAutoUpdate,
    siteCode,
    isPrimaryVtAuto = false,
    input,
  } = params;

  const currentResolved = resolveSiteUiVersion(currentVersion, siteCode, isPrimaryVtAuto, false);
  const currentPrevClean =
    typeof previousVersion === 'string' && SAFE_UI_VERSION_RE.test(previousVersion.trim().toLowerCase())
      ? previousVersion.trim().toLowerCase()
      : null;

  if (input.rollback === true) {
    const prevEntry = validateRequestedUiVersion(currentPrevClean, siteCode, isPrimaryVtAuto);
    if (!prevEntry || prevEntry.id === currentResolved.id) {
      return {
        ok: false,
        error: 'no_previous_ui_version',
        message: 'Chưa có phiên bản giao diện trước đó để quay lại.',
      };
    }
    return {
      ok: true,
      nextUiVersion: prevEntry.id,
      nextPreviousUiVersion: currentResolved.id,
      nextAutoUpdateUi: false,
      resolved: prevEntry,
    };
  }

  if (input.uiCode !== undefined) {
    const resolvedCode = parseAndResolveUiShareCode(input.uiCode, siteCode, isPrimaryVtAuto);
    if (!resolvedCode.ok) {
      return resolvedCode;
    }
    const target = resolvedCode.targetVersion;
    return {
      ok: true,
      nextUiVersion: target.id,
      nextPreviousUiVersion: target.id !== currentResolved.id ? currentResolved.id : currentPrevClean,
      nextAutoUpdateUi: false,
      resolved: target,
      clonedFromCode: resolvedCode.normalizedCode,
    };
  }

  let nextAutoUpdateUi =
    typeof input.autoUpdateUi === 'boolean' ? input.autoUpdateUi : Boolean(currentAutoUpdate);
  let nextUiVersion = currentResolved.id;
  let nextPreviousUiVersion = currentPrevClean;

  if (input.uiVersion !== undefined) {
    const requested = validateRequestedUiVersion(input.uiVersion, siteCode, isPrimaryVtAuto);
    if (!requested) {
      return {
        ok: false,
        error: 'invalid_ui_version',
        message: 'Phiên bản giao diện không hợp lệ hoặc không khả dụng cho website này.',
      };
    }
    if (requested.id !== currentResolved.id) {
      nextPreviousUiVersion = currentResolved.id;
      nextUiVersion = requested.id;
      // Manual version switch freezes auto-update unless caller explicitly enabled it
      if (input.autoUpdateUi === undefined) {
        nextAutoUpdateUi = false;
      }
    }
  }

  const afterManualEntry = REGISTRY_BY_ID.get(nextUiVersion) || currentResolved;
  if (nextAutoUpdateUi && !afterManualEntry.isCustom && input.uiVersion === undefined) {
    const target = getLatestAutoUpdateTarget(nextUiVersion, siteCode, isPrimaryVtAuto);
    if (target && target.id !== nextUiVersion) {
      nextPreviousUiVersion = nextUiVersion;
      nextUiVersion = target.id;
    }
  }

  const resolved = REGISTRY_BY_ID.get(nextUiVersion) || currentResolved;
  return {
    ok: true,
    nextUiVersion: resolved.id,
    nextPreviousUiVersion,
    nextAutoUpdateUi,
    resolved,
  };
}
