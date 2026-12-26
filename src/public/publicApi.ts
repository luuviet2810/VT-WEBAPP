/**
 * Public Web data layer — READ-ONLY.
 *
 * Đọc qua Express Backend + Neon PostgreSQL (view an toàn):
 *   /api/public/vehicles       — is_public = true AND status <> 'sold' AND status <> 'deposited'
 *   /api/public/images         — toàn bộ ảnh category 'website' đã ký URL R2
 *   /api/public/vehicles/:id   — chi tiết 1 xe
 *   /api/public/vehicles/:id/images — ảnh của 1 xe
 *
 * KHÔNG gọi trực tiếp Supabase (tránh lỗi quota/CORS).
 * KHÔNG có bất kỳ lệnh ghi (insert/update/delete) nào trong file này.
 */
import { apiGet } from '../services/api.client'

export interface PublicVehicle {
  id: string
  publicSlug?: string | null
  model: string
  brand?: string | null
  year?: number | null
  fuelType?: string | null
  mileage?: string | null
  color?: string | null
  sellPrice?: number | null
  options?: string[] | null
  publicSortOrder?: number | null
  isPublic?: boolean
  isComingSoon?: boolean
  cover?: PublicVehicleImage | null
  updatedAt: string
}

export interface PublicVehicleImage {
  id: string
  vehicleId: string
  url: string
  thumbnail?: string | null
  sortOrder: number
}

type Row = Record<string, unknown>

function mapVehicle(r: Row, forceUnpublished = false): PublicVehicle {
  const rawPublic = r.isPublic ?? r.is_public
  const isPublic = forceUnpublished ? false : rawPublic === false ? false : true
  const isComingSoon = forceUnpublished || !isPublic ? true : Boolean(r.isComingSoon ?? r.is_coming_soon ?? false)
  const rawSellPrice = r.sellPrice != null ? Number(r.sellPrice) : (r.sell_price != null ? Number(r.sell_price) : null)
  const sellPrice = !isPublic || isComingSoon || rawSellPrice == null || !Number.isFinite(rawSellPrice) || rawSellPrice <= 0
    ? null
    : rawSellPrice
  return {
    id: r.id as string,
    publicSlug: typeof r.publicSlug === 'string' ? r.publicSlug : null,
    model: (r.model as string) || '',
    brand: (r.brand as string) ?? null,
    year: (r.year as number) ?? null,
    fuelType: (r.fuelType || r.fuel_type) as string ?? null,
    mileage: (r.mileage as string) ?? null,
    color: (r.color as string) ?? null,
    sellPrice,
    options: (r.options as string[]) ?? null,
    publicSortOrder: (r.publicSortOrder != null ? Number(r.publicSortOrder) : (r.public_sort_order != null ? Number(r.public_sort_order) : null)),
    isPublic,
    isComingSoon,
    cover: r.cover ? mapImage(r.cover as Row) : null,
    updatedAt: (r.updatedAt || r.updated_at) as string ?? '',
  }
}

function mapImage(r: Row): PublicVehicleImage {
  return {
    id: r.id as string,
    vehicleId: (r.vehicleId || r.vehicle_id) as string,
    url: r.url as string,
    thumbnail: (r.thumbnail as string) ?? null,
    sortOrder: Number(r.sortOrder ?? r.sort_order ?? 0),
  }
}

export async function getPublicVehicles(): Promise<PublicVehicle[]> {
  try {
    const data = await apiGet<any[]>('/api/public/vehicles')
    return (data ?? []).map((r) => mapVehicle(r as Row))
  } catch (err) {
    console.error('[PublicApi] getPublicVehicles failed:', err)
    return []
  }
}

export async function getPublicUpcomingVehicles(): Promise<PublicVehicle[]> {
  try {
    const data = await apiGet<any[]>('/api/public/upcoming-vehicles')
    return (data ?? []).map((r) => mapVehicle(r as Row, true))
  } catch (err) {
    console.error('[PublicApi] getPublicUpcomingVehicles failed:', err)
    return []
  }
}

const PUBLIC_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.\d{4}$/i

export function publicVehiclePath(vehicle: Pick<PublicVehicle, 'id' | 'publicSlug'>): string {
  const slug = vehicle.publicSlug
  return slug && slug.length <= 85 && PUBLIC_SLUG_RE.test(slug)
    ? `/${slug}`
    : `/xe/${encodeURIComponent(vehicle.id)}`
}

export function isPublicVehiclePath(pathname: string): boolean {
  return pathname.startsWith('/xe/') || (pathname.length <= 86 && PUBLIC_SLUG_RE.test(pathname.slice(1)))
}

export async function getPublicVehicle(id: string): Promise<PublicVehicle | null> {
  try {
    const data = await apiGet<any>(`/api/public/vehicles/${encodeURIComponent(id)}`)
    return data ? mapVehicle(data as Row) : null
  } catch (err) {
    console.error('[PublicApi] getPublicVehicle failed:', err)
    return null
  }
}

/** Toàn bộ ảnh website của MỌI xe public — 1 query duy nhất,
 *  dùng cho banner + ảnh bìa card (ảnh đầu theo sort_order mỗi xe). */
export async function getAllPublicImages(): Promise<PublicVehicleImage[]> {
  try {
    const data = await apiGet<any[]>('/api/public/images')
    return (data ?? []).map((r) => mapImage(r as Row))
  } catch (err) {
    console.error('[PublicApi] getAllPublicImages failed:', err)
    return []
  }
}

export async function getPublicVehicleImages(vehicleId: string): Promise<PublicVehicleImage[]> {
  try {
    const data = await apiGet<any[]>(`/api/public/vehicles/${vehicleId}/images`)
    return (data ?? []).map((r) => mapImage(r as Row))
  } catch (err) {
    console.error('[PublicApi] getPublicVehicleImages failed:', err)
    return []
  }
}

export async function getPublicOptionDefs(): Promise<any[]> {
  try {
    const data = await apiGet<any[]>('/api/public/options')
    return data ?? []
  } catch (err) {
    console.error('[PublicApi] getPublicOptionDefs failed:', err)
    return []
  }
}

