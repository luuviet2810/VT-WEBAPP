export interface BrandingFieldConflict {
  field: string
  serverValue: unknown
  clientValue: unknown
}

export interface MergeBrandingInput {
  currentName: string
  currentBranding: Record<string, unknown>
  currentUpdatedAt: string | Date | null | undefined
  incomingName: string
  incomingBranding: Record<string, unknown>
  baseUpdatedAt?: string | null
  baseBranding?: Record<string, unknown> | null
  baseName?: string | null
  allowedKeys: readonly string[]
  forceOverwrite?: boolean
}

export type MergeBrandingResult =
  | {
      ok: true
      mergedName: string
      mergedBranding: Record<string, unknown>
      autoMergedFields: string[]
    }
  | {
      ok: false
      conflicts: BrandingFieldConflict[]
    }

function stableEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if ((a === undefined || a === null || a === '') && (b === undefined || b === null || b === '')) {
    return true
  }
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') {
    return false
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false
    return a.every((v, i) => stableEqual(v, b[i]))
  }
  const objA = a as Record<string, unknown>
  const objB = b as Record<string, unknown>
  const keys = new Set([...Object.keys(objA), ...Object.keys(objB)])
  for (const k of keys) {
    if (!stableEqual(objA[k], objB[k])) return false
  }
  return true
}

export function mergeConcurrentBranding(input: MergeBrandingInput): MergeBrandingResult {
  const {
    currentName,
    currentBranding,
    currentUpdatedAt,
    incomingName,
    incomingBranding,
    baseUpdatedAt,
    baseBranding,
    baseName,
    allowedKeys,
    forceOverwrite = false,
  } = input

  const serverTime = currentUpdatedAt ? new Date(currentUpdatedAt).getTime() : 0
  const baseTime = baseUpdatedAt ? new Date(baseUpdatedAt).getTime() : 0
  const isStale = Boolean(baseUpdatedAt && serverTime > 0 && baseTime > 0 && serverTime > baseTime)

  const mergedBranding: Record<string, unknown> = { ...currentBranding }

  if (!isStale || forceOverwrite) {
    for (const key of allowedKeys) {
      if (key in incomingBranding) {
        mergedBranding[key] = incomingBranding[key]
      }
    }
    return {
      ok: true,
      mergedName: incomingName,
      mergedBranding,
      autoMergedFields: [],
    }
  }

  // Concurrent edit detected: perform field-level diff & auto-merge non-conflicting fields
  const base = baseBranding || {}
  const conflicts: BrandingFieldConflict[] = []
  const autoMergedFields: string[] = []

  // Check siteName
  const effectiveBaseName = baseName ?? currentName
  const nameClientChanged = incomingName !== effectiveBaseName
  const nameServerChanged = currentName !== effectiveBaseName
  let mergedName = currentName
  if (nameClientChanged && nameServerChanged && incomingName !== currentName) {
    conflicts.push({ field: 'siteName', serverValue: currentName, clientValue: incomingName })
  } else if (nameClientChanged) {
    mergedName = incomingName
  } else if (nameServerChanged) {
    autoMergedFields.push('siteName')
  }

  for (const key of allowedKeys) {
    if (key === 'siteName') continue
    const hasIncoming = key in incomingBranding
    const incomingVal = incomingBranding[key]
    const serverVal = currentBranding[key]
    const baseVal = base[key]

    const clientChanged = hasIncoming && !stableEqual(incomingVal, baseVal)
    const serverChanged = !stableEqual(serverVal, baseVal)

    if (clientChanged && serverChanged && !stableEqual(incomingVal, serverVal)) {
      conflicts.push({ field: key, serverValue: serverVal, clientValue: incomingVal })
    } else if (clientChanged) {
      mergedBranding[key] = incomingVal
    } else if (serverChanged) {
      mergedBranding[key] = serverVal
      autoMergedFields.push(key)
    }
  }

  if (conflicts.length > 0) {
    return { ok: false, conflicts }
  }

  return {
    ok: true,
    mergedName,
    mergedBranding,
    autoMergedFields,
  }
}
