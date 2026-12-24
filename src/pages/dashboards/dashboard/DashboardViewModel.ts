// ====== DASHBOARD VIEW MODEL ======

import { useMemo } from 'react'
import { useStore } from '../../../store/useStore'
import { todayISO } from '../../../utils/format'
import type { Vehicle, Task, Position, Employee, AttendanceEntry, CheckSheet, MoveLog } from '../../../types'
import { isActiveVehicleTask, isTodoTask } from '../../../utils/taskSummary'
import { getInputChecksheetMissingFields } from '../../../utils/inputChecksheetCompletion'
import { getInputBatteryStatus } from '../../../utils/batteryStatus'
import { isVehicleOptionsChecked } from '../../../utils/vehicleOptions'

export interface KpiData {
  noInputCheck: number
  noInputVehicleIds: string[]
  noInputMissingByVehicle: Record<string, string[]>
  noOptionsCheck: number
  noOptionsVehicleIds: string[]
  batteryNormal: number
  batteryNeedsCharge: number
  batteryUnchecked: number
  needPolish: number
  washing: number
  needTasks: number
}

export interface AttendanceData {
  checkedIn: number
  working: number
  notCheckedIn: number
  totalActive: number
  percentage: number
}

export interface LiveFeedItem {
  id: string
  time: string
  employee: string
  action: string
  vehicle: string
  timestamp: number
}

export interface LocationItem {
  name: string
  count: number
  color: string
}

export interface WarningItem {
  label: string
  count: number
  severity: 'red' | 'amber'
  key: string
}

export interface WorkflowColumn {
  title: string
  vehicles: { id: string; plate: string; model: string; task: string }[]
  extra: number
}

export interface TaskItem {
  id: string
  vehicle: string
  title: string
  plate?: string
  location?: string
  status: string
  assigneeId?: string | null
}

export interface QuickStats {
  total: number
  soldThisMonth: number
  deposited: number
  totalSold: number
}

