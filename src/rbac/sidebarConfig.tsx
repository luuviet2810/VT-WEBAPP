// ====== SIDEBAR CONFIGURATION BY ROLE ======

import { Home, Car, DollarSign, CheckSquare, MapPin, Clock, Users, Settings, User, Archive, Globe2, UserSearch, Paintbrush } from 'lucide-react'
import { UserRole } from './roles'

export interface MenuItem {
  key: string
  label: string
  icon: React.ReactNode
  path: string
  badge?: number
}

export interface SidebarConfig {
  top: MenuItem[]
  bottom: MenuItem[]
}

// Sidebar menu items by role - ordered by usage frequency
export const SIDEBAR_CONFIG: Record<UserRole, SidebarConfig> = {
  admin: {
    top: [
      { key: 'overview', label: 'Tổng quan', icon: <Home size={18} />, path: '/' },
      { key: 'vehicles', label: 'Danh sách xe', icon: <Car size={18} />, path: '/xe' },
      { key: 'pricelist', label: 'Bảng giá', icon: <DollarSign size={18} />, path: '/bang-gia' },
      { key: 'tasks', label: 'Nhiệm vụ', icon: <CheckSquare size={18} />, path: '/nhiem-vu' },
      { key: 'positions', label: 'Vị trí xe', icon: <MapPin size={18} />, path: '/vi-tri' },
      { key: 'sold', label: 'Xe đã bán', icon: <Archive size={18} />, path: '/xe-da-ban' },
      { key: 'preweb', label: 'Pre-Web', icon: <Globe2 size={18} />, path: '/pre-web' },
      { key: 'partnerSites', label: 'Website đối tác', icon: <Globe2 size={18} />, path: '/website-doi-tac' },
      { key: 'websiteBuilder', label: 'Thiết kế website', icon: <Paintbrush size={18} />, path: '/thiet-ke-website' },
      { key: 'vehicleRequests', label: 'Khách hàng tìm xe', icon: <UserSearch size={18} />, path: '/khach-hang-tim-xe' },
      { key: 'attendance', label: 'Chấm công', icon: <Clock size={18} />, path: '/cham-cong' },
      { key: 'employees', label: 'Nhân viên', icon: <Users size={18} />, path: '/nhan-vien' },
    ],
    bottom: [
      { key: 'settings', label: 'Cài đặt', icon: <Settings size={18} />, path: '/cai-dat' },
    ],
  },

  staff: {
    top: [
      { key: 'overview', label: 'Tổng quan', icon: <Home size={18} />, path: '/' },
      { key: 'vehicles', label: 'Danh sách xe', icon: <Car size={18} />, path: '/xe' },
      { key: 'pricelist', label: 'Bảng giá', icon: <DollarSign size={18} />, path: '/bang-gia' },
      { key: 'positions', label: 'Vị trí xe', icon: <MapPin size={18} />, path: '/vi-tri' },
      { key: 'tasks', label: 'Nhiệm vụ', icon: <CheckSquare size={18} />, path: '/nhiem-vu' },
      { key: 'attendance', label: 'Chấm công', icon: <Clock size={18} />, path: '/cham-cong' },
    ],
    bottom: [
      { key: 'profile', label: 'Hồ sơ', icon: <User size={18} />, path: '/ho-so' },
    ],
  },

  partner: {
    top: [],
    bottom: [],
  },
}

// Get sidebar config for a role
export function getSidebarConfig(role: UserRole): SidebarConfig {
  return SIDEBAR_CONFIG[role] || SIDEBAR_CONFIG.staff
}
