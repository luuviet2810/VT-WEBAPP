import { create } from 'zustand'
import {
  AttendanceEntry,
  CheckSheet,
  EXTERIOR_SPOTS,
  Employee,
  ExteriorCheck,
  ExteriorCondition,
  MoveLog,
  Notification,
  Position,
  Settings,
  Task,
  TaskActivityLogEntry,
  TaskTemplate,
  TimelineItem,
  User,
  Vehicle,
} from '../types'
import { generateTasks, getRuleClassification, inferSongNungLocationFromTitle } from '../utils/taskRules'
import { getAutoSyncPatch } from '../utils/ruleFieldMap'
import { completePreparationStep as runPreparationCompletion, PREPARATION_TASK_TITLES } from '../utils/completePreparationStep'
import { getRequiredSongNungLocation } from '../utils/preparationRules'
import { isPreparationTask } from '../utils/vehiclePreparation'
import type { PreparationKey } from '../utils/vehiclePreparation'
import { getThumbnailForUrl } from '../utils/thumbnailCache'
import { getVehicleWorkflowStatus, WORKFLOW_STATUS_LABEL } from '../utils/vehicleWorkflow'
import { isVehicleOptionsChecked } from '../utils/vehicleOptions'
import { taskCreated, taskCompleted, vehicleAdded } from '../utils/notificationTemplates'
import { todayISO, uid } from '../utils/format'
import * as vehicleService from '../services/vehicle.service'
import { getAuthToken } from '../services/auth.service'
import * as positionService from '../services/position.service'
import * as usersService from '../services/users.service'
import * as taskService from '../services/task.service'
import * as attendanceService from '../services/attendance.service'
import * as checksheetService from '../services/checksheet.service'
// Notification disabled — will be rebuilt later
import * as moveLogService from '../services/moveLog.service'
import * as vehicleMediaService from '../services/vehicleMedia.service'
import * as storageService from '../services/storage.service'
import * as timelineService from '../services/timeline.service'
import * as vehicleWorkflowService from '../services/vehicleWorkflow.service'
import { templateService } from '../services/template.service'
import {
  dispatchTaskCreated,
  dispatchTaskAssigned,
  dispatchTaskOverdue,
  dispatchVehicleReady,
  dispatchVehicleSold,
  dispatchWorkflowChanged,
  checkAndNotifyOverdueTasks,
} from '../services/telegramDispatcher.service'

function emptyExterior(): ExteriorCheck {
  const out = {} as ExteriorCheck
  EXTERIOR_SPOTS.forEach(([key]) => {
    out[key] = { condition: '' as ExteriorCondition }
  })
  return out
}

const defaultSettings: Settings = {
  workStartHour: '08:30',
  workEndHour: '17:30',
  workHoursPerDay: 8,
  gpsRadiusMeters: 200,
  overtimeMultiplier: 1.5,
  nightOvertimeMultiplier: 2.0,
  latePenalty30Min: true,
  companyName: 'Gara xe cu\u0309a to\u0309i',
  companyPhone: '',
}

export const STORE_CACHE_KEY = 'vtauto_store_cache_v2';

// Serialize rule evaluation per vehicle. CheckSheet autosave, task completion and
// drag/drop can otherwise observe the same stale task list and create duplicates.
const taskGenerationQueues = new Map<string, Promise<void>>()
const preparationCompletingVehicles = new Set<string>()

function enqueueTaskGeneration(vehicleId: string, work: () => Promise<void>): Promise<void> {
  const previous = taskGenerationQueues.get(vehicleId) ?? Promise.resolve()
  const next = previous.catch(() => undefined).then(work)
  taskGenerationQueues.set(vehicleId, next)
  return next.finally(() => {
    if (taskGenerationQueues.get(vehicleId) === next) taskGenerationQueues.delete(vehicleId)
  })
}
// R2 presigned download URLs expire after 15 minutes (900s); expire cache at 12 minutes
// so stale signed URLs are never hydrated from localStorage as permanent URLs.
export const STORE_CACHE_TTL_MS = 12 * 60 * 1000;

export interface CachedStoreData {
  vehicles: Vehicle[];
  positions: Position[];
  employees: Employee[];
  tasks: Task[];
  checkSheets: CheckSheet[];
  timestamp: number;
}

export function getStoredCache(): CachedStoreData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed.timestamp !== 'number' ||
      Date.now() - parsed.timestamp > STORE_CACHE_TTL_MS
    ) {
      localStorage.removeItem(STORE_CACHE_KEY);
      return null;
    }
    if (Array.isArray(parsed.vehicles) && parsed.vehicles.length > 0) {
      return parsed;
    }
  } catch {}
  return null;
}

export function persistStoreCache(data: {
  vehicles: Vehicle[];
  positions: Position[];
  employees: Employee[];
  tasks: Task[];
  checkSheets: CheckSheet[];
}) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      STORE_CACHE_KEY,
      JSON.stringify({
        ...data,
        timestamp: Date.now(),
      })
    );
  } catch {}
}

export function clearStoreCache() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORE_CACHE_KEY);
  } catch {}
}

export const initializeFromSupabase = () => initializeStore();

export async function initializeStore(): Promise<void> {
  const token = getAuthToken();
  if (!token) {
    console.log('[STORE] initializeStore: Chưa có token xác thực, bỏ qua nạp dữ liệu ban đầu.');
    useStore.setState({ isLoading: false, isInitialized: false });
    return;
  }

  const hasCache = useStore.getState().isInitialized && useStore.getState().vehicles.length > 0;
  if (!hasCache) {
    useStore.setState({ isLoading: true, initError: null, errorModules: [] });
  }

  // 1. Tải các Module Cốt lõi trước (Core Modules) — ưu tiên hiển thị ngay danh sách xe
  const coreModules = [
    { name: 'vehicles', promise: vehicleService.getVehicles() },
    { name: 'positions', promise: positionService.getPositions() },
    { name: 'employees', promise: usersService.getEmployees() },
    { name: 'tasks', promise: taskService.getTasks() },
    { name: 'checkSheets', promise: checksheetService.getCheckSheets() },
  ];

  const coreResults = await Promise.allSettled(coreModules.map((m) => m.promise));

  const failedModules: string[] = [];
  const values: Record<string, any> = {};

  coreResults.forEach((res, index) => {
    const mod = coreModules[index].name;
    if (res.status === 'fulfilled') {
      values[mod] = res.value;
    } else {
      failedModules.push(mod);
      console.error(`[STORE] Lỗi khi tải module ${mod}:`, res.reason);
    }
  });

  if (failedModules.length > 0 && !hasCache) {
    const errorMsg = `Không thể tải dữ liệu cốt lõi từ máy chủ: ${failedModules.join(', ')}`;
    console.error(`[STORE] ${errorMsg}`);
    useStore.setState({
      isLoading: false,
      isInitialized: false,
      initError: errorMsg,
      errorModules: failedModules,
    });
    return;
  }

  const vehicles = (values.vehicles as Vehicle[]) || useStore.getState().vehicles || [];
  const positions = (values.positions as Position[]) || useStore.getState().positions || [];
  const employees = (values.employees as Employee[]) || useStore.getState().employees || [];
  const tasks = (values.tasks as Task[]) || useStore.getState().tasks || [];
  const checkSheets = (values.checkSheets as CheckSheet[]) || useStore.getState().checkSheets || [];

  const mappedVehicles = vehicles.map((v) => {
    const record = v as unknown as Record<string, unknown>;
    return {
      ...v,
      createdAt: v.createdAt ?? (record.created_at as string) ?? todayISO(),
      updatedAt: v.updatedAt ?? (record.updated_at as string) ?? todayISO(),
    };
  });

  const mappedEmployees: Employee[] = employees.map((u) => ({
    id: u.id,
    name: u.name,
    phone: u.phone ?? undefined,
    isAdmin: u.isAdmin,
    disabled: u.disabled ?? false,
  }));

  useStore.setState({
    vehicles: mappedVehicles,
    positions,
    employees: mappedEmployees,
    tasks,
    checkSheets,
    isInitialized: true,
    isLoading: false,
    initError: null,
    errorModules: failedModules,
  });

  persistStoreCache({
    vehicles: mappedVehicles,
    positions,
    employees: mappedEmployees,
    tasks,
    checkSheets,
  });

  console.log(`[STORE] Đã nạp thành công Core: ${mappedVehicles.length} xe, ${positions.length} vị trí, ${tasks.length} nhiệm vụ, ${checkSheets.length} phiếu checksheet, ${mappedEmployees.length} nhân viên.`);

  // 2. Tải các Module Phụ (Secondary Modules) ngầm ở nền — KHÔNG khóa giao diện
  Promise.allSettled([
    attendanceService.getAttendanceEntries(),
    moveLogService.getMoveLogs(),
  ]).then(([attRes, moveRes]) => {
    const attendance = attRes.status === 'fulfilled' ? (attRes.value as AttendanceEntry[]) : [];
    const moveLogs = moveRes.status === 'fulfilled' ? (moveRes.value as MoveLog[]) : [];
    useStore.setState((s) => ({
      attendance: attendance.length > 0 ? attendance : s.attendance,
      moveLogs: moveLogs.length > 0 ? moveLogs : s.moveLogs,
    }));
  }).catch((err) => {
    console.warn('[STORE] Module phụ tải ngầm gặp lỗi (không ảnh hưởng vận hành):', err);
  });

  useStore.getState().loadTemplates();
  return;
}

