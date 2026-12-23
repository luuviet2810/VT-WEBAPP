export const MIN_OPTIONS_FOR_CHECKED = 5

export function getVehicleOptionCount(vehicle: { options?: string[] | null }): number {
  return Array.isArray(vehicle.options) ? vehicle.options.length : 0
}

export function isVehicleOptionsChecked(vehicle: { options?: string[] | null }): boolean {
  return getVehicleOptionCount(vehicle) >= MIN_OPTIONS_FOR_CHECKED
}