export function useDashboardViewModel() {
  const vehicles = useStore((s) => s.vehicles)
  const tasks = useStore((s) => s.tasks)
  const positions = useStore((s) => s.positions)
  const employees = useStore((s) => s.employees)
  const attendance = useStore((s) => s.attendance)
  const checkSheets = useStore((s) => s.checkSheets)
  const moveLogs = useStore((s) => s.moveLogs)
  const currentEmployeeId = useStore((s) => s.currentEmployeeId)

  const today = todayISO()

  return useMemo(() => {
    // ===== KPI =====
    const activeVehicles = vehicles.filter((v) => v.status !== 'sold')
    const noInputMissingByVehicle: Record<string, string[]> = {}
    const noInputVehicleIds = activeVehicles
      .filter((v) => {
        const sheet = checkSheets
          .filter((c) => c.vehicleId === v.id && c.type === 'in')
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
        const missing = getInputChecksheetMissingFields(sheet)
        if (missing.length > 0) noInputMissingByVehicle[v.id] = missing
        return missing.length > 0
      })
      .map((v) => v.id)
    const noInputCheck = noInputVehicleIds.length
    const noOptionsVehicleIds = activeVehicles.filter((v) => !isVehicleOptionsChecked(v)).map((v) => v.id)

    const batteryCounts = { normal: 0, needs_charge: 0, unchecked: 0 }
    for (const vehicle of activeVehicles) {
      const input = checkSheets
        .filter((c) => c.vehicleId === vehicle.id && c.type === 'in')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
      batteryCounts[getInputBatteryStatus(input)]++
    }

    const needPolish = activeVehicles.filter((v) =>
      tasks.some((t) => t.vehicleId === v.id && t.status !== 'done' &&
        t.title.toLowerCase().includes('đánh bóng'))
    ).length

    const washing = activeVehicles.filter((v) =>
      tasks.some((t) => t.vehicleId === v.id && t.status !== 'done' &&
        t.title.toLowerCase().includes('rửa'))
    ).length

    const needTasks = tasks.filter((t) => isTodoTask(t, vehicles)).length

    const kpi: KpiData = {
      noInputCheck,
      noInputVehicleIds,
      noInputMissingByVehicle,
      noOptionsVehicleIds,
      noOptionsCheck: noOptionsVehicleIds.length,
      batteryNormal: batteryCounts.normal,
      batteryNeedsCharge: batteryCounts.needs_charge,
      batteryUnchecked: batteryCounts.unchecked,
      needPolish,
      washing,
      needTasks,
    }

    // ===== ATTENDANCE =====
    const todayAtt = attendance.filter((a) => a.date === today)
    const activeEmps = employees.filter((e) => !e.disabled)
    const checkedIn = todayAtt.filter((a) => a.checkIn).length
    const working = todayAtt.filter((a) => a.checkIn && !a.checkOut).length
    const notCheckedIn = activeEmps.filter(
      (e) => !todayAtt.some((a) => a.employeeId === e.id)
    ).length
    const percentage = activeEmps.length > 0 ? Math.round((checkedIn / activeEmps.length) * 100) : 0

    const attendanceData: AttendanceData = { checkedIn, working, notCheckedIn, totalActive: activeEmps.length, percentage }

    // ===== LIVE FEED =====
    const feedItems: LiveFeedItem[] = moveLogs
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .slice(0, 8)
      .map((log) => {
        const v = vehicles.find((ve) => ve.id === log.vehicleId)
        const emp = employees.find((e) => e.id === log.employeeId)
        const toPos = positions.find((p) => p.id === log.toPositionId)
        return {
          id: log.id,
          time: log.createdAt.slice(11, 16),
          employee: emp?.name || '—',
          action: `Di chuyển đến ${toPos?.name || '—'}`,
          vehicle: v?.plate || '—',
          timestamp: new Date(log.createdAt).getTime(),
        }
      })

    // ===== LOCATIONS =====
    const locationColors = ['#3b82f6', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899', '#f97316']
    // Sort positions by order (matching the "Vị trí xe" page)
    const orderedLocations = [...positions].sort((a, b) => a.order - b.order)
    const locationData: LocationItem[] = orderedLocations.map((p, i) => ({
      name: p.name,
      count: vehicles.filter((v) => v.positionId === p.id && v.status !== 'sold').length,
      color: locationColors[i % locationColors.length],
    }))
    // Add "no position" row
    const noPosCount = activeVehicles.filter((v) => !v.positionId).length
    if (noPosCount > 0) {
      locationData.unshift({ name: 'Chưa phân bổ', count: noPosCount, color: '#94a3b8' })
    }

    // ===== WARNINGS =====
    const now = new Date()
    now.setHours(0, 0, 0, 0)
    const warnings: WarningItem[] = [
      { label: 'Xe thiếu CheckSheet', count: activeVehicles.filter((v) => !checkSheets.some((c) => c.vehicleId === v.id)).length, severity: 'red', key: 'no_cs' },
      { label: 'Xe chưa có ảnh', count: activeVehicles.filter((v) => v.images.length === 0).length, severity: 'amber', key: 'no_img' },
      { label: 'Xe chưa định giá', count: activeVehicles.filter((v) => !v.sellPrice).length, severity: 'amber', key: 'no_price' },
      { label: 'Xe quá hạn rửa máy', count: activeVehicles.filter((v) => tasks.some((t) => t.vehicleId === v.id && t.status !== 'done' && t.title.toLowerCase().includes('rửa'))).length, severity: 'red', key: 'overdue_wash' },
      { label: 'Xe hết hạn Song nưng', count: activeVehicles.filter((v) => v.songNungExpiryDate && new Date(v.songNungExpiryDate) < now).length, severity: 'red', key: 'expired_sn' },
      { label: 'Xe hết hạn đăng kiểm', count: activeVehicles.filter((v) => v.registrationExpiryDate && new Date(v.registrationExpiryDate) < now).length, severity: 'red', key: 'expired_reg' },
    ]

    // ===== WORKFLOW =====
    const workflowColumns: WorkflowColumn[] = [
      { title: 'Chờ song nưng', vehicles: [], extra: 0 },
      { title: 'Rửa máy', vehicles: [], extra: 0 },
      { title: 'Đánh bóng', vehicles: [], extra: 0 },
      { title: 'Đánh bóng Wolpyong', vehicles: [], extra: 0 },
      { title: 'Song nưng dưới này', vehicles: [], extra: 0 },
    ]

    // Map tasks to workflow columns
    for (const col of workflowColumns) {
      const kw = col.title.toLowerCase()
      const matched = tasks
        .filter((t) => isActiveVehicleTask(t, vehicles) && t.title.toLowerCase().includes(kw))
        .map((t) => {
          const v = vehicles.find((ve) => ve.id === t.vehicleId)
          return { id: t.id, vehicleId: t.vehicleId, plate: v?.plate || '—', model: v?.model || '', task: t.title }
        })
        .filter((v) => v.vehicleId && v.plate !== '—')
      // Deduplicate repeated tasks for the same vehicle, never by plate:
      // multiple distinct vehicles may legitimately share one plate.
      const seen = new Set<string>()
      const deduped = matched.filter((v) => {
        const key = v.vehicleId as string
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      col.vehicles = deduped.slice(0, 6)
      col.extra = Math.max(0, deduped.length - 6)
    }

    // ===== MY TASKS =====
    const myTasks: TaskItem[] = tasks
      .filter((t) => t.assigneeId === currentEmployeeId && isActiveVehicleTask(t, vehicles))
      .slice(0, 10)
      .map((t) => {
        const v = vehicles.find((ve) => ve.id === t.vehicleId)
        const pos = v?.positionId ? positions.find((p) => p.id === v.positionId) : undefined
        return {
          id: t.id,
          vehicle: v?.plate || '',
          plate: v?.plate,
          title: t.title,
          location: pos?.name,
          status: t.status,
          assigneeId: t.assigneeId,
        }
      })

    const assignedToMe: TaskItem[] = tasks
      .filter((t) => t.assigneeId !== currentEmployeeId && isActiveVehicleTask(t, vehicles))
      .slice(0, 10)
      .map((t) => {
        const v = vehicles.find((ve) => ve.id === t.vehicleId)
        return {
          id: t.id,
          vehicle: v?.plate || '',
          plate: v?.plate,
          title: t.title,
          status: t.status,
          assigneeId: t.assigneeId,
        }
      })

    // ===== QUICK STATS =====
    const monthPrefix = today.slice(0, 7)
    const quickStats: QuickStats = {
      total: activeVehicles.length,
      soldThisMonth: vehicles.filter((v) => v.status === 'sold' && (v.soldDate ?? v.updatedAt)?.startsWith(monthPrefix)).length,
      deposited: vehicles.filter((v) => v.status === 'deposited').length,
      totalSold: vehicles.filter((v) => v.status === 'sold').length,
    }

    return {
      kpi,
      attendanceData,
      feedItems,
      locationData,
      warnings,
      workflowColumns,
      myTasks,
      assignedToMe,
      quickStats,
      vehicles,
      today,
    }
  }, [vehicles, tasks, positions, employees, attendance, checkSheets, moveLogs, currentEmployeeId, today])
}
