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
