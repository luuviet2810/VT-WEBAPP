export interface SortableVehicle {
  plate?: string | null
  sellPrice?: number | string | null
}

export function hasVehicleSellPrice(vehicle: Pick<SortableVehicle, 'sellPrice'>): boolean {
  if (vehicle.sellPrice === null || vehicle.sellPrice === undefined || vehicle.sellPrice === '') {
    return false
  }
  const price = Number(vehicle.sellPrice)
  return Number.isFinite(price) && price > 0
}

export function compareVehiclesDefault(a: SortableVehicle, b: SortableVehicle): number {
  const aHasPrice = hasVehicleSellPrice(a)
  const bHasPrice = hasVehicleSellPrice(b)

  if (aHasPrice !== bHasPrice) {
    return aHasPrice ? -1 : 1
  }

  const plateA = (a.plate ?? '').trim()
  const plateB = (b.plate ?? '').trim()
  return plateA.localeCompare(plateB, 'vi', { numeric: true, sensitivity: 'base' })
}

export type PriceListSortKey = 'model' | 'plate' | 'sellPrice'

export function comparePriceListVehicles(
  a: SortableVehicle & { model?: string | null },
  b: SortableVehicle & { model?: string | null },
  sortKey: PriceListSortKey,
  sortAsc: boolean,
): number {
  const aHasPrice = hasVehicleSellPrice(a)
  const bHasPrice = hasVehicleSellPrice(b)
  // Keep unpriced vehicles at the bottom, regardless of sort direction.
  if (aHasPrice !== bHasPrice) return aHasPrice ? -1 : 1

  const av = a[sortKey] ?? ''
  const bv = b[sortKey] ?? ''
  if (sortKey === 'sellPrice') {
    if (!aHasPrice) return compareVehiclesDefault(a, b)
    return sortAsc ? Number(av) - Number(bv) : Number(bv) - Number(av)
  }
  return sortAsc ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av))
}