interface StoreState {
  vehicles: Vehicle[]
  positions: Position[]
  tasks: Task[]
  employees: Employee[]
  moveLogs: MoveLog[]
  checkSheets: CheckSheet[]
  attendance: AttendanceEntry[]
  notifications: Notification[]
  settings: Settings
  taskActivityLogs: TaskActivityLogEntry[]
  vehicleTimelines: Record<string, TimelineItem[]>
  currentEmployeeId: string
  isInitialized: boolean
  isLoading: boolean
  initError: string | null
  errorModules: string[]
  templates: TaskTemplate[]

  addVehicle: (v: Partial<Vehicle>) => Promise<Vehicle>
  updateVehicle: (id: string, patch: Partial<Vehicle>) => Promise<boolean>
  setVehicleImages: (id: string, images: string[], thumbnails?: Record<string, string>) => void
  deleteVehicle: (id: string) => Promise<void>
  moveVehicle: (id: string, toPositionId: string) => Promise<void>
  loadVehicleTimeline: (vehicleId: string) => Promise<void>

  addTask: (t: Partial<Task>) => Promise<void>
  updateTask: (id: string, patch: Partial<Task>) => Promise<boolean>
  completeTaskWithChecksheet: (id: string) => Promise<boolean>
  completePreparationStep: (vehicleId: string, key: PreparationKey) => Promise<void>
  deleteTask: (id: string) => Promise<void>
  toggleTaskChecklistItem: (taskId: string, itemId: string) => Promise<void>
  addTaskActivity: (taskId: string, action: string, employeeId?: string | null) => Promise<void>
  generateTasksFromSheet: (sheet: CheckSheet, vehiclePlate: string) => Promise<void>
  applyTemplate: (templateId: string, vehicleId: string) => Promise<void>

  updateEmployee: (id: string, patch: Partial<Employee>) => Promise<void>
  setCurrentEmployee: (id: string) => void

  addPosition: (name: string) => Promise<void>
  updatePosition: (id: string, patch: Partial<Position>) => Promise<void>
  deletePosition: (id: string) => Promise<void>
  reorderPositions: (orderedIds: string[]) => Promise<void>

  addCheckSheet: (c: Omit<CheckSheet, 'id' | 'createdAt'>) => Promise<void>
  updateCheckSheet: (id: string, patch: Partial<CheckSheet>) => Promise<void>

  checkIn: (employeeId: string) => Promise<void>
  checkOut: (employeeId: string) => Promise<void>
  updateAttendanceEntry: (id: string, patch: Partial<AttendanceEntry>) => Promise<void>

  addNotification: (n: Omit<Notification, 'id' | 'read' | 'createdAt'>) => Promise<void>
  markNotificationRead: (id: string) => Promise<void>
  markAllNotificationsRead: () => Promise<void>

  updateSettings: (patch: Partial<Settings>) => void

  // Template actions
  loadTemplates: () => void
  createTemplate: (data: Omit<TaskTemplate, 'id' | 'usageCount' | 'createdAt' | 'updatedAt'>) => void
  updateTemplate: (id: string, patch: Partial<Omit<TaskTemplate, 'id' | 'createdAt'>>) => void
  deleteTemplate: (id: string) => void
  duplicateTemplate: (id: string) => void
  toggleTemplateFavorite: (id: string) => void

  upsertVehicleFromRealtime: (row: Record<string, unknown>) => void
  upsertTaskFromRealtime: (row: Record<string, unknown>) => void
  upsertPositionFromRealtime: (row: Record<string, unknown>) => void
  upsertMoveLogFromRealtime: (row: Record<string, unknown>) => void
  upsertTaskActivityFromRealtime: (row: Record<string, unknown>) => void
  upsertNotificationFromRealtime: (n: Record<string, unknown>) => void
}

