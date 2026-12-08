import { create } from 'zustand'
import { getVehicleRequestStats } from '../services/vehicleRequest.service'

interface VehicleRequestBadgeState {
  newCount: number
  loaded: boolean
  setNewCount: (count: number) => void
  refreshBadge: () => Promise<void>
  resetBadge: () => void
}

/**
 * Store nhẹ cho badge số lượng yêu cầu mới ('new') trên Sidebar Admin.
 * Không dùng polling liên tục — chỉ fetch khi Admin vào app hoặc sau khi cập nhật trạng thái.
 */
export const useVehicleRequestBadgeStore = create<VehicleRequestBadgeState>((set) => ({
  newCount: 0,
  loaded: false,
  setNewCount: (count) => set({ newCount: Math.max(0, count), loaded: true }),
  refreshBadge: async () => {
    try {
      const stats = await getVehicleRequestStats()
      set({ newCount: Math.max(0, stats.newCount || 0), loaded: true })
    } catch {
      // Bỏ qua im lặng nếu phiên hết hạn hoặc không phải Admin
    }
  },
  resetBadge: () => set({ newCount: 0, loaded: false }),
}))