export const useStore = create<StoreState>()(
  (set, get) => {
    const initialCache = getStoredCache();
    return {
    vehicles: initialCache?.vehicles ?? [],
    positions: initialCache?.positions ?? [],
    tasks: initialCache?.tasks ?? [],
    employees: initialCache?.employees ?? [],
    moveLogs: [],
    checkSheets: initialCache?.checkSheets ?? [],
    attendance: [],
    notifications: [],
    settings: defaultSettings,
    taskActivityLogs: [],
    vehicleTimelines: {},
    currentEmployeeId: '',
    isInitialized: initialCache ? true : false,
    isLoading: false,
    initError: null,
    errorModules: [],
    templates: [],

    addVehicle: async (v) => {
      const created = await vehicleService.createVehicle({
        plate: v.plate || '',
        model: v.model || '',
        brand: v.brand,
        year: v.year,
        fuelType: v.fuelType,
        displacement: v.displacement,
        mileage: v.mileage,
        color: v.color,
        costPrice: v.costPrice,
        sellPrice: v.sellPrice,
        status: v.status || 'available',
        positionId: v.positionId ?? '00000000-0000-0000-0000-000000000001',
        assigneeId: v.assigneeId ?? null,
        note: v.note || '',
        images: [],
        documents: [],
      })
      set((s) => ({ vehicles: [created, ...s.vehicles] }))
      const empName = get().employees.find((e) => e.id === get().currentEmployeeId)?.name || ''
      const n = vehicleAdded(created.id, created.model, created.plate, empName)
      // vehicleAdded notification removed — not critical for operations
      return created
    },

    updateVehicle: async (id, patch) => {
      const before = get().vehicles.find((v) => v.id === id)
      const beforeImages = before?.images ?? []
      const beforeDocs = before?.documents ?? []

      const { images, documents, ...vehiclePatch } = patch as typeof patch & { images?: string[]; documents?: string[] }

      if (images !== undefined) {
        set((s) => ({ vehicles: s.vehicles.map((v) => (v.id === id ? { ...v, images } : v)) }))

        try {
          const oldSet = new Set(beforeImages)
          const newUrls = images.filter((url) => !oldSet.has(url))
          let sortOrder = beforeImages.length
          for (const dataUrl of newUrls) {
            if (dataUrl.startsWith('data:')) {
              const base64 = dataUrl.split(',')[1]
              if (!base64) {
                console.warn('\u23E9 [STORE] Skip image upload: missing base64 payload', dataUrl)
                continue
              }
              const binary = atob(base64)
              const bytes = new Uint8Array(binary.length)
              for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
              const blob = new Blob([bytes], { type: dataUrl.match(/:([^;]+)/)?.[1] ?? 'image/jpeg' })
              const file = new File([blob], 'image.jpg', { type: blob.type })
              const uploaded = await storageService.uploadVehicleImage(id, file)
              try {
                const thumbUrl = getThumbnailForUrl(uploaded.url)
                await vehicleMediaService.addVehicleImage(id, uploaded.path, 'vehicle-images', uploaded.url, file.size, file.type, sortOrder++, thumbUrl)
              } catch (dbErr) {
                await storageService.deleteVehicleImage(uploaded.url)
                throw dbErr
              }
              continue
            }

            const publicMatch = dataUrl.match(/\/storage\/v[12]\/object\/public\/([^/]+)\/(.+)$/)
            if (!publicMatch) {
              console.warn('\u23E9 [STORE] Skip image metadata insert: unsupported URL format', dataUrl)
              continue
            }
            const bucket = publicMatch[1]
            const path = publicMatch[2]
            const thumbUrl = getThumbnailForUrl(dataUrl)
            await vehicleMediaService.addVehicleImage(id, path, bucket, dataUrl, undefined, undefined, sortOrder++, thumbUrl)
          }

          const newSet = new Set(images)
          const toRemove = beforeImages.filter((url) => !newSet.has(url))
          if (toRemove.length > 0) {
            // Single fetch for all removals (was N+1 — one query per removed URL)
            const existingImages = await vehicleMediaService.getVehicleImages(id)
            for (const url of toRemove) {
              const match = existingImages.find((img) => img.url === url)
              if (match) {
                await vehicleMediaService.deleteVehicleImage(match.id, match.path)
              }
            }
          }

          // Persist the NEW display order so F5/reload keeps the same order.
          // Reordering or setting a cover image only changes the array order —
          // without this, sort_order in DB stays stale and images revert.
          if (images.length > 0 && images.length === beforeImages.length) {
            try {
              const dbImages = await vehicleMediaService.getVehicleImages(id)
              for (let i = 0; i < images.length; i++) {
                const row = dbImages.find((img) => img.url === images[i])
                if (row) await vehicleMediaService.updateVehicleImageOrder(row.id, i)
              }
            } catch (orderErr) {
              console.error('🔴 [STORE] Failed to persist image order:', orderErr)
            }
          }
        } catch (err) {
          console.error('\uD83D\uDD34 [STORE] Failed to sync vehicle images:', err)
          set((s) => ({ vehicles: s.vehicles.map((v) => (v.id === id ? { ...v, images: beforeImages } : v)) }))
        }
      }

      if (documents !== undefined) {
        set((s) => ({ vehicles: s.vehicles.map((v) => (v.id === id ? { ...v, documents } : v)) }))

        try {
          const oldSet = new Set(beforeDocs)
          const newUrls = documents.filter((url) => !oldSet.has(url))
          let sortOrder = beforeDocs.length
          for (const dataUrl of newUrls) {
            if (dataUrl.startsWith('data:')) {
              const base64 = dataUrl.split(',')[1]
              if (!base64) {
                console.warn('\u23E9 [STORE] Skip document upload: missing base64 payload', dataUrl)
                continue
              }
              const binary = atob(base64)
              const bytes = new Uint8Array(binary.length)
              for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
              const blob = new Blob([bytes], { type: dataUrl.match(/:([^;]+)/)?.[1] ?? 'application/pdf' })
              const file = new File([blob], 'document', { type: blob.type })
              const uploaded = await storageService.uploadVehicleDocument(id, file)
              try {
                await vehicleMediaService.addVehicleDocument(id, uploaded.path, 'vehicle-documents', uploaded.url, undefined, file.size, file.type, sortOrder++)
              } catch (dbErr) {
                await storageService.deleteVehicleDocument(uploaded.url)
                throw dbErr
              }
              continue
            }

            const publicMatch = dataUrl.match(/\/storage\/v[12]\/object\/public\/([^/]+)\/(.+)$/)
            if (!publicMatch) {
              console.warn('\u23E9 [STORE] Skip document metadata insert: unsupported URL format', dataUrl)
              continue
            }
            const bucket = publicMatch[1]
            const path = publicMatch[2]
            await vehicleMediaService.addVehicleDocument(id, path, bucket, dataUrl, undefined, undefined, undefined, sortOrder++)
          }

          const newSet = new Set(documents)
          const toRemove = beforeDocs.filter((url) => !newSet.has(url))
          for (const url of toRemove) {
            const existingDocs = await vehicleMediaService.getVehicleDocuments(id)
            const match = existingDocs.find((doc) => doc.url === url)
            if (match) {
              await vehicleMediaService.deleteVehicleDocument(match.id, match.path)
            }
          }
        } catch (err) {
          console.error('\uD83D\uDD34 [STORE] Failed to sync vehicle documents:', err)
          set((s) => ({ vehicles: s.vehicles.map((v) => (v.id === id ? { ...v, documents: beforeDocs } : v)) }))
        }
      }

      if (vehiclePatch.options !== undefined) {
        vehiclePatch.optionsChecked = isVehicleOptionsChecked({ options: vehiclePatch.options })
      }

      if (Object.keys(vehiclePatch).length > 0) {
        set((s) => ({
          vehicles: s.vehicles.map((v) => (v.id === id ? { ...v, ...vehiclePatch, updatedAt: todayISO() } : v)),
        }))

        try {
          await vehicleService.updateVehicle(id, vehiclePatch)
          if (vehiclePatch.status === 'deposited' && before?.status !== 'deposited') {
            const pendingAutoTasks = get().tasks.filter(
              (t) => t.vehicleId === id && t.status === 'todo' && Boolean(t.ruleId),
            )
            for (const t of pendingAutoTasks) {
              const target = getRuleClassification(t.ruleId!, { isDeposited: true })
              if (t.deferred || t.priority !== target.priority) {
                get().updateTask(t.id, { priority: target.priority, deferred: target.deferred })
              }
            }
          }
          get().loadVehicleTimeline(id)
          return true
        } catch (err) {
          if (before) set((s) => ({ vehicles: s.vehicles.map((v) => (v.id === id ? before : v)) }))
          console.error('\uD83D\uDD34 [STORE] Failed to update vehicle:', err)
          const e = err as { code?: string; message?: string }
          const dupPlate = e?.code === '23505' || /duplicate key|already exists/i.test(e?.message ?? '')
          get().addNotification({
            type: 'error',
            title: 'Lỗi lưu xe',
            body:
              dupPlate && vehiclePatch.plate
                ? `Biển số "${vehiclePatch.plate}" đã thuộc về xe khác. Dữ liệu hiện tại được giữ nguyên.`
                : 'Không thể cập nhật xe. Vui lòng thử lại.',
          })
          return false
        }
      }

      const after = get().vehicles.find((v) => v.id === id)
      if (patch.status && before && patch.status !== before.status) {
        const labels: Record<string, string> = { available: 'Chưa bán', deposited: 'Đã cọc', sold: 'Đã bán' }
        get().addNotification({ type: 'vehicle_status', title: 'Xe đổi trạng thái', body: `${after?.model} (${after?.plate}) chuyển sang "${labels[patch.status]}"` })

        // Telegram: notify on vehicle sold or ready status changes
        if (patch.status === 'sold') {
          // Keep tasks intact. The Tasks Kanban places incomplete tasks for
          // sold vehicles in its dedicated "Xe đã bán" column.
          dispatchVehicleSold(after!).catch((err) => {
            console.error('[STORE] Telegram dispatchVehicleSold failed:', err)
          })
        } else if (patch.status === 'available' && before.status !== 'available') {
          dispatchVehicleReady(after!).catch((err) => {
            console.error('[STORE] Telegram dispatchVehicleReady failed:', err)
          })
        }
      }
      return true
    },

    setVehicleImages: (id, images, thumbnails) => {
      set((s) => {
        const idx = s.vehicles.findIndex((v) => v.id === id)
        if (idx < 0) return {}
        const current = s.vehicles[idx]
        // No-op guard: identical content must keep identical references,
        // so subscribing lists (VehicleList/PriceList/...) don't re-render.
        const sameImages =
          current.images.length === images.length &&
          current.images.every((u, i) => u === images[i])
        const thumbEntries = thumbnails ? Object.entries(thumbnails) : []
        const needsThumb = thumbEntries.some(([u, t]) => current.thumbnails?.[u] !== t)
        if (sameImages && !needsThumb) return {}
        const next = [...s.vehicles]
        const v: Vehicle = { ...current, images }
        if (needsThumb) v.thumbnails = { ...current.thumbnails, ...thumbnails }
        next[idx] = v
        return { vehicles: next }
      })
    },

    deleteVehicle: async (id) => {
      // 1. Kiểm tra quyền Admin
      await vehicleService.assertCanDeleteVehicle()

      const before = get().vehicles.find((v) => v.id === id)
      if (!before) {
        throw new Error('Không tìm thấy xe để xóa.')
      }

      try {
        // 2. Gọi Backend API CASCADE DELETE (xóa triệt để Neon DB + Cloudflare R2)
        const response = await vehicleService.deleteVehicle(id)

        // 3. Cập nhật state Zustand: Xóa xe cùng toàn bộ tasks, checksheets, moveLogs thuộc xe
        set((s) => {
          const nextVehicles = s.vehicles.filter((v) => v.id !== id)
          const nextTasks = s.tasks.filter((t) => t.vehicleId !== id)
          const nextCheckSheets = s.checkSheets.filter((c) => c.vehicleId !== id)
          const nextMoveLogs = s.moveLogs.filter((m) => m.vehicleId !== id)

          const nextTimelines = { ...s.vehicleTimelines }
          delete nextTimelines[id]

          // 4. Đồng bộ hóa tức thì LocalStorage cache vtauto_store_cache_v2
          persistStoreCache({
            vehicles: nextVehicles,
            positions: s.positions,
            employees: s.employees,
            tasks: nextTasks,
            checkSheets: nextCheckSheets,
          })

          return {
            vehicles: nextVehicles,
            tasks: nextTasks,
            checkSheets: nextCheckSheets,
            moveLogs: nextMoveLogs,
            vehicleTimelines: nextTimelines,
          }
        })

        // 5. Thông báo Toast thành công
        get().addNotification({
          type: 'success',
          title: 'Đã xóa xe thành công',
          body: response?.message || `Đã xóa vĩnh viễn xe ${before.plate} cùng toàn bộ dữ liệu lịch sử và media liên quan.`,
        })
      } catch (err: any) {
        console.error('🔴 [STORE] Failed to cascade delete vehicle:', err)
        get().addNotification({
          type: 'error',
          title: 'Lỗi xóa xe',
          body: err?.message || 'Không thể xóa xe. Vui lòng kiểm tra lại.',
        })
        throw err
      }
    },

    moveVehicle: async (id, toPositionId) => {
      const vehicle = get().vehicles.find((v) => v.id === id)
      if (!vehicle) return
      const fromPositionId = vehicle.positionId ?? null
      if (fromPositionId === toPositionId) return

      const log: MoveLog = { id: uid('log'), vehicleId: id, fromPositionId, toPositionId, employeeId: get().currentEmployeeId, createdAt: todayISO() }

      set((s) => ({
        vehicles: s.vehicles.map((v) => (v.id === id ? { ...v, positionId: toPositionId, updatedAt: todayISO() } : v)),
        moveLogs: [log, ...s.moveLogs],
      }))

      try {
        await vehicleService.moveVehicle(id, toPositionId)
        await moveLogService.createMoveLog({
          vehicleId: id,
          fromPositionId,
          toPositionId,
          employeeId: get().currentEmployeeId,
        })
        get().loadVehicleTimeline(id)
      } catch (err) {
        set((s) => ({
          vehicles: s.vehicles.map((v) => (v.id === id ? vehicle : v)),
          moveLogs: s.moveLogs.filter((l) => l.id !== log.id),
        }))
        console.error('\uD83D\uDD34 [STORE] Failed to move vehicle:', err)
        get().addNotification({ type: 'error', title: 'Lỗi', body: 'Không thể di chuyển xe. Vui lòng thử lại.' })
      }
    },

    loadVehicleTimeline: async (vehicleId) => {
      const timeline = await timelineService.getVehicleTimeline(vehicleId)
      set((s) => ({
        vehicleTimelines: {
          ...s.vehicleTimelines,
          [vehicleId]: timeline,
        },
      }))
    },

    addTask: async (t) => {
      const task: Task = {
        id: uid('task'),
        title: t.title || '',
        description: t.description || '',
        checklist: t.checklist || [],
        priority: t.priority || 'low',
        status: t.status || 'todo',
        assigneeId: t.assigneeId ?? null,
        vehicleId: t.vehicleId ?? null,
        vehicleModelSnapshot: t.vehicleModelSnapshot ?? (t.vehicleId ? get().vehicles.find((v) => v.id === t.vehicleId)?.model : null),
        vehiclePlateSnapshot: t.vehiclePlateSnapshot ?? (t.vehicleId ? get().vehicles.find((v) => v.id === t.vehicleId)?.plate : null),
        soldHandled: t.soldHandled ?? false,
        dueDate: t.dueDate ?? null,
        dueTime: t.dueTime ?? null,
        source: 'manual',
        createdAt: todayISO(),
      }

      set((s) => ({ tasks: [task, ...s.tasks] }))

      try {
        const created = await taskService.createTask(task)
        set((s) => ({
          tasks: s.tasks.map((t) => (t.id === task.id ? created : t)),
        }))
      } catch (err) {
        console.error('\uD83D\uDD34 [STORE] Failed to create task:', err)
        get().addNotification({ type: 'error', title: 'Lỗi', body: 'Không thể tạo nhiệm vụ. Vui lòng thử lại.' })
      }

      const emp = get().employees.find((e) => e.id === get().currentEmployeeId)
    },

    updateTask: async (id, patch) => {
      const stateBefore = get()
      const taskBefore = stateBefore.tasks.find((t) => t.id === id)
      const vehicleId = taskBefore?.vehicleId

      // Auto-assign current user when dragging to "Đang làm" if no assignee
      if (patch.status === 'doing' && taskBefore && !taskBefore.assigneeId) {
        const empId = get().currentEmployeeId
        if (empId) {
          patch = { ...patch, assigneeId: empId }
        }
      }

      set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }))

      const prevStatus = vehicleId
        ? getVehicleWorkflowStatus(
            stateBefore.vehicles.find((v) => v.id === vehicleId)!,
            stateBefore.tasks.filter((t) => t.vehicleId === vehicleId),
            stateBefore.checkSheets.filter((s2) => s2.vehicleId === vehicleId)
          )
        : null

      try {
        await taskService.updateTask(id, patch)
      } catch (err) {
        // Roll back the optimistic task change; callers can safely retry.
        set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? taskBefore! : t)) }))
        console.error('\uD83D\uDD34 [STORE] Failed to update task:', err)
        return false
      }

      // Auto-sync CheckSheet when a rule_engine task is moved to Done
      const updatedTask = get().tasks.find((t) => t.id === id)
      if (updatedTask?.vehicleId && patch.status !== undefined && patch.status !== taskBefore?.status &&
          (updatedTask.ruleId === 'in_engine_wash' || updatedTask.ruleId === 'in_window_tint')) {
        const sheet = get().checkSheets.filter((c) => c.vehicleId === updatedTask.vehicleId && c.type === 'in')
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
        if (sheet) {
          const prepPatch: Partial<CheckSheet> = updatedTask.ruleId === 'in_engine_wash'
            ? (sheet.needsEngineWash === 'yes' ? { engineWashStatus: updatedTask.status === 'done' ? 'washed' : 'not_washed' } : {})
            : (sheet.needsWindowTint && (updatedTask.status === 'done' || taskBefore?.status === 'done')
              ? { needsWindowTint: updatedTask.status === 'done' ? 'no' : 'yes' } : {})
          set((s) => ({ checkSheets: s.checkSheets.map((c) => c.id === sheet.id ? { ...c, ...prepPatch } : c) }))
        }
      }
      if (updatedTask?.ruleId === 'song_nung_draft' && updatedTask.vehicleId && patch.status !== undefined && patch.status !== taskBefore?.status) {
        const sheets = get().checkSheets
          .filter((s) => s.vehicleId === updatedTask.vehicleId && s.type === 'in')
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        const sheet = sheets[0]
        if (sheet) {
          if (updatedTask.status === 'done' && sheet.songNungResultStatus === 'draft') {
            set((s) => ({
              checkSheets: s.checkSheets.map((c) =>
                c.id === sheet.id ? { ...c, songNungResultStatus: 'printed' } : c
              ),
            }))
          } else if (updatedTask.status !== 'done' && taskBefore?.status === 'done' && sheet.songNungResultStatus === 'printed') {
            const restoredLocation = sheet.songNungLocation ?? inferSongNungLocationFromTitle(updatedTask.title)
            set((s) => ({
              checkSheets: s.checkSheets.map((c) =>
                c.id === sheet.id
                  ? { ...c, songNungResultStatus: 'draft', songNungLocation: restoredLocation }
                  : c
              ),
            }))
          }
        }
      }
      if (updatedTask?.ruleId && !['in_engine_wash', 'in_window_tint'].includes(updatedTask.ruleId) && patch.status === 'done' && taskBefore?.status !== 'done') {
        const sheetType = updatedTask.ruleId.startsWith('out_') ? 'out' : 'in'
        const sheets = get().checkSheets
          .filter((s) => s.vehicleId === updatedTask.vehicleId && s.type === sheetType)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        const sheet = sheets[0]
        if (sheet) {
          const sheetPatch = getAutoSyncPatch(updatedTask.ruleId, sheet)
          if (sheetPatch) {
            set((s) => ({
              checkSheets: s.checkSheets.map((c) => (c.id === sheet!.id ? { ...c, ...sheetPatch } : c)),
            }))
            try {
              await checksheetService.updateCheckSheet(sheet.id, sheetPatch)
              // Re-run rule engine so the next task in the chain is generated
              // (e.g. song_nung_needed Done \u2192 draft \u2192 song_nung_draft triggers)
              const updatedSheet = get().checkSheets.find((s) => s.id === sheet.id)
              const vehicleForRules = updatedSheet?.vehicleId
                ? get().vehicles.find((v) => v.id === updatedSheet.vehicleId)
                : undefined
              if (updatedSheet && vehicleForRules) {
                await get().generateTasksFromSheet(updatedSheet, vehicleForRules.plate)
              }
            } catch (err) {
              console.error('\uD83D\uDD34 [STORE] Failed to auto-sync check sheet:', err)
            }
          }
        }
      }

      const emp = get().employees.find((e) => e.id === get().currentEmployeeId)
      const task = get().tasks.find((t) => t.id === id)
      if (task) {
        get().addTaskActivity(id, `${emp?.name || 'Ai \u0111\u00f3'} \u0111\u00e3 c\u1eadp nh\u1eadt nhi\u1ec7m v\u1ee5`, get().currentEmployeeId)
      }

      // Record workflow status change if it changed
      if (vehicleId && prevStatus !== null) {
        const stateAfter = get()
        const nextStatus = getVehicleWorkflowStatus(
          stateAfter.vehicles.find((v) => v.id === vehicleId)!,
          stateAfter.tasks.filter((t) => t.vehicleId === vehicleId),
          stateAfter.checkSheets.filter((s2) => s2.vehicleId === vehicleId)
        )
        if (nextStatus !== prevStatus) {
          const newEntry: TimelineItem = {
            id: uid('wf'),
            time: todayISO(),
            type: 'vehicle_workflow_changed',
            title: 'Cập nhật tiến độ',
            description: `Tình trạng: ${WORKFLOW_STATUS_LABEL[nextStatus]}`,
            vehicleId,
          }
          set((s) => ({
            vehicleTimelines: {
              ...s.vehicleTimelines,
              [vehicleId]: [newEntry, ...(s.vehicleTimelines[vehicleId] ?? [])],
            },
          }))
          try {
            await vehicleWorkflowService.addVehicleWorkflowLog(vehicleId, nextStatus, stateAfter.currentEmployeeId)
          } catch (logErr) {
            console.error('\uD83D\uDD34 [STORE] Failed to record workflow log:', logErr)
          }

          // Telegram: notify on workflow status change
          const changedVehicle = stateAfter.vehicles.find((v) => v.id === vehicleId)
          if (changedVehicle) {
            dispatchWorkflowChanged(changedVehicle, prevStatus!, nextStatus, emp?.name).catch((err) => {
              console.error('[STORE] Telegram dispatchWorkflowChanged failed:', err)
            })
          }
        }
      }
      return true
    },

    completePreparationStep: async (vehicleId, key) => {
      const vehicle = get().vehicles.find(v => v.id === vehicleId)
      if (!vehicle) throw new Error('Không tìm thấy xe.')
      if (preparationCompletingVehicles.has(vehicleId)) return
      preparationCompletingVehicles.add(vehicleId)
      const refreshTasks = async () => {
        const tasks = await taskService.getTasks({ vehicleId })
        set(s => ({ tasks: [...s.tasks.filter(t => t.vehicleId !== vehicleId), ...tasks] }))
        return tasks
      }
      const refreshInput = async () => {
        const sheets = await checksheetService.getCheckSheetsByVehicle(vehicleId)
        set(s => ({ checkSheets: [...s.checkSheets.filter(c => c.vehicleId !== vehicleId), ...sheets] }))
        return sheets.filter(c => c.type === 'in').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
      }
      try {
        await runPreparationCompletion(vehicle, key, {
          getTasks: refreshTasks,
          getInput: refreshInput,
          ensureInput: async () => {
            const { sheet } = await checksheetService.getOrCreateCheckSheet(vehicleId, 'in', { checkerId: get().currentEmployeeId })
            set(s => ({ checkSheets: [...s.checkSheets.filter(c => c.id !== sheet.id), sheet] }))
            return sheet
          },
          markWashed: async sheet => {
            await get().updateCheckSheet(sheet.id, { needsEngineWash: 'yes', engineWashStatus: 'washed' })
          },
          markSongNungPrinted: async sheet => {
            // Preserve printed history; before final confirmation, apply the existing wash routing rule.
            const location = sheet.songNungResultStatus === 'printed' ? sheet.songNungLocation : getRequiredSongNungLocation(sheet.needsEngineWash, sheet.engineWashLocation) ?? sheet.songNungLocation
            await get().updateCheckSheet(sheet.id, { songNungResultStatus: 'printed', ...(location ? { songNungLocation: location } : {}) })
          },
          finishTask: task => get().updateTask(task.id, { status: 'done', deferred: false }),
          createDoneTask: async step => {
            // Read the latest task list again before inserting, to avoid duplicate
            // manual completion records after a retry or concurrent staff update.
            const fresh = await refreshTasks()
            const existing = fresh.find(t => isPreparationTask(t, step) && t.status !== 'done') ?? fresh.find(t => isPreparationTask(t, step))
            if (existing) return existing
            const created = await taskService.createTask({
              title: PREPARATION_TASK_TITLES[step],
              description: 'Xác nhận hoàn thành từ Quy trình',
              checklist: [],
              priority: 'low',
              status: 'done',
              vehicleId,
              assigneeId: get().currentEmployeeId || null,
              vehicleModelSnapshot: vehicle.model,
              vehiclePlateSnapshot: vehicle.plate,
              ruleId: step === 'engineWash' ? 'in_engine_wash' : step === 'songNung' ? 'song_nung_draft' : null,
              source: step === 'engineWash' || step === 'songNung' ? 'rule_engine' : 'manual',
              deferred: false,
            })
            set(s => ({ tasks: [created, ...s.tasks.filter(t => t.id !== created.id)] }))
            return created
          },
        })
      } catch (error) {
        console.error('[STORE] Không thể hoàn thành công đoạn:', error)
        // Recover the actual persisted state after a partial failure.
        await Promise.allSettled([refreshTasks(), refreshInput()])
        throw error
      } finally {
        preparationCompletingVehicles.delete(vehicleId)
      }
    },

    completeTaskWithChecksheet: async (id) => {
      const task = get().tasks.find((t) => t.id === id)
      if (!task || task.status === 'done' || !task.vehicleId || !task.ruleId) return false
      const sheetType = task.ruleId.startsWith('out_') ? 'out' : 'in'
      const sheet = get().checkSheets
        .filter((s) => s.vehicleId === task.vehicleId && s.type === sheetType)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
      if (!sheet) return false
      const sheetPatch = getAutoSyncPatch(task.ruleId, sheet)
      if (!sheetPatch) return false

      // Persist CheckSheet first, so a task cannot become done while its
      // linked inspection field failed to save.
      try {
        await checksheetService.updateCheckSheet(sheet.id, sheetPatch)
        set((s) => ({ checkSheets: s.checkSheets.map((c) => (c.id === sheet.id ? { ...c, ...sheetPatch } : c)) }))
        const taskOk = await get().updateTask(id, { status: 'done', deferred: false })
        if (!taskOk) throw new Error('Không thể hoàn thành nhiệm vụ')
        return true
      } catch (err) {
        // Restore the changed CheckSheet field when task completion fails.
        const rollback: Partial<CheckSheet> = {}
        for (const key of Object.keys(sheetPatch) as (keyof CheckSheet)[]) {
          ;(rollback as any)[key] = (sheet as any)[key]
        }
        try {
          await checksheetService.updateCheckSheet(sheet.id, rollback)
          set((s) => ({ checkSheets: s.checkSheets.map((c) => (c.id === sheet.id ? { ...c, ...rollback } : c)) }))
        } catch (rollbackErr) {
          console.error('[STORE] Failed to rollback CheckSheet completion:', rollbackErr)
        }
        get().addNotification({ type: 'error', title: 'Không thể hoàn thành nhiệm vụ', body: 'CheckSheet hoặc nhiệm vụ chưa được hoàn thành. Vui lòng thử lại.' })
        console.error('[STORE] completeTaskWithChecksheet failed:', err)
        return false
      }
    },

    deleteTask: async (id) => {
      set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }))
      try {
        await taskService.deleteTask(id)
      } catch (err) {
        console.error('\uD83D\uDD34 [STORE] Failed to delete task:', err)
      }
    },

    toggleTaskChecklistItem: async (taskId, itemId) => {
      const task = get().tasks.find((t) => t.id === taskId)
      const item = task?.checklist.find((i) => i.id === itemId)
      set((s) => ({
        tasks: s.tasks.map((t) =>
          t.id !== taskId
            ? t
            : { ...t, checklist: (t.checklist || []).map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)) }
        ),
      }))

      const updated = get().tasks.find((t) => t.id === taskId)
      if (updated) {
        try {
          await taskService.updateTask(taskId, { checklist: updated.checklist })
        } catch (err) {
          console.error('\uD83D\uDD34 [STORE] Failed to update checklist:', err)
        }
      }

      const emp = get().employees.find((e) => e.id === get().currentEmployeeId)
      get().addTaskActivity(taskId, `${emp?.name || 'Ai \u0111\u00f3'} ${item && !item.done ? 'ho\u00e0n th\u00e0nh' : 'b\u1ecf ho\u00e0n th\u00e0nh'} "${item?.text}"`, get().currentEmployeeId)

      if (updated && updated.checklist.every((i) => i.done)) {
        const tv = get().vehicles.find((ve) => ve.id === updated.vehicleId)
        if (tv) {
          const empNm = get().employees.find((e) => e.id === get().currentEmployeeId)?.name || ''
          const nn = taskCompleted(tv.id, tv.model, tv.plate, updated.title, updated.id, empNm)
          get().addNotification(nn)
        }
      }
    },

    addTaskActivity: async (taskId, action, employeeId) => {
      const entry = { id: uid('act'), taskId, action, employeeId: employeeId || get().currentEmployeeId, createdAt: todayISO() }
      set((s) => ({ taskActivityLogs: [entry, ...s.taskActivityLogs] }))
      try {
        await taskService.addTaskActivity(taskId, action, employeeId)
      } catch (err) {
        console.error('\uD83D\uDD34 [STORE] Failed to add task activity:', err)
      }
    },

    generateTasksFromSheet: async (sheet, vehiclePlate) => {
      if (!sheet.vehicleId) return
      return enqueueTaskGeneration(sheet.vehicleId, async () => {
      const stateBefore = get()
      const vehicleId = sheet.vehicleId
      const genVehicle = vehicleId ? stateBefore.vehicles.find((v) => v.id === vehicleId) : undefined
      const generated = generateTasks(sheet, vehiclePlate, {
        isDeposited: genVehicle?.status === 'deposited',
      })

      // Sold vehicles keep historical tasks but must not receive new ones
      // from checksheet/rule evaluation.
      if (genVehicle?.status === 'sold') return

      // Capture workflow status before changes
      const prevStatus = vehicleId
        ? getVehicleWorkflowStatus(
            stateBefore.vehicles.find((v) => v.id === vehicleId)!,
            stateBefore.tasks.filter((t) => t.vehicleId === vehicleId),
            stateBefore.checkSheets.filter((s2) => s2.vehicleId === vehicleId)
          )
        : null

      const existingTasks = get().tasks.filter((t) => t.vehicleId === sheet.vehicleId)
      const existingByRuleId = new Map(existingTasks.map((t) => [t.ruleId, t]))


      // These two rules are transactionally reconciled by the checksheet API.
      const serverManaged = new Set(['in_engine_wash', 'in_window_tint'])
      const keepRuleIds = new Set(generated.map((g) => g.ruleId))

      const isPrintedSongNung = sheet.type === 'in' && sheet.songNungResultStatus === 'printed'
      for (const existing of existingTasks) {
        if (!existing.ruleId || serverManaged.has(existing.ruleId)) continue
        if (!keepRuleIds.has(existing.ruleId)) {
          // Don't delete completed tasks — keep them visible in Done
          if (existing.status === 'done') continue
          if (isPrintedSongNung && (existing.ruleId === 'song_nung_draft' || existing.ruleId === 'song_nung_needed')) {
            continue
          }
          get().deleteTask(existing.id)
        }
      }

      if (isPrintedSongNung) {
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.vehicleId === sheet.vehicleId &&
            (t.ruleId === 'song_nung_draft' || t.ruleId === 'song_nung_needed') &&
            t.status !== 'done'
              ? { ...t, status: 'done', deferred: false }
              : t
          ),
        }))
      }

      for (const gen of generated) {
        if (serverManaged.has(gen.ruleId)) continue
        // Re-check existence RIGHT BEFORE creating — handles race condition
        // where a concurrent generateTasksFromSheet call may have already
        // created a task for this ruleId after we built existingByRuleId above.
        let match = existingByRuleId.get(gen.ruleId)
        if (!match) {
          // Re-check with latest Zustand state (handles overlapping calls)
          match = get().tasks.find((t) => t.vehicleId === sheet.vehicleId && t.ruleId === gen.ruleId)
        }

        // Closed-loop rules (có silent-sync Checksheet): task DONE thuộc chu kỳ
        // lỗi cũ. Rule fire lại nghĩa là lỗi MỚI (user vừa đổi lại về lỗi)
        // → tạo task MỚI thay vì mở lại task đã hoàn thành.
        // Rule không có sync map giữ hành vi cũ (không duplicate).
        if (match && match.status === 'done' && getAutoSyncPatch(gen.ruleId, sheet) !== null) {
          match = undefined
        }

        if (!match) {
          try {
            const created = await taskService.createTask({
              title: gen.title,
              description: gen.description,
              checklist: gen.checklist,
              priority: gen.priority,
              status: gen.status,
              deferred: gen.deferred,
              vehicleId: gen.vehicleId,
              vehicleModelSnapshot: genVehicle?.model ?? null,
              vehiclePlateSnapshot: genVehicle?.plate ?? vehiclePlate,
              soldHandled: false,
              assigneeId: null,
              dueDate: null,
              dueTime: null,
              ruleId: gen.ruleId,
              source: gen.source,
            })
            set((s) => ({ tasks: [created, ...s.tasks] }))
            // Notification disabled
          } catch (err) {
            console.error(`  \uD83D\uDD34 [STORE] CREATE TASK FAILED: "${gen.title}"`, err)
          }
          continue
        }

        if (match.ruleId === 'in_engine_wash') {
          if (match.title !== gen.title) {
            get().updateTask(match.id, { title: gen.title })
          }
          continue
        }

        if (match.ruleId === 'song_nung_draft') {
          const patchSongNung: Partial<Task> = {}
          if (match.title !== gen.title) patchSongNung.title = gen.title
          if (match.description !== gen.description) patchSongNung.description = gen.description
          if (match.status === 'todo') {
            if (match.deferred) patchSongNung.deferred = false
            if (match.priority !== 'high') patchSongNung.priority = 'high'
          }
          if (Object.keys(patchSongNung).length > 0) {
            get().updateTask(match.id, patchSongNung)
          }
          continue
        }

        // Preserve doing/done tasks and manual assignments/priorities; only sync title
        // (and escalate deposited todo tasks if still deferred/lower priority).
        const patchMatch: Partial<Task> = {}
        if (match.title !== gen.title) patchMatch.title = gen.title
        if (match.status === 'todo' && genVehicle?.status === 'deposited') {
          if (match.deferred) patchMatch.deferred = false
          const rank: Record<string, number> = { low: 0, medium: 1, high: 2, urgent: 3 }
          if ((rank[match.priority] ?? 0) < (rank[gen.priority] ?? 0)) {
            patchMatch.priority = gen.priority
          }
        }
        if (Object.keys(patchMatch).length > 0) {
          get().updateTask(match.id, patchMatch)
        }

        const activeTexts = gen.checklist.map((item) => item.text)
        const updatedChecklist = match.checklist
          .map((item) => {
            if (item.done) return item
            if (activeTexts.includes(item.text)) return item
            return null
          })
          .filter(Boolean) as Task['checklist']

        const existingTexts = new Set(updatedChecklist.map((item) => item.text))
        const newChecklistItems = gen.checklist.filter((item) => !existingTexts.has(item.text))

        if (newChecklistItems.length > 0 || updatedChecklist.length !== match.checklist.length) {
          get().updateTask(match.id, { checklist: [...updatedChecklist, ...newChecklistItems.map((item) => ({ id: uid('chk'), text: item.text, done: false }))] })
        }
      }

      // Record workflow status change after all tasks are generated
      if (vehicleId && prevStatus !== null) {
        const stateAfter = get()
        const nextStatus = getVehicleWorkflowStatus(
          stateAfter.vehicles.find((v) => v.id === vehicleId)!,
          stateAfter.tasks.filter((t) => t.vehicleId === vehicleId),
          stateAfter.checkSheets.filter((s2) => s2.vehicleId === vehicleId)
        )
        if (nextStatus !== prevStatus) {
          const newEntry: TimelineItem = {
            id: uid('wf'),
            time: todayISO(),
            type: 'vehicle_workflow_changed',
            title: 'Cập nhật tiến độ',
            description: `Tình trạng: ${WORKFLOW_STATUS_LABEL[nextStatus]}`,
            vehicleId,
          }
          set((s) => ({
            vehicleTimelines: {
              ...s.vehicleTimelines,
              [vehicleId]: [newEntry, ...(s.vehicleTimelines[vehicleId] ?? [])],
            },
          }))
          try {
            await vehicleWorkflowService.addVehicleWorkflowLog(vehicleId, nextStatus, stateAfter.currentEmployeeId)
          } catch (logErr) {
            console.error('\uD83D\uDD34 [STORE] Failed to record workflow log:', logErr)
          }
        }
      }
      })
    },

    updateEmployee: async (id, patch) => {
      set((s) => ({ employees: s.employees.map((e) => (e.id === id ? { ...e, ...patch } : e)) }))
      try {
        await usersService.updateEmployee(id, patch)
      } catch (err) {
        console.error('\uD83D\uDD34 [STORE] Failed to update employee:', err)
      }
      if (patch.isAdmin !== undefined) {
        const emp = get().employees.find((e) => e.id === id)
        get().addNotification({ type: 'system', title: 'Thay \u0111\u1ed5i quy\u1ec1n Admin', body: `T\u00e0i kho\u1ea3n "${emp?.name}" \u0111\u00e3 ${patch.isAdmin ? ' \u0111\u01b0\u1ee3c c\u1ea5p quy\u1ec1n Admin' : ' b\u1ecb g\u1ee1 quy\u1ec1n Admin'}` })
      }
    },

    setCurrentEmployee: (id) => set({ currentEmployeeId: id }),

    addPosition: async (name) => {
      const pos: Position = { id: uid('pos'), name, order: get().positions.length }
      set((s) => ({ positions: [...s.positions, pos] }))
      try {
        const created = await positionService.createPosition(name)
        set((s) => ({
          positions: s.positions.map((p) => (p.id === pos.id ? { ...p, id: created.id } : p)),
        }))
      } catch (err) {
        console.error('\uD83D\uDD34 [STORE] Failed to create position:', err)
      }
    },

    updatePosition: async (id, patch) => {
      set((s) => ({ positions: s.positions.map((p) => (p.id === id ? { ...p, ...patch } : p)) }))
      try {
        await positionService.updatePosition(id, patch)
      } catch (err) {
        console.error('\uD83D\uDD34 [STORE] Failed to update position:', err)
      }
    },

    deletePosition: async (id) => {
      const vehiclesAtPosition = get().vehicles.filter((v) => v.positionId === id)
      if (vehiclesAtPosition.length > 0) {
        alert(`Kh\u00f4ng th\u1ec3 xo\u00e1: c\u00f2n ${vehiclesAtPosition.length} xe t\u1ea1i v\u1ecb tr\u00ed n\u00e0y.`)
        return
      }
      set((s) => ({ positions: s.positions.filter((p) => p.id !== id) }))
      try {
        await positionService.deletePosition(id)
      } catch (err) {
        console.error('\uD83D\uDD34 [STORE] Failed to delete position:', err)
      }
    },

    reorderPositions: async (orderedIds) => {
      const currentPositions = get().positions
      const positionMap = new Map(currentPositions.map((p) => [p.id, p]))
      const reordered = orderedIds
        .map((id, index) => {
          const pos = positionMap.get(id)
          return pos ? { ...pos, order: index } : null
        })
        .filter((p): p is NonNullable<typeof p> => p !== null)

      set({ positions: reordered })

      try {
        await positionService.reorderPositions(reordered.map((p) => ({ id: p.id, sort_order: p.order })))
      } catch (err) {
        console.error('\uD83D\uDD34 [STORE] Failed to reorder positions:', err)
      }
    },

    addCheckSheet: async (c) => {
      const sheet: CheckSheet = { ...c, id: uid('chk'), createdAt: todayISO() }
      set((s) => ({ checkSheets: [sheet, ...s.checkSheets] }))
      try {
        const created = await checksheetService.createCheckSheet(sheet)
        set((s) => ({
          checkSheets: s.checkSheets.map((cs) => (cs.id === sheet.id ? created : cs)),
        }))

        // Record workflow status change in timeline
        if (c.vehicleId) {
          const state = get()
          const vehicle = state.vehicles.find((v) => v.id === c.vehicleId)
          const vehicleTasks = state.tasks.filter((t) => t.vehicleId === c.vehicleId)
          const vehicleSheets = state.checkSheets.filter((s2) => s2.vehicleId === c.vehicleId)
          const newStatus = getVehicleWorkflowStatus(vehicle!, vehicleTasks, vehicleSheets)
          const timeline = state.vehicleTimelines[c.vehicleId] ?? []
          const prevStatus = timeline[0]?.description?.startsWith('Tình trạng:')
            ? (timeline[0].description.replace('Tình trạng: ', '') as ReturnType<typeof getVehicleWorkflowStatus>)
            : null
          if (prevStatus !== newStatus) {
            const newEntry: TimelineItem = {
              id: uid('wf'),
              time: todayISO(),
              type: 'vehicle_workflow_changed',
              title: 'Cập nhật tiến độ',
              description: `Tình trạng: ${WORKFLOW_STATUS_LABEL[newStatus]}`,
              vehicleId: c.vehicleId,
            }
            set((s) => ({
              vehicleTimelines: {
                ...s.vehicleTimelines,
                [c.vehicleId!]: [newEntry, ...(s.vehicleTimelines[c.vehicleId!] ?? [])],
              },
            }))
            try {
              await vehicleWorkflowService.addVehicleWorkflowLog(c.vehicleId!, newStatus, state.currentEmployeeId)
            } catch (logErr) {
              console.error('\uD83D\uDD34 [STORE] Failed to record workflow log:', logErr)
            }
          }
        }
      } catch (err) {
        console.error('\uD83D\uDD34 [STORE] Failed to create checkSheet:', err)
      }
    },

    updateCheckSheet: async (id, patch) => {
      const prev = get().checkSheets.find((c) => c.id === id)
      set((s) => ({
        checkSheets: s.checkSheets.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }))
      try {
        const updated = await checksheetService.updateCheckSheet(id, patch)
        set((s) => ({
          checkSheets: s.checkSheets.map((c) => (c.id === id ? updated : c)),
        }))
        // Refresh server-reconciled prep tasks before client rules run; keep other vehicles untouched.
        if (updated.type === 'in' && updated.vehicleId) {
          try {
            const refreshed = await taskService.getTasks({ vehicleId: updated.vehicleId })
            set((s) => ({ tasks: [...s.tasks.filter((t) => t.vehicleId !== updated.vehicleId), ...refreshed] }))
          } catch (err) {
            console.error('[STORE] Could not refresh preparation tasks:', err)
          }
        }
        // Auto-generate tasks from updated checksheet using rule engine
        const vehicle = get().vehicles.find((v) => v.id === updated.vehicleId)
        if (vehicle && vehicle.status !== 'sold') {
          await get().generateTasksFromSheet(updated, vehicle.plate)
        }
      } catch (err) {
        // Revert optimistic update
        if (prev) set((s) => ({ checkSheets: s.checkSheets.map((c) => (c.id === id ? prev : c)) }))
        console.error('\uD83D\uDD34 [STORE] Failed to update checkSheet:', JSON.stringify({ message: (err as any)?.message, details: (err as any)?.details, hint: (err as any)?.hint, code: (err as any)?.code, status: (err as any)?.status }, null, 2))
        throw err
      }
    },

    checkIn: async (employeeId) => {
      if (!employeeId) return
      const dateStr = new Date().toISOString().slice(0, 10)
      const timeStr = new Date().toTimeString().slice(0, 5)

      set((s) => {
        const existing = s.attendance.find((a) => a.employeeId === employeeId && a.date === dateStr)
        if (existing) {
          return {
            attendance: s.attendance.map((a) =>
              a.id === existing.id ? { ...a, checkIn: a.checkIn || timeStr } : a
            ),
          }
        }
        const entry: AttendanceEntry = { id: uid('att'), employeeId, date: dateStr, checkIn: timeStr, checkOut: null }
        return { attendance: [entry, ...s.attendance] }
      })

      try {
        await attendanceService.checkIn(employeeId)
      } catch (err) {
        console.error('\uD83D\uDD34 [STORE] Failed to check in:', err)
      }
    },

    checkOut: async (employeeId) => {
      if (!employeeId) return
      const dateStr = new Date().toISOString().slice(0, 10)
      const timeStr = new Date().toTimeString().slice(0, 5)

      set((s) => {
        const existing = s.attendance.find((a) => a.employeeId === employeeId && a.date === dateStr)
        if (existing) {
          return {
            attendance: s.attendance.map((a) =>
              a.id === existing.id ? { ...a, checkOut: timeStr } : a
            ),
          }
        }
        const entry: AttendanceEntry = { id: uid('att'), employeeId, date: dateStr, checkIn: null, checkOut: timeStr }
        return { attendance: [entry, ...s.attendance] }
      })

      try {
        await attendanceService.checkOut(employeeId)
      } catch (err) {
        console.error('\uD83D\uDD34 [STORE] Failed to check out:', err)
      }
    },

    updateAttendanceEntry: async (id, patch) => {
      set((s) => ({ attendance: s.attendance.map((a) => (a.id === id ? { ...a, ...patch } : a)) }))

      const entry = get().attendance.find((a) => a.id === id)
      if (entry) {
        try {
          await attendanceService.updateAttendanceEntry(id, patch)
        } catch (err) {
          console.error('\uD83D\uDD34 [STORE] Failed to update attendance:', err)
        }
        const emp = get().employees.find((e) => e.id === entry.employeeId)
        get().addNotification({ type: 'attendance_edited', title: 'Ch\u1ea5m c\u00f4ng \u0111\u01b0\u1ee3c ch\u1ec9nh s\u1eeda', body: `Admin v\u1eeba s\u1eeda gi\u1edd c\u1ee7a ${emp?.name} ng\u00e0y ${entry.date}` })
      }
    },

    addNotification: async (n) => {
      // Validate payload shape — không che lỗi gốc bằng log khó hiểu
      const type = n.type ?? 'system'
      const title = typeof n.title === 'string' && n.title.trim() ? n.title : 'Thông báo'
      const body = typeof n.body === 'string' ? n.body : ''
      // Guard: block notifications with empty task names
      if (n.data?.taskName && !n.data.taskName.trim()) {
        console.warn("⚠️ [STORE] Blocked notification with empty task name:", type)
        return
      }
      const notif: Notification = { type, title, body, data: n.data, id: uid('notif'), read: false, createdAt: todayISO() }
      set((s) => ({ notifications: [notif, ...s.notifications] }))
    },

    markNotificationRead: async (id) => {
      set((s) => ({ notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) }))
      try {
      } catch (err) {
      }
    },

    markAllNotificationsRead: async () => {
      set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) }))
      try {
      } catch (err) {
      }
    },

    updateSettings: (patch) => {
      set((s) => ({ settings: { ...s.settings, ...patch } }))
    },

    upsertVehicleFromRealtime(row) {
      const fuelTypeRaw = row.fuel_type as string | undefined
      const fuelTypeVal = vehicleService.fuelTypeFromDb(fuelTypeRaw)
      const statusRaw = row.status as string | undefined
      const statusVal = statusRaw as Vehicle['status']
      const v = {
        id: row.id as string,
        plate: (row.plate as string) || '',
        model: (row.model as string) || '',
        brand: (row.brand as string) ?? undefined,
        year: (row.year as number) ?? undefined,
        fuelType: fuelTypeVal,
        displacement: (row.displacement as string) ?? undefined,
        mileage: (row.mileage as string) ?? undefined,
        color: (row.color as string) ?? undefined,
        costPrice: (row.cost_price as number) ?? 0,
        sellPrice: (row.sell_price as number) ?? 0,
        status: statusVal,
        positionId: (row.position_id as string) ?? null,
        assigneeId: (row.assignee_id as string) ?? null,
        note: (row.note as string) ?? undefined,
        // images and documents are not in the vehicles table payload —
        // preserve existing ones to avoid losing data on realtime updates
        images: [] as string[],
        documents: [] as string[],
        createdAt: (row.created_at as string) ?? new Date().toISOString(),
        updatedAt: (row.updated_at as string) ?? new Date().toISOString(),
        soldDate: (row.sold_date as string) ?? undefined,
        yardPosition: (row.yard_position as string) ?? undefined,
        imagesDeletedAt: (row.images_deleted_at as string) ?? undefined,
        songNungExpiryDate: (row.song_nung_expiry_date as string) ?? undefined,
        registrationExpiryDate: (row.registration_expiry_date as string) ?? undefined,
        isPublic: Boolean(row.is_public),
        isComingSoon: Boolean(row.is_coming_soon),
        publicSortOrder: (row.public_sort_order as number) ?? null,
        options: (row.options as string[]) ?? undefined,
        optionsChecked: isVehicleOptionsChecked({ options: row.options as string[] | undefined }),
      }
      set((s) => {
        const idx = s.vehicles.findIndex((x) => x.id === v.id)
        if (idx >= 0) {
          const next = [...s.vehicles]
          // Preserve existing images, documents, and thumbnails
          next[idx] = { ...next[idx], ...v, images: next[idx].images, documents: next[idx].documents, thumbnails: next[idx].thumbnails }
          return { vehicles: next }
        }
        return { vehicles: [v, ...s.vehicles] }
      })
    },

    upsertTaskFromRealtime(row) {
      const checklist = (row.checklist ?? []) as Task['checklist']
      const priorityRaw = row.priority as string | undefined
      const statusRaw = row.status as string | undefined
      const t: Task = {
        id: row.id as string,
        title: row.title as string,
        description: (row.description as string | undefined),
        checklist,
        priority: priorityRaw as Task['priority'],
        status: statusRaw as Task['status'],
        assigneeId: (row.assignee_id as string) ?? null,
        vehicleId: (row.vehicle_id as string) ?? null,
        dueDate: (row.due_date as string) ?? null,
        dueTime: (row.due_time as string) ?? null,
        ruleId: (row.rule_id as string) ?? null,
        source: (row.source as Task['source']) ?? undefined,
        deferred: Boolean(row.deferred),
        soldHandled: Boolean(row.sold_handled),
        vehicleModelSnapshot: (row.vehicle_model_snapshot as string) || undefined,
        vehiclePlateSnapshot: (row.vehicle_plate_snapshot as string) || undefined,
        createdAt: row.created_at as string,
      }
      set((s) => {
        const idx = s.tasks.findIndex((x) => x.id === t.id)
        if (idx >= 0) {
          const next = [...s.tasks]
          next[idx] = { ...next[idx], ...t }
          return { tasks: next }
        }
        return { tasks: [t, ...s.tasks] }
      })
    },

    upsertPositionFromRealtime(row) {
      const p: Position = {
        id: row.id as string,
        name: row.name as string,
        order: (row.sort_order as number) ?? 0,
      }
      set((s) => {
        const idx = s.positions.findIndex((x) => x.id === p.id)
        if (idx >= 0) {
          const next = [...s.positions]
          next[idx] = { ...next[idx], ...p }
          return { positions: next }
        }
        return { positions: [...s.positions, p] }
      })
    },

    upsertMoveLogFromRealtime(row) {
      const m: MoveLog = {
        id: row.id as string,
        vehicleId: row.vehicle_id as string,
        fromPositionId: (row.from_position_id as string) ?? null,
        toPositionId: row.to_position_id as string,
        employeeId: (row.user_id as string) ?? null,
        createdAt: row.created_at as string,
      }
      set((s) => {
        const exists = s.moveLogs.some((x) => x.id === m.id)
        const vehicles = [...s.vehicles]
        const vehicleIdx = vehicles.findIndex((x) => x.id === m.vehicleId)
        if (vehicleIdx >= 0) {
          vehicles[vehicleIdx] = { ...vehicles[vehicleIdx], positionId: m.toPositionId }
        }
        return {
          moveLogs: exists ? s.moveLogs : [m, ...s.moveLogs],
          vehicles,
        }
      })
    },

    upsertTaskActivityFromRealtime(row) {
      const a: TaskActivityLogEntry = {
        id: row.id as string,
        taskId: row.task_id as string,
        action: row.action as string,
        employeeId: (row.user_id as string) ?? null,
        createdAt: row.created_at as string,
      }
      set((s) => {
        const exists = s.taskActivityLogs.some((x) => x.id === a.id)
        return { taskActivityLogs: exists ? s.taskActivityLogs : [a, ...s.taskActivityLogs] }
      })
    },

    upsertNotificationFromRealtime(row) {
      const n: Notification = {
        id: row.id as string,
        type: row.type as Notification['type'],
        title: row.title as string,
        body: row.body as string,
        read: Boolean(row.read),
        createdAt: row.created_at as string,
        data: (row.data as Notification['data']) ?? undefined,
      }
      set((s) => {
        const idx = s.notifications.findIndex((x) => x.id === n.id)
        if (idx >= 0) {
          const next = [...s.notifications]
          next[idx] = { ...next[idx], ...n }
          return { notifications: next }
        }
        return { notifications: [n, ...s.notifications] }
      })
    },

    // ====== TEMPLATE ACTIONS ======

    loadTemplates() {
      const templates = templateService.getTemplates()
      set({ templates })
    },

    createTemplate(data) {
      const created = templateService.createTemplate(data)
      set((s) => ({ templates: [...s.templates, created] }))
    },

    updateTemplate(id, patch) {
      const updated = templateService.updateTemplate(id, patch)
      if (!updated) return
      set((s) => ({ templates: s.templates.map((t) => (t.id === id ? updated : t)) }))
    },

    deleteTemplate(id) {
      templateService.deleteTemplate(id)
      set((s) => ({ templates: s.templates.filter((t) => t.id !== id) }))
    },

    duplicateTemplate(id) {
      const copy = templateService.duplicateTemplate(id)
      if (!copy) return
      set((s) => ({ templates: [...s.templates, copy] }))
    },

    toggleTemplateFavorite(id) {
      const updated = templateService.toggleFavorite(id)
      if (!updated) return
      set((s) => ({ templates: s.templates.map((t) => (t.id === id ? updated : t)) }))
    },

    async applyTemplate(templateId, vehicleId) {
      const templates = get().templates
      const template = templates.find((t) => t.id === templateId)
      if (!template) return

      // Increment usage count optimistically
      templateService.incrementUsage(templateId)
      set((s) => ({
        templates: s.templates.map((t) =>
          t.id === templateId ? { ...t, usageCount: t.usageCount + 1 } : t
        ),
      }))

      // Generate tasks from template
      const newTasks = templateService.applyTemplateToVehicle(template, vehicleId)
      const vehicle = get().vehicles.find((v) => v.id === vehicleId)
      const existingTasks = get().tasks.filter((t) => t.vehicleId === vehicleId)

      // Merge: for tasks with same ruleId, merge checklist items (add new items, preserve done state)
      const createPromises: Promise<unknown>[] = []
      for (const newTask of newTasks) {
        const existing = existingTasks.find((et) => et.ruleId === newTask.ruleId)
        if (existing) {
          const existingTexts = new Set(existing.checklist.map((i) => i.text))
          const newItems = newTask.checklist.filter((i) => !existingTexts.has(i.text))
          if (newItems.length > 0) {
            get().updateTask(existing.id, { checklist: [...existing.checklist, ...newItems] })
          }
          continue
        }

        // Create brand new task
        const p = taskService.createTask(newTask).then((created) => {
          set((s) => ({ tasks: [created, ...s.tasks] }))
        })
        createPromises.push(p)
      }

      await Promise.all(createPromises)
      get().addNotification({
        type: 'task_created',
        title: 'Mẫu công việc',
        body: `Đã áp dụng "${template.name}" cho xe ${vehicle?.plate || ''}`,
      })
    },
  }
})

export function emptyExteriorCheck() {
  return emptyExterior()
}
