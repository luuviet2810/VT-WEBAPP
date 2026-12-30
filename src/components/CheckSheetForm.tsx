// ====== CHECKSHEET FORM COMPONENT ======

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2, XCircle, Minus, StickyNote, Wrench, Plus, Minus as MinusIcon,
  X, ListChecks, Camera, ImagePlus, Trash2, Eye, Loader2
} from 'lucide-react'
import { useStore } from '../store/useStore'
import * as checksheetService from '../services/checksheet.service'
import * as storageService from '../services/storage.service'
import { EMPTY_CHECK_SHEET } from '../services/checksheet.service'
import {
  CheckOutCheck,
  CheckOutItem,
  CheckOutStatus,
  CheckSheet,
  ConSeongnyeongItem,
  ConSeongnyeongStatus,
  DauMayItem,
  DauMayStatus,
  DashcamState,
  DieuHoaItem,
  DieuHoaStatus,
  EXTERIOR_SPOTS,
  ExteriorCheck,
  ExteriorCondition,
  ExteriorSpotKey,
  FuelLevel,
  HipassState,
  InteriorCheck,
  InteriorCondition,
  InputEquipmentStatus,
  NuocLamMatItem,
  NuocLamMatStatus,
  ScreenState,
  SensorState,
  SuoiGheItem,
  SuoiGheStatus,
  TireInflatedStatus,
  CabinAirFilterStatus,
  EngineOilLevelStatus,
  EngineAirFilterStatus,
  Vehicle,
  CameraState,
} from '../types'
import { CollapsibleCard, SegButton, WheelPicker, BatteryCheck } from './ui'
import { getEngineWashAnswer, getRequiredSongNungLocation } from '../utils/preparationRules'
import { emptyExteriorCheck } from '../store/useStore'
import { uid } from '../utils/format'
import { classifyStatus } from '../utils/statusClassification'
import { getInputBatteryStatus } from '../utils/batteryStatus'

const DEBOUNCE_MS = 500

// ====== CONSTANTS ======


const INTERIOR_OPTIONS: { value: InteriorCondition; label: string }[] = [
  { value: 'good', label: 'Sạch' },
  { value: 'dirty', label: 'Bẩn' },
  { value: 'torn', label: 'Rách' },
]

const EXTERIOR_OPTIONS: { value: ExteriorCondition; label: string }[] = [
  { value: 'good', label: 'Tốt' },
  { value: 'polish', label: 'Chỉ cần đánh bóng' },
  { value: 'dent', label: 'Móp' },
  { value: 'discolor', label: 'Đổi màu' },
  { value: 'touchup', label: 'Lấy sơn tự vá' },
]

const OUT_STATUS_OPTIONS: { value: CheckOutStatus; label: string }[] = [
  { value: 'ok', label: 'OK' },
  { value: 'error', label: 'Lỗi' },
  { value: 'none', label: 'Không có' },
]

// Còn Song nưng options
const CON_SEONGNYEONG_OPTIONS: { value: ConSeongnyeongStatus; label: string }[] = [
  { value: 'con', label: 'Còn' },
  { value: 'can_repair', label: 'Cần song nưng lại' },
]

// Dầu máy options
const DAU_MAY_OPTIONS: { value: DauMayStatus; label: string }[] = [
  { value: 'replacing', label: 'Đang đi thay' },
  { value: 'good', label: 'Còn tốt' },
  { value: 'empty', label: 'Hết dầu rồi' },
]

// Nước làm mát options
const NUOC_LAM_MAT_OPTIONS: { value: NuocLamMatStatus; label: string }[] = [
  { value: 'replacing', label: 'Đang đi thay' },
  { value: 'good', label: 'Còn tốt' },
  { value: 'empty', label: 'Hết' },
]

// Điều hòa options
const DIEU_HOA_OPTIONS: { value: DieuHoaStatus; label: string }[] = [
  { value: 'good', label: 'Tốt' },
  { value: 'need_gas', label: 'Cần đổ ga' },
]
const INPUT_DIEU_HOA_OPTIONS = [...DIEU_HOA_OPTIONS, { value: 'not_checked', label: 'Chưa check' }]

// Sưởi ghế options
const SUOI_GHE_OPTIONS: { value: SuoiGheStatus; label: string }[] = [
  { value: 'good', label: 'Tốt' },
  { value: 'broken', label: 'Hỏng nút' },
  { value: 'none', label: 'Không có' },
]

// Bơm lốp chưa? options — 'not_yet' được classifyStatus coi là lỗi ('bad')
const TIRE_INFLATED_OPTIONS: { value: TireInflatedStatus; label: string }[] = [
  { value: 'ok', label: 'OK' },
  { value: 'not_yet', label: 'Chưa' },
]

// Kiểm tra lọc gió trong — 'dirty' tạo task "Thay lọc gió trong"
const CABIN_AIR_FILTER_OPTIONS: { value: CabinAirFilterStatus; label: string }[] = [
  { value: 'clean', label: 'Sạch' },
  { value: 'replaced', label: 'Đã thay' },
  { value: 'dirty', label: 'Bẩn' },
  { value: 'not_checked', label: 'Chưa check' },
]

// Kiểm tra dầu máy — 'needs_topup' tạo task "Thiếu dầu máy" (priority high)
const ENGINE_OIL_LEVEL_OPTIONS: { value: EngineOilLevelStatus; label: string }[] = [
  { value: 'sufficient', label: 'Đủ' },
  { value: 'between_marks', label: 'Giữa vạch' },
  { value: 'needs_topup', label: 'Thiếu (cần đổ thêm)' },
  { value: 'not_checked', label: 'Chưa check' },
]

// Kiểm tra lọc gió dầu máy — chỉ lưu, không tạo task
const ENGINE_AIR_FILTER_OPTIONS: { value: EngineAirFilterStatus; label: string }[] = [
  { value: 'clean', label: 'Sạch' },
  { value: 'dirty', label: 'Bẩn' },
  { value: 'not_checked', label: 'Chưa check' },
]

// 4 hạng mục thiết bị đầu vào — 'error' tạo task, done sync về 'ok'
const EQUIPMENT_INPUT_OPTIONS: { value: CheckOutStatus; label: string }[] = [
  { value: 'ok', label: 'OK' },
  { value: 'error', label: 'Lỗi' },
  { value: 'none', label: 'Không có' },
]

// 3 hạng mục thiết bị đầu vào (Đèn, Motor gương, Cửa sổ) — đổi 'Không có' thành 'Chưa check'
const EQUIPMENT_INPUT_UNCHECKED_OPTIONS: { value: InputEquipmentStatus; label: string }[] = [
  { value: 'ok', label: 'OK' },
  { value: 'error', label: 'Lỗi' },
  { value: 'not_checked', label: 'Chưa check' },
]

// 12 hạng mục kiểm tra đầu ra - chỉ các item generic (OK/Lỗi/Không có)
const OUT_CHECK_ITEMS: { key: keyof CheckOutCheck; label: string }[] = [
  { key: 'camHanhTrinh', label: 'Cam hành trình' },
  { key: 'manHinhBluetooth', label: 'Màn hình, Bluetooth' },
  { key: 'cameraLui', label: 'Camera lùi' },
  { key: 'denPhaCot', label: 'Đèn (Pha, Cốt, Cảnh báo, Phanh)' },
  { key: 'motorGuongNutBam', label: 'Motor Gương, Nút bấm' },
  { key: 'cuaSo', label: 'Cửa sổ' },
  { key: 'gheChinhDien', label: 'Ghế chỉnh điện' },
]

// ====== HELPERS ======

// (empty helpers removed — centralized EMPTY_CHECK_SHEET in service layer)

// ====== NUMBER PICKER COMPONENT ======

function NumberPicker({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
}) {
  const increment = () => onChange(Math.min(max, value + 1))
  const decrement = () => onChange(Math.max(min, value - 1))

  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-slate-600">{label}:</span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={decrement}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50"
          disabled={value <= min}
        >
          <MinusIcon size={14} />
        </button>
        <input
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(Math.max(min, Math.min(max, parseInt(e.target.value) || 0)))}
          className="input w-16 text-center"
        />
        <button
          type="button"
          onClick={increment}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50"
          disabled={value >= max}
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  )
}

// ====== MAIN COMPONENT ======

export default function CheckSheetForm({
  vehicle,
  type,
  onCancel,
  onSaved,
}: {
  vehicle: Vehicle
  type: 'in' | 'out'
  onCancel: () => void
  onSaved: () => void
}) {
  const addTask = useStore((s) => s.addTask)
  const updateTask = useStore((s) => s.updateTask)
  const tasks = useStore((s) => s.tasks)
  const employees = useStore((s) => s.employees)
  const currentEmployeeId = useStore((s) => s.currentEmployeeId)
  const addCheckSheet = useStore((s) => s.addCheckSheet)
  const updateCheckSheet = useStore((s) => s.updateCheckSheet)
  const addNotification = useStore((s) => s.addNotification)
  const checkSheets = useStore((s) => s.checkSheets)

  // Guard: prevent auto-save during initial data population
  const initRef = useRef(false)

  // ====== STATE — initialized from existing sheet or defaults ======
  const [sheetId, setSheetId] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
const [showTaskSummary, setShowTaskSummary] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [checkerId, setCheckerId] = useState(currentEmployeeId)
  const [checkDate, setCheckDate] = useState(new Date().toISOString().slice(0, 10))
  const FUEL_LEVEL_ITEMS = [
    { label: 'Báo vàng', value: 'empty' as FuelLevel },
    { label: 'Trên vạch đỏ', value: 'quarter' as FuelLevel },
    { label: '1 vạch to', value: 'quarter' as FuelLevel },
    { label: '2 vạch to (Nửa bình)', value: 'half' as FuelLevel },
    { label: '3 vạch to', value: 'full' as FuelLevel },
    { label: '4 vạch to (Đầy bình)', value: 'full' as FuelLevel },
  ]
  // Dùng index để đảm bảo single-select, không bị trùng value
  const [fuelLevelIdx, setFuelLevelIdx] = useState(-1)
  const fuelLevel = fuelLevelIdx >= 0 ? FUEL_LEVEL_ITEMS[fuelLevelIdx].value : undefined
  const [screen, setScreen] = useState<ScreenState | undefined>(undefined)
  const [rearCamera, setRearCamera] = useState<CameraState | undefined>(undefined)
  const [hipass, setHipass] = useState<HipassState | undefined>(undefined)
  const [rearSensor, setRearSensor] = useState<SensorState | undefined>(undefined)
  const [dashcam, setDashcam] = useState<DashcamState | undefined>(undefined)
  const [interior, setInterior] = useState<InteriorCheck>(EMPTY_CHECK_SHEET.interior)
  const [exterior, setExterior] = useState<ExteriorCheck>(emptyExteriorCheck())
  const [exteriorPhotos, setExteriorPhotos] = useState<Record<string, Array<{ key: string; downloadUrl: string }>>>({})
  const [uploadingSpot, setUploadingSpot] = useState<string | null>(null)
  const [spotUploadProgress, setSpotUploadProgress] = useState<{ spotKey: string; current: number; total: number } | null>(null)
  const [spotUploadError, setSpotUploadError] = useState<{ spotKey: string; message: string } | null>(null)
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string; title: string } | null>(null)

  // ====== STATE ĐẦU RA ======
  const [outCheck, setOutCheck] = useState<CheckOutCheck>(EMPTY_CHECK_SHEET.outCheck)
  const [outNotes, setOutNotes] = useState('')

  // ====== BATTERY STATE (Đầu vào) ======
  const [inputAcquySOH, setInputAcquySOH] = useState<number | undefined>(undefined)
  const [inputAcquySOC, setInputAcquySOC] = useState<number | undefined>(undefined)
  const [inputAcquyPickerOpen, setInputAcquyPickerOpen] = useState<'soh' | 'soc' | null>(null)

  // ====== TIRE STATE (Đầu vào) ======
  const [inputTireState, setInputTireState] = useState<CheckOutItem>({ status: '' as CheckOutStatus })

  // ====== BƠM LỐP CHƯA? — Đầu vào & Đầu ra lưu độc lập ======
  const [inputTireInflated, setInputTireInflated] = useState<TireInflatedStatus | undefined>(undefined)
  const [outputTireInflated, setOutputTireInflated] = useState<TireInflatedStatus | undefined>(undefined)

  // ====== LỌC GIÓ TRONG / DẦU MÁY / LỌC GIÓ DẦU MÁY (Đầu vào) ======
  const [cabinAirFilter, setCabinAirFilter] = useState<CabinAirFilterStatus | undefined>(undefined)
  const [engineOilLevel, setEngineOilLevel] = useState<EngineOilLevelStatus | undefined>(undefined)
  const [engineAirFilter, setEngineAirFilter] = useState<EngineAirFilterStatus | undefined>(undefined)
  const [inputDenPhaCot, setInputDenPhaCot] = useState<InputEquipmentStatus | undefined>(undefined)
  const [inputMotorGuongNutBam, setInputMotorGuongNutBam] = useState<InputEquipmentStatus | undefined>(undefined)
  const [inputCuaSo, setInputCuaSo] = useState<InputEquipmentStatus | undefined>(undefined)
  const [inputGheChinhDien, setInputGheChinhDien] = useState<InputEquipmentStatus | undefined>(undefined)

  // ====== ĐIỀU HÒA & SƯỞI GHẾ STATE (Đầu vào) ======
  const [inputDieuHoa, setInputDieuHoa] = useState<DieuHoaItem>({ status: '' as DieuHoaStatus })
  const [inputSuoiGhe, setInputSuoiGhe] = useState<SuoiGheItem>({ status: '' as SuoiGheStatus })

  // ====== MEMO ĐẦU VÀO ======
  const [inputNotes, setInputNotes] = useState('')

  // ====== TIRE STATE (Đầu ra) ======
  const [outTireState, setOutTireState] = useState<CheckOutItem>({ status: '' as CheckOutStatus })

  // ====== KEY STATE (Đầu ra) ======
  const [outKeyType, setOutKeyType] = useState<'smartkey' | 'mechanical' | 'both' | undefined>(undefined)
  const [outSmartkeyStatus, setOutSmartkeyStatus] = useState<'one' | 'two' | 'damaged' | undefined>(undefined)

  // ====== BATTERY STATE (Đầu ra) ======
  const [acquySOH, setAcquySOH] = useState<number | undefined>(undefined)
  const [acquySOC, setAcquySOC] = useState<number | undefined>(undefined)
  const [acquyPickerOpen, setAcquyPickerOpen] = useState<'soh' | 'soc' | null>(null)

  // ====== SONG NƯNG RESULT + KEY STATE ======
  const [songNungResultStatus, setSongNungResultStatus] = useState<'draft' | 'printed' | 'none' | undefined>(undefined)
  const [songNungLocation, setSongNungLocation] = useState<'big_lot' | 'near_dirt_lot' | undefined>(undefined)
  const [needsEngineWash, setNeedsEngineWash] = useState<'yes' | 'no' | undefined>(undefined)
  const [engineWashStatus, setEngineWashStatus] = useState<CheckSheet['engineWashStatus']>(undefined)
  const [engineWashLocation, setEngineWashLocation] = useState<CheckSheet['engineWashLocation']>(undefined)
  const [needsWindowTint, setNeedsWindowTint] = useState<CheckSheet['needsWindowTint']>(undefined)
  // Only send prep fields when explicitly edited; unrelated auto-saves cannot undo a completed task.
  const prepEdits = useRef<Partial<CheckSheet>>({})
  const prepSaveQueue = useRef<Promise<unknown>>(Promise.resolve())
  const requiredSongNungLocation = getRequiredSongNungLocation(needsEngineWash, engineWashLocation)
  const effectiveSongNungLocation = songNungResultStatus === 'printed' ? songNungLocation : (requiredSongNungLocation ?? songNungLocation)
  const engineWashAnswer = getEngineWashAnswer(needsEngineWash, engineWashStatus)

  function applyPreparation(sheet: CheckSheet) {
    setNeedsEngineWash(sheet.needsEngineWash ?? undefined)
    setEngineWashStatus(sheet.engineWashStatus)
    setEngineWashLocation(sheet.engineWashLocation)
    setNeedsWindowTint(sheet.needsWindowTint)
  }
  function editPreparation(patch: Partial<CheckSheet>) {
    prepEdits.current = { ...prepEdits.current, ...patch }
    if ('needsEngineWash' in patch) setNeedsEngineWash(patch.needsEngineWash ?? undefined)
    if ('engineWashStatus' in patch) setEngineWashStatus(patch.engineWashStatus)
    if ('engineWashLocation' in patch) setEngineWashLocation(patch.engineWashLocation)
    if ('needsWindowTint' in patch) setNeedsWindowTint(patch.needsWindowTint)
  }
  const [undercarriageStatus, setUndercarriageStatus] = useState<'ok' | 'slightly_rusty' | 'very_rusty' | undefined>(undefined)
  const [keyType, setKeyType] = useState<'smartkey' | 'mechanical' | 'both' | undefined>(undefined)
  const [smartkeyStatus, setSmartkeyStatus] = useState<'one' | 'two' | 'damaged' | undefined>(undefined)

  function buildSheetForRules(): CheckSheet {
    return {
      id: sheetId ?? uid('chk'),
      vehicleId: vehicle.id,
      type,
      checkerId,
      checkDate,
      fuelLevel: fuelLevel as FuelLevel,
      screen: screen as ScreenState,
      rearCamera: rearCamera as CameraState,
      hipass: hipass as HipassState,
      rearSensor: rearSensor as SensorState,
      dashcam: dashcam as DashcamState,
      interior,
      exterior,
      inputDieuHoa,
      inputSuoiGhe,
      inputTireState,
      inputTireInflated,
      cabinAirFilter,
      engineOilLevel,
      engineAirFilter,
      inputDenPhaCot,
      inputMotorGuongNutBam,
      inputCuaSo,
      inputGheChinhDien,
      outputTireInflated,
      inputNotes,
      outCheck,
      outNotes,
      inputAcquySOH,
      inputAcquySOC,
      acquySOH,
      acquySOC,
      songNungResultStatus: songNungResultStatus as CheckSheet['songNungResultStatus'],
      songNungLocation: effectiveSongNungLocation ?? null,
      needsEngineWash: needsEngineWash ?? null,
      engineWashStatus: engineWashStatus ?? null,
      engineWashLocation: engineWashLocation ?? null,
      needsWindowTint: needsWindowTint ?? null,
      undercarriageStatus: undercarriageStatus as CheckSheet['undercarriageStatus'],
      keyType: keyType as CheckSheet['keyType'],
      smartkeyStatus: smartkeyStatus as CheckSheet['smartkeyStatus'],
      outKeyType: outKeyType as CheckSheet['outKeyType'],
      outSmartkeyStatus: outSmartkeyStatus as CheckSheet['outSmartkeyStatus'],
      createdAt: new Date().toISOString(),
    }
  }

  // ====== INIT: load existing sheet or create new one ======
  useEffect(() => {
    async function init() {
      try {
        const { sheet, isNew } = await checksheetService.getOrCreateCheckSheet(vehicle.id, type, {
          checkerId: currentEmployeeId,
        })
        setSheetId(sheet.id)
        setCheckerId(sheet.checkerId ?? currentEmployeeId)
        setCheckDate(sheet.checkDate)

        if (isNew) {
          // Brand-new sheet — nothing pre-selected (DB may have applied
          // column defaults, but those are NOT user choices).
          setFuelLevelIdx(-1)
          setScreen(undefined)
          setRearCamera(undefined)
          setHipass(undefined)
          setRearSensor(undefined)
          setDashcam(undefined)
          setInterior(EMPTY_CHECK_SHEET.interior)
          setExterior(emptyExteriorCheck())
          setOutCheck(EMPTY_CHECK_SHEET.outCheck)
          setOutNotes('')
          setInputAcquySOH(undefined)
          setInputAcquySOC(undefined)
          setAcquySOH(undefined)
          setAcquySOC(undefined)
          setInputDieuHoa({ status: '' as DieuHoaStatus })
          setInputSuoiGhe({ status: '' as SuoiGheStatus })
          setInputTireState({ status: '' as CheckOutStatus })
          setOutTireState({ status: '' as CheckOutStatus })
          setInputTireInflated(undefined)
          setOutputTireInflated(undefined)
          setCabinAirFilter(undefined)
          setEngineOilLevel(undefined)
          setEngineAirFilter(undefined)
          setInputDenPhaCot(undefined)
          setInputMotorGuongNutBam(undefined)
          setInputCuaSo(undefined)
          setInputGheChinhDien(undefined)
          setInputNotes('')
          setSongNungResultStatus(undefined)
          setSongNungLocation(undefined)
          setNeedsEngineWash(undefined)
          setEngineWashStatus(undefined)
          setEngineWashLocation(undefined)
          setNeedsWindowTint(undefined)
          prepEdits.current = {}
          setUndercarriageStatus(undefined)
          setKeyType(undefined)
          setSmartkeyStatus(undefined)
          setOutKeyType(undefined)
          setOutSmartkeyStatus(undefined)
        } else {
          // Existing sheet — load saved values as-is.
          setFuelLevelIdx(() => {
            const idx = FUEL_LEVEL_ITEMS.findIndex((i) => i.value === sheet.fuelLevel)
            return idx >= 0 ? idx : -1
          })
          setScreen(sheet.screen)
          setRearCamera(sheet.rearCamera)
          setHipass(sheet.hipass)
          setRearSensor(sheet.rearSensor)
          setDashcam(sheet.dashcam)
          setInterior(sheet.interior)
          setExterior(Object.keys(sheet.exterior ?? {}).length > 0 ? sheet.exterior : emptyExteriorCheck())
          setOutCheck(sheet.outCheck ?? EMPTY_CHECK_SHEET.outCheck)
          setOutNotes(sheet.outNotes ?? '')
          setInputAcquySOH(sheet.inputAcquySOH ?? undefined)
          setInputAcquySOC(sheet.inputAcquySOC ?? undefined)
          setAcquySOH(sheet.acquySOH ?? undefined)
          setAcquySOC(sheet.acquySOC ?? undefined)
          setInputDieuHoa(sheet.inputDieuHoa ?? { status: '' as DieuHoaStatus })
          setInputSuoiGhe(sheet.inputSuoiGhe ?? { status: '' as SuoiGheStatus })
          setInputTireState(sheet.inputTireState ?? { status: '' as CheckOutStatus })
          setOutTireState(sheet.outTireState ?? { status: '' as CheckOutStatus })
          setInputTireInflated(sheet.inputTireInflated ?? undefined)
          setOutputTireInflated(sheet.outputTireInflated ?? undefined)
          setCabinAirFilter(sheet.cabinAirFilter ?? undefined)
          setEngineOilLevel(sheet.engineOilLevel ?? undefined)
          setEngineAirFilter(sheet.engineAirFilter ?? undefined)
          setInputDenPhaCot(sheet.inputDenPhaCot ?? undefined)
          setInputMotorGuongNutBam(sheet.inputMotorGuongNutBam ?? undefined)
          setInputCuaSo(sheet.inputCuaSo ?? undefined)
          setInputGheChinhDien(sheet.inputGheChinhDien ?? undefined)
          setInputNotes(sheet.inputNotes ?? '')
          setSongNungResultStatus(sheet.songNungResultStatus ?? undefined)
          setSongNungLocation(
            sheet.songNungLocation ?? undefined,
          )
          prepEdits.current = {}
          applyPreparation(sheet)
          setUndercarriageStatus(sheet.undercarriageStatus ?? undefined)
          setKeyType(sheet.keyType ?? undefined)
          setSmartkeyStatus(sheet.smartkeyStatus ?? undefined)
          setOutKeyType(sheet.outKeyType ?? undefined)
          setOutSmartkeyStatus(sheet.outSmartkeyStatus ?? undefined)
        }

        // Load exterior photos with presigned download URLs if sheet exists
        if (sheet.id) {
          try {
            const photos = await checksheetService.getCheckSheetPhotos(sheet.id)
            setExteriorPhotos(photos || {})
          } catch (pErr) {
            console.warn('[CheckSheetForm] Could not load photos via API, falling back to sheet row:', pErr)
            const raw = (sheet.exteriorPhotos || (sheet as any).exterior_photos || {}) as Record<string, string[]>
            const fallbackMap: Record<string, Array<{ key: string; downloadUrl: string }>> = {}
            for (const [sKey, kList] of Object.entries(raw)) {
              if (Array.isArray(kList)) {
                fallbackMap[sKey] = kList.map((k) => ({ key: k, downloadUrl: k }))
              }
            }
            setExteriorPhotos(fallbackMap)
          }
        }

        // Mark init complete so auto-save can start
        initRef.current = true

        // Sync store checkSheets with latest server state (including engineWashStatus)
        useStore.setState((s) => {
          if (s.checkSheets.some((cs) => cs.id === sheet.id)) {
            return { checkSheets: s.checkSheets.map((cs) => (cs.id === sheet.id ? sheet : cs)) }
          }
          return { checkSheets: [sheet, ...s.checkSheets] }
        })
      } catch (err) {
        console.error('[CheckSheetForm] Failed to load/create sheet:', err)
        addNotification({ type: 'error', title: 'Lỗi tải phiếu', body: 'Không thể tải dữ liệu phiếu kiểm tra.' })
      }
    }
    init()
  }, [vehicle.id, type])

  // ====== CHECKSHEET PHOTO ACTIONS ======
  async function handleSpotPhotoUpload(spotKey: string, files: File[] | FileList | null) {
    const fileList = files ? Array.from(files) : []
    if (fileList.length === 0 || uploadingSpot) return
    const sheetTargetId = sheetId
    if (!sheetTargetId) {
      setSpotUploadError({ spotKey, message: 'Vui lòng đợi phiếu kiểm tra được khởi tạo trước khi tải ảnh.' })
      return
    }

    setUploadingSpot(spotKey)
    setSpotUploadError(null)
    setSpotUploadProgress({ spotKey, current: 0, total: fileList.length })
    let lastError: string | null = null
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i]
      try {
        const result = await storageService.uploadExteriorPhoto(vehicle.id, spotKey, file, sheetTargetId)
        setExteriorPhotos((prev) => {
          const current = prev[spotKey] || []
          const nextKey = result.key || result.path
          if (current.some((item) => item.key === nextKey)) return prev
          return {
            ...prev,
            [spotKey]: [...current, { key: nextKey, downloadUrl: result.downloadUrl || result.url }],
          }
        })
      } catch (err: any) {
        console.error('CheckSheet photo upload failed:', err)
        lastError = err?.message || 'Tải ảnh thất bại. Vui lòng thử lại.'
      }
      setSpotUploadProgress({ spotKey, current: i + 1, total: fileList.length })
    }
    if (lastError) {
      setSpotUploadError({ spotKey, message: lastError })
    }
    setUploadingSpot(null)
    setSpotUploadProgress(null)
  }

  async function handleSpotPhotoDelete(spotKey: string, key: string) {
    const sheetTargetId = sheetId
    if (!sheetTargetId) return
    try {
      await checksheetService.deleteCheckSheetPhoto(sheetTargetId, spotKey, key)
      setExteriorPhotos((prev) => ({
        ...prev,
        [spotKey]: (prev[spotKey] || []).filter((p) => p.key !== key),
      }))
    } catch (err: any) {
      console.error('CheckSheet photo delete failed:', err)
      alert(`Xóa ảnh thất bại: ${err.message || 'Lỗi không xác định'}`)
    }
  }

  // ====== AUTO-SAVE DEBOUNCE ======
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function buildPatch(): Partial<CheckSheet> {
    const rawExteriorPhotos: Record<string, string[]> = {}
    for (const [k, v] of Object.entries(exteriorPhotos)) {
      if (Array.isArray(v) && v.length > 0) {
        rawExteriorPhotos[k] = v.map((item) => item.key)
      }
    }

    const base: Partial<CheckSheet> = {
      checkerId,
      checkDate,
      fuelLevel,
      screen,
      rearCamera,
      hipass,
      rearSensor,
      dashcam,
      interior,
      exterior,
      exteriorPhotos: rawExteriorPhotos,
      inputDieuHoa,
      inputSuoiGhe,
      inputTireState,
      inputTireInflated,
      cabinAirFilter,
      engineOilLevel,
      engineAirFilter,
      inputDenPhaCot,
      inputMotorGuongNutBam,
      inputCuaSo,
      inputGheChinhDien,
      inputNotes,
    }
    if (type === 'out') {
      return { ...base, outCheck, outNotes, acquySOH, acquySOC, outTireState, outputTireInflated, outKeyType, outSmartkeyStatus }
    }
    return {
      ...base,
      inputAcquySOH,
      inputAcquySOC,
      songNungResultStatus,
      songNungLocation: effectiveSongNungLocation ?? null,
      ...prepEdits.current,
      undercarriageStatus,
      keyType,
      smartkeyStatus,
    }
  }

  async function persistPatch(patch: Partial<CheckSheet>, pending: Partial<CheckSheet>) {
    const target = sheetId!
    const work = prepSaveQueue.current.catch(() => {}).then(async () => {
      // A newer edit supersedes the queued prep values (the newer save carries them).
      const payload = { ...patch }
      if (prepEdits.current !== pending) {
        delete payload.needsEngineWash
        delete payload.engineWashStatus
        delete payload.engineWashLocation
        delete payload.needsWindowTint
      }
      await updateCheckSheet(target, payload)
      if (prepEdits.current === pending) {
        prepEdits.current = {}
        const saved = useStore.getState().checkSheets.find((s) => s.id === target)
        if (saved) applyPreparation(saved)
      }
    })
    prepSaveQueue.current = work
    await work
  }

  function scheduleSave() {
    if (!sheetId) return
    if (saveTimer.current) clearTimeout(saveTimer.current)
    const patch = buildPatch()
    const pending = prepEdits.current
    saveTimer.current = setTimeout(() => {
      persistPatch(patch, pending).catch((err) => {
        console.error('[CheckSheetForm] SAVE FAILED:', JSON.stringify(err?.message || err, null, 2))
        addNotification({ type: 'error', title: 'Lỗi lưu', body: 'Không thể lưu phiếu kiểm tra. Dữ liệu vẫn còn trên màn hình.' })
      })
    }, DEBOUNCE_MS)
  }

  useEffect(() => {
    if (!sheetId || !initRef.current) return
    scheduleSave()
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
  }, [sheetId, checkerId, checkDate, fuelLevel, screen, rearCamera, hipass, rearSensor, dashcam, interior, exterior, exteriorPhotos, inputDieuHoa, inputSuoiGhe, inputTireState, inputTireInflated, outputTireInflated, cabinAirFilter, engineOilLevel, engineAirFilter, inputDenPhaCot, inputMotorGuongNutBam, inputCuaSo, inputGheChinhDien, inputNotes, outCheck, outNotes, inputAcquySOH, inputAcquySOC, acquySOH, acquySOC, songNungResultStatus, songNungLocation, needsEngineWash, engineWashStatus, engineWashLocation, needsWindowTint, undercarriageStatus, keyType, smartkeyStatus, outKeyType, outSmartkeyStatus])

  // Store updates on task completion refresh the visible answer without writing it back.
  const savedPreparation = checkSheets.find((s) => s.id === sheetId)
  useEffect(() => {
    if (type === 'in' && savedPreparation && Object.keys(prepEdits.current).length === 0) {
      applyPreparation(savedPreparation)
    }
  }, [type, savedPreparation?.needsEngineWash, savedPreparation?.engineWashStatus, savedPreparation?.engineWashLocation, savedPreparation?.needsWindowTint])

  // ====== SUMMARY COUNTS ======
  const summaryCounts = useMemo(() => {
    if (type === 'in') {
      let ok = 0
      let error = 0
      let none = 0
      let noteCount = 0

      // Màn hình
      const s = classifyStatus(screen)
      if (s === 'ok') ok++
      else if (s === 'bad') error++
      else if (s === 'install') { error++; none++ }

      // Camera lùi
      const r = classifyStatus(rearCamera)
      if (r === 'ok') ok++
      else if (r === 'bad') error++
      else if (r === 'install') { error++; none++ }

      // Hi-Pass: KHÔNG tính vào thống kê

      // Cảm biến lùi
      const rs = classifyStatus(rearSensor)
      if (rs === 'ok') ok++
      else if (rs === 'bad') error++
      else if (rs === 'install') { error++; none++ }

      // Camera hành trình
      const d = classifyStatus(dashcam)
      if (d === 'ok') ok++
      else if (d === 'bad') error++
      else if (d === 'install') { error++; none++ }

      // Điều hòa (Đầu vào)
      const dh = classifyStatus(inputDieuHoa?.status)
      if (dh === 'ok') ok++
      else if (dh === 'bad') error++
      else if (dh === 'install') { error++; none++ }

      // Sưởi ghế (Đầu vào)
      const sg = classifyStatus(inputSuoiGhe?.status)
      if (sg === 'ok') ok++
      else if (sg === 'bad') error++
      else if (sg === 'install') { error++; none++ }

      // Tình trạng lốp (Đầu vào)
      const tl = classifyStatus(inputTireState?.status)
      if (tl === 'ok') ok++
      else if (tl === 'bad') error++
      else if (tl === 'install') { error++; none++ }

      // Bơm lốp chưa? (Đầu vào) — 'not_yet' tính là lỗi
      const ti = classifyStatus(inputTireInflated)
      if (ti === 'ok') ok++
      else if (ti === 'bad') error++

      // Lọc gió trong (Đầu vào) — Bẩn tính lỗi
      const caf = classifyStatus(cabinAirFilter)
      if (caf === 'ok') ok++
      else if (caf === 'bad') error++

      // Dầu máy (Đầu vào) — Thiếu tính lỗi
      const eol = classifyStatus(engineOilLevel)
      if (eol === 'ok') ok++
      else if (eol === 'bad') error++

      // Lọc gió dầu máy (Đầu vào) — Bẩn tính lỗi (chỉ lưu, không task)
      const eaf = classifyStatus(engineAirFilter)
      if (eaf === 'ok') ok++
      else if (eaf === 'bad') error++

      // 4 hạng mục thiết bị (Đầu vào) — Lỗi tính hỏng, Không có tính cần lắp
      const equip: (InputEquipmentStatus | undefined)[] = [inputDenPhaCot, inputMotorGuongNutBam, inputCuaSo, inputGheChinhDien]
      for (const eq of equip) {
        const c = classifyStatus(eq)
        if (c === 'ok') ok++
        else if (c === 'bad') error++
        else if (c === 'install') { error++; none++ }
      }

      // Số lượng chìa (Đầu vào) — chỉ smartkey/both mới có
      if (keyType === 'smartkey' || keyType === 'both') {
        if (smartkeyStatus === 'one' || smartkeyStatus === 'two') ok++
        else if (smartkeyStatus === 'damaged') error++
      }

      // Song nưng
      if (songNungResultStatus === 'printed') ok++
      else if (songNungResultStatus === 'draft' || songNungResultStatus === 'none') error++

      // Kiểm tra gầm
      if (undercarriageStatus === 'ok') ok++
      else if (undercarriageStatus === 'slightly_rusty' || undercarriageStatus === 'very_rusty') error++

      // Nhiên liệu
      if (fuelLevel) {
        const fl = classifyStatus(fuelLevel)
        if (fl === 'ok') ok++
        else if (fl === 'bad') error++
        else if (fl === 'install') { error++; none++ }
      }

      // Ắc quy: một mục tổng hợp; thiếu SOH hoặc SOC = chưa kiểm tra,
      // không tự coi là OK và không tự coi là lỗi.
      const batteryStatus = getInputBatteryStatus({ inputAcquySOH, inputAcquySOC })
      if (batteryStatus === 'needs_charge') error++
      else if (batteryStatus === 'normal') ok++

      // Nội thất
      Object.values(interior).forEach((v) => {
        const c = classifyStatus(v.condition)
        if (c === 'ok') ok++
        else if (c === 'bad') error++
        else if (c === 'install') { error++; none++ }
        if (v.note) noteCount++
      })

      // Ngoại thất
      Object.values(exterior).forEach((v) => {
        const c = classifyStatus(v.condition)
        if (c === 'ok') ok++
        else if (c === 'bad') error++
        else if (c === 'install') { error++; none++ }
      })

      return { ok, error, none, noteCount }
    } else {
      // Đầu ra
      let ok = 0
      let error = 0
      let none = 0

      // Tất cả các mục kiểm tra đầu ra — mỗi mục chỉ được duyệt 1 lần
      Object.values(outCheck).forEach((v: any) => {
        const c = classifyStatus(v?.status)
        if (c === 'ok') ok++
        else if (c === 'bad') error++
        else if (c === 'install') { error++; none++ }
      })

      // Bơm lốp chưa? (Đầu ra) — 'not_yet' tính là lỗi
      const oti = classifyStatus(outputTireInflated)
      if (oti === 'ok') ok++
      else if (oti === 'bad') error++

      // Số lượng chìa (Đầu ra)
      if (outKeyType === 'smartkey' || outKeyType === 'both') {
        if (outSmartkeyStatus === 'one' || outSmartkeyStatus === 'two') ok++
        else if (outSmartkeyStatus === 'damaged') error++
      }

      // Song nưng
      if (songNungResultStatus === 'printed') ok++
      else if (songNungResultStatus === 'draft' || songNungResultStatus === 'none') error++

      // Kiểm tra gầm
      if (undercarriageStatus === 'ok') ok++
      else if (undercarriageStatus === 'slightly_rusty' || undercarriageStatus === 'very_rusty') error++

      return { ok, error, none, noteCount: outNotes ? 1 : 0 }
    }
  }, [type, screen, rearCamera, rearSensor, dashcam, interior, exterior, outCheck, outNotes, inputDieuHoa, inputSuoiGhe, inputTireState, inputTireInflated, outputTireInflated, cabinAirFilter, engineOilLevel, engineAirFilter, inputDenPhaCot, inputMotorGuongNutBam, inputCuaSo, inputGheChinhDien, fuelLevel, inputAcquySOC, keyType, smartkeyStatus, outKeyType, outSmartkeyStatus, songNungResultStatus, undercarriageStatus])

  // Paint count
  const paintCount = useMemo(() => {
    return EXTERIOR_SPOTS.filter(([key]) => exterior[key]?.condition === 'dent' || exterior[key]?.condition === 'discolor').length
  }, [exterior])

  // Reference for exterior scroll
  const exteriorRef = useRef<HTMLDivElement>(null)

  // Update interior
  function updateInterior(key: keyof InteriorCheck, patch: Partial<InteriorCheck[keyof InteriorCheck]>) {
    setInterior((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }))
  }

  // Update exterior
  function updateExterior(key: ExteriorSpotKey, patch: Partial<ExteriorCheck[keyof ExteriorCheck]>) {
    setExterior((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }))
  }

  // Update out check
  function updateOutCheck(key: keyof CheckOutCheck, patch: Partial<CheckOutItem>) {
    setOutCheck((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }))
  }

  function updateConSeongnyeong(patch: Partial<ConSeongnyeongItem>) {
    setOutCheck((prev) => ({ ...prev, conSeongnyeong: { ...prev.conSeongnyeong, ...patch } }))
  }

  function updateDauMay(patch: Partial<DauMayItem>) {
    setOutCheck((prev) => ({ ...prev, dauMay: { ...prev.dauMay, ...patch } }))
  }

  function updateNuocLamMat(patch: Partial<NuocLamMatItem>) {
    setOutCheck((prev) => ({ ...prev, nuocLamMat: { ...prev.nuocLamMat, ...patch } }))
  }

  function updateDieuHoa(patch: Partial<DieuHoaItem>) {
    setOutCheck((prev) => ({ ...prev, dieuHoa: { ...prev.dieuHoa, ...patch } }))
  }

  function updateSuoiGhe(patch: Partial<SuoiGheItem>) {
    setOutCheck((prev) => ({ ...prev, suoiGhe: { ...prev.suoiGhe, ...patch } }))
  }

  // Generate tasks from Đầu vào
  const allChecklistItems = useMemo(() => {
    if (type !== 'in') return []
    const items: { id: string; text: string; done: boolean }[] = []

    // Màn hình - chỉ Hỏng mới tạo
    if (screen === 'broken') items.push({ id: uid('chk'), text: 'Sửa màn hình', done: false })

    // Camera lùi - Mờ hoặc Hỏng đều sinh Task
    if (rearCamera === 'blurry') items.push({ id: uid('chk'), text: 'Kiểm tra / Thay camera lùi', done: false })
    if (rearCamera === 'broken') items.push({ id: uid('chk'), text: 'Sửa camera lùi', done: false })

    // Cảm biến lùi - Hỏng hoặc Không có đều tạo (task khác nhau)
    if (rearSensor === 'broken') items.push({ id: uid('chk'), text: 'Sửa cảm biến lùi', done: false })
    if (rearSensor === 'none') items.push({ id: uid('chk'), text: 'Lắp cảm biến lùi', done: false })

    // Camera hành trình
    if (dashcam === 'maybe') items.push({ id: uid('chk'), text: 'Lắp thẻ nhớ camera hành trình', done: false })
    if (dashcam === 'none') items.push({ id: uid('chk'), text: 'Không có camera hành trình', done: false })

    // Điều hòa - Đầu vào
    if (inputDieuHoa.status === 'need_gas') items.push({ id: uid('chk'), text: 'Đổ ga điều hòa', done: false })

    // Hipass - Không sinh Task

    // Sưởi ghế - Đầu vào - chỉ "Hỏng nút" mới tạo
    if (inputSuoiGhe.status === 'broken') items.push({ id: uid('chk'), text: 'Sửa nút sưởi ghế', done: false })

    // Ghế - Bẩn hoặc Rách
    const seats: { key: keyof InteriorCheck; label: string }[] = [
      { key: 'driverSeat', label: 'Ghế lái' },
      { key: 'passengerSeat', label: 'Ghế phụ' },
      { key: 'rearSeat', label: 'Hàng ghế sau' },
    ]
    seats.forEach(({ key, label }) => {
      if (interior[key].condition === 'dirty') items.push({ id: uid('chk'), text: 'Vệ sinh nội thất', done: false })
      if (interior[key].condition === 'torn') items.push({ id: uid('chk'), text: `Bọc lại ghế`, done: false })
    })

    // Ngoại thất - Móp hoặc Đổi màu: mỗi vị trí một task riêng
    EXTERIOR_SPOTS.forEach(([key, spotLabel]) => {
      const cond = exterior[key]?.condition
      if (cond === 'dent') items.push({ id: uid('chk'), text: `Sửa móp ${spotLabel.toLowerCase()}`, done: false })
      if (cond === 'discolor') items.push({ id: uid('chk'), text: `Sơn lại ${spotLabel.toLowerCase()}`, done: false })
    })

    // Mức nhiên liệu - Báo vàng (empty) mới tạo
    if (fuelLevel === 'empty') {
      const fuelText = vehicle.fuelType === 'Dầu' ? 'Đổ dầu' : 'Đổ xăng'
      items.push({ id: uid('chk'), text: fuelText, done: false })
    }

    // Tình trạng lốp
    if (inputTireState.status === 'error') items.push({ id: uid('chk'), text: 'Kiểm tra lốp', done: false })
    if (inputTireState.status === 'none') items.push({ id: uid('chk'), text: 'Thay lốp', done: false })

    // Chỉ sinh task khi CẢ SOH và SOC đã có dữ liệu và một chỉ số <50%.
    // Chưa nhập ắc quy không được tự coi là yếu hoặc tạo task.
    if (inputAcquySOH !== undefined && inputAcquySOC !== undefined && (inputAcquySOH < 50 || inputAcquySOC < 50)) {
      items.push({ id: uid('chk'), text: 'Kiểm tra / Sạc ắc quy', done: false })
    }

    return items
  }, [type, screen, rearCamera, rearSensor, dashcam, hipass, inputDieuHoa, inputSuoiGhe, interior, exterior, fuelLevel, vehicle.fuelType, inputTireState, inputAcquySOH, inputAcquySOC])

  // Generate tasks from Đầu ra errors
  const outErrorTasks = useMemo(() => {
    if (type !== 'out') return []
    const tasks: { id: string; title: string; prefix: string }[] = []

    // Còn Song nưng - chỉ "Cần song nưng lại" mới tạo
    if (outCheck.conSeongnyeong.status === 'can_repair') {
      tasks.push({
        id: uid('task'),
        title: `Sửa xe ${vehicle.plate}: Song nưng xe`,
        prefix: `${vehicle.plate} - Song nưng xe`,
      })
    }

    // Dầu máy - chỉ "Hết dầu rồi" mới tạo
    if (outCheck.dauMay.status === 'empty') {
      tasks.push({
        id: uid('task'),
        title: `Sửa xe ${vehicle.plate}: Thay dầu máy`,
        prefix: `${vehicle.plate} - Thay dầu máy`,
      })
    }

    // Nước làm mát - chỉ "Hết" mới tạo
    if (outCheck.nuocLamMat.status === 'empty') {
      tasks.push({
        id: uid('task'),
        title: `Sửa xe ${vehicle.plate}: Thay nước làm mát`,
        prefix: `${vehicle.plate} - Thay nước làm mát`,
      })
    }

    // Các item lỗi thông thường
    OUT_CHECK_ITEMS
      .filter(({ key }) => outCheck[key]?.status === 'error')
      .forEach(({ key, label }) => {
        tasks.push({
          id: uid('task'),
          title: `Sửa xe ${vehicle.plate}: ${label}`,
          prefix: `${vehicle.plate} - ${label}`,
        })
      })

    // Điều hòa - chỉ "Cần đổ ga" mới tạo
    if (outCheck.dieuHoa.status === 'need_gas') {
      tasks.push({
        id: uid('task'),
        title: `Sửa xe ${vehicle.plate}: Đổ ga điều hòa`,
        prefix: `${vehicle.plate} - Đổ ga điều hòa`,
      })
    }

    // Sưởi ghế - chỉ "Hỏng nút" mới tạo
    if (outCheck.suoiGhe.status === 'broken') {
      tasks.push({
        id: uid('task'),
        title: `Sửa xe ${vehicle.plate}: Sửa nút sưởi ghế`,
        prefix: `${vehicle.plate} - Sửa nút sưởi ghế`,
      })
    }

    // Tình trạng lốp Đầu ra - chỉ "Mòn lắm" (none) mới tạo task
    if (outTireState.status === 'none') {
      tasks.push({
        id: uid('task'),
        title: `Sửa xe ${vehicle.plate}: Thay lốp`,
        prefix: `${vehicle.plate} - Thay lốp`,
      })
    }
    return tasks
  }, [type, outCheck, outTireState, vehicle.plate])

  // Issue labels cho Đầu vào
  const issueLabels = useMemo(() => {
    if (type !== 'in') return []
    const labels: { text: string; bold: boolean }[] = []

    // Màn hình - chỉ Hỏng
    if (screen === 'broken') labels.push({ text: 'Màn hình', bold: true })

    // Camera lùi - Mờ hoặc Hỏng
    if (rearCamera === 'blurry') labels.push({ text: 'Cam lùi mờ', bold: true })
    if (rearCamera === 'broken') labels.push({ text: 'Cam lùi hỏng', bold: true })

    // Cảm biến lùi - Hỏng hoặc Không có
    if (rearSensor === 'broken') labels.push({ text: 'Cảm biến lùi', bold: true })
    if (rearSensor === 'none') labels.push({ text: 'Chưa có cảm biến lùi', bold: true })

    // Camera hành trình
    if (dashcam === 'maybe') labels.push({ text: 'Thiếu thẻ nhớ', bold: true })
    if (dashcam === 'none') labels.push({ text: 'Chưa có cam hành trình', bold: true })

    // Điều hòa - Đầu vào
    if (inputDieuHoa.status === 'need_gas') labels.push({ text: 'Điều hòa cần đổ ga', bold: true })

    // Sưởi ghế - Đầu vào
    if (inputSuoiGhe.status === 'broken') labels.push({ text: 'Sưởi ghế hỏng nút', bold: true })

    // Ghế - Bẩn hoặc Rách
    const seats: { key: keyof InteriorCheck; label: string }[] = [
      { key: 'driverSeat', label: 'Ghế lái' },
      { key: 'passengerSeat', label: 'Ghế phụ' },
      { key: 'rearSeat', label: 'Hàng ghế sau' },
    ]
    seats.forEach(({ key, label }) => {
      if (interior[key].condition === 'dirty') labels.push({ text: `${label} bẩn`, bold: true })
      if (interior[key].condition === 'torn') labels.push({ text: `${label} rách`, bold: true })
    })

    // Ngoại thất - Móp hoặc Đổi màu
    EXTERIOR_SPOTS.forEach(([key, spotLabel]) => {
      const cond = exterior[key]?.condition
      if (cond === 'dent' || cond === 'discolor') {
        labels.push({ text: `${spotLabel}${cond === 'dent' ? ' móp' : ' đổi màu'}`, bold: true })
      }
    })

    // Mức nhiên liệu - Báo vàng
    if (fuelLevel === 'empty') {
      labels.push({ text: 'Nhiên liệu gần hết', bold: true })
    }

    // Tình trạng lốp
    if (inputTireState.status === 'error') labels.push({ text: 'Lốp hơi mòn', bold: true })
    if (inputTireState.status === 'none') labels.push({ text: 'Lốp mòn lắm', bold: true })

    // Bơm lốp chưa? (Đầu vào) — "Chưa" → rule engine tạo task "Bơm lốp"
    if (inputTireInflated === 'not_yet') labels.push({ text: 'Chưa bơm lốp', bold: true })

    // Phải rửa máy không? - Có thì tạo nhãn phát hiện
    if (engineWashAnswer === 'yes') {
      labels.push({ text: 'Rửa máy', bold: true })
    }
    if (needsWindowTint === 'yes') labels.push({ text: 'Dán kính', bold: true })

    // SOC ắc quy < 50%
    if ((inputAcquySOC ?? 100) < 50) labels.push({ text: 'Ắc quy yếu', bold: true })

    return labels
  }, [type, screen, rearCamera, rearSensor, dashcam, inputDieuHoa, inputSuoiGhe, interior, exterior, fuelLevel, inputTireState, inputTireInflated, engineWashAnswer, needsWindowTint, inputAcquySOC])

  // Issue labels cho Đầu ra
  const outIssueLabels = useMemo(() => {
    if (type !== 'out') return []
    const labels: { text: string; bold: boolean }[] = []

    // Còn Song nưng - chỉ "Cần song nưng lại" mới hiển thị
    if (outCheck.conSeongnyeong.status === 'can_repair') {
      labels.push({ text: 'Cần song nưng lại', bold: true })
    }

    // Dầu máy - chỉ "Hết dầu rồi" mới hiển thị
    if (outCheck.dauMay.status === 'empty') {
      labels.push({ text: 'Hết dầu máy', bold: true })
    }

    // Nước làm mát - chỉ "Hết" mới hiển thị
    if (outCheck.nuocLamMat.status === 'empty') {
      labels.push({ text: 'Hết nước làm mát', bold: true })
    }

    // Các item lỗi thông thường
    OUT_CHECK_ITEMS
      .filter(({ key }) => outCheck[key]?.status === 'error')
      .forEach(({ label, key }) => {
        labels.push({
          text: `${label}: ${(outCheck[key] as CheckOutItem)?.detail || 'Lỗi'}`,
          bold: true,
        })
      })

    // Điều hòa - chỉ "Cần đổ ga" mới hiển thị
    if (outCheck.dieuHoa.status === 'need_gas') {
      labels.push({ text: 'Điều hòa cần đổ ga', bold: true })
    }

    // Sưởi ghế - chỉ "Hỏng nút" mới hiển thị
    if (outCheck.suoiGhe.status === 'broken') {
      labels.push({ text: 'Sưởi ghế hỏng nút', bold: true })
    }

    // Tình trạng lốp Đầu ra - chỉ "Mòn lắm" (none) mới hiển thị
    if (outTireState.status === 'none') {
      labels.push({ text: 'Lốp mòn lắm', bold: true })
    }

    // Bơm lốp chưa? (Đầu ra) — "Chưa" → rule engine tạo task "Bơm lốp"
    if (outputTireInflated === 'not_yet') {
      labels.push({ text: 'Chưa bơm lốp', bold: true })
    }
    return labels
  }, [type, outCheck, outTireState, outputTireInflated])

  function scrollToExterior() {
    exteriorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // ====== TASK GENERATION ======
  async function handleCreateOrUpdateTasks() {
    const promises: Promise<void>[] = []

    if (type === 'in' && allChecklistItems.length > 0) {
      // Đầu vào: mỗi item trong allChecklistItems là một task riêng
      for (const item of allChecklistItems) {
        const existingTask = tasks.find(
          (t) => t.vehicleId === vehicle.id && t.title === item.text
        )
        if (existingTask) {
          // Task đã tồn tại, không tạo trùng
          continue
        }
        promises.push(addTask({
          id: uid('task'),
          title: item.text,
          checklist: [],
          priority: 'low',
          status: 'todo',
          vehicleId: vehicle.id,
          createdAt: new Date().toISOString(),
        }))
      }
    }

    // Đầu ra: Đồng bộ tasks với trạng thái lỗi hiện tại
    if (type === 'out') {
      // Tất cả các prefix task cần thiết (dựa trên trạng thái hiện tại)
      const requiredPrefixes: { prefix: string; title: string }[] = []

      // Còn Song nưng - "Cần song nưng lại" => cần task
      if (outCheck.conSeongnyeong.status === 'can_repair') {
        requiredPrefixes.push({
          prefix: `${vehicle.plate} - Song nưng xe`,
          title: `Sửa xe ${vehicle.plate}: Song nưng xe`,
        })
      }

      // Dầu máy - "Hết dầu rồi" => cần task
      if (outCheck.dauMay.status === 'empty') {
        requiredPrefixes.push({
          prefix: `${vehicle.plate} - Thay dầu máy`,
          title: `Sửa xe ${vehicle.plate}: Thay dầu máy`,
        })
      }

      // Nước làm mát - "Hết" => cần task
      if (outCheck.nuocLamMat.status === 'empty') {
        requiredPrefixes.push({
          prefix: `${vehicle.plate} - Bổ sung nước làm mát`,
          title: `Sửa xe ${vehicle.plate}: Bổ sung nước làm mát`,
        })
      }

      // Các item lỗi thông thường
      OUT_CHECK_ITEMS
        .filter(({ key }) => outCheck[key]?.status === 'error')
        .forEach(({ key, label }) => {
          requiredPrefixes.push({
            prefix: `${vehicle.plate} - ${label}`,
            title: `Sửa xe ${vehicle.plate}: ${label}`,
          })
        })

      // Điều hòa - "Cần đổ ga" => cần task
      if (outCheck.dieuHoa.status === 'need_gas') {
        requiredPrefixes.push({
          prefix: `${vehicle.plate} - Đổ ga điều hòa`,
          title: `Sửa xe ${vehicle.plate}: Đổ ga điều hòa`,
        })
      }

      // Sưởi ghế - "Hỏng nút" => cần task
      if (outCheck.suoiGhe.status === 'broken') {
        requiredPrefixes.push({
          prefix: `${vehicle.plate} - Sửa nút sưởi ghế`,
          title: `Sửa xe ${vehicle.plate}: Sửa nút sưởi ghế`,
        })
      }

      // Tình trạng lốp - "Mòn lắm" => cần task
      if (outTireState.status === 'none') {
        requiredPrefixes.push({
          prefix: `${vehicle.plate} - Thay lốp`,
          title: `Sửa xe ${vehicle.plate}: Thay lốp`,
        })
      }

      // Xóa tasks không còn cần thiết
      tasks
        .filter((t) => t.vehicleId === vehicle.id && t.title.includes(vehicle.plate))
        .forEach((t) => {
          // Kiểm tra xem task này có trong danh sách cần thiết không
          const isNeeded = requiredPrefixes.some((rp) => t.title.includes(rp.prefix))
          if (!isNeeded) {
            promises.push(useStore.getState().deleteTask(t.id))
          }
        })

      requiredPrefixes.forEach(({ title, prefix }) => {
        const existingTask = tasks.find((t) =>
          t.title.includes(prefix) && t.vehicleId === vehicle.id
        )

        if (!existingTask) {
          promises.push(addTask({
            id: uid('task'),
            title,
            checklist: [],
            priority: 'low',
            status: 'todo',
            vehicleId: vehicle.id,
            createdAt: new Date().toISOString(),
          }))
        }
      })
    }

    await Promise.all(promises)
  }

  // ====== SAVE (manual, used by Save button) ======
  async function handleSave() {
    if (!vehicle?.id || !sheetId) {
      throw new Error('Missing vehicle ID or sheet ID')
    }
    if (saveTimer.current) clearTimeout(saveTimer.current)
    const patch = buildPatch()
    await persistPatch(patch, prepEdits.current)
    return sheetId
  }

  async function handleSaveAndClose() {
    if (isSaving) return
    setIsSaving(true)

    try {
      // 1. Lưu CheckSheet — rule engine tự động sinh task
      await handleSave()

      // 3. Notification
      addNotification({
        type: 'task_done',
        title: 'Lưu thành công',
        body: `Đã lưu phiếu ${type === 'in' ? 'đầu vào' : 'đầu ra'} cho xe ${vehicle.plate}`,
      })

      // 4. Gọi callback để đóng popup
      onSaved()
    } catch (err) {
      console.error('[CheckSheetForm] SAVE FAILED:', err)
      addNotification({ type: 'error', title: 'Lỗi lưu', body: 'Không thể lưu phiếu kiểm tra. Dữ liệu vẫn còn trên màn hình.' })
    } finally {
      setIsSaving(false)
    }
  }

  // ====== RENDER ======
  return (
    <>
      <div className="flex flex-col" style={{ maxHeight: 'calc(100dvh - 160px)' }}>
        {/* Summary */}
        <div className="bg-white border-b border-slate-100">
          <div className="grid grid-cols-2 gap-3 py-3 sm:grid-cols-4">
            <SummaryStat icon={<CheckCircle2 size={18} />} label="OK" count={summaryCounts.ok} tone="green" />
            <SummaryStat icon={<XCircle size={18} />} label="Hỏng" count={summaryCounts.error} tone="red" />
            <SummaryStat icon={<Minus size={18} />} label="Cần lắp" count={summaryCounts.none} tone="slate" />
            <SummaryStat icon={<StickyNote size={18} />} label="Ghi chú" count={summaryCounts.noteCount} tone="brand" />
          </div>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 space-y-5 px-1">

          {/* ĐẦU VÀO */}
          {type === 'in' && (
            <>
              {/* Người check, Ngày check */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Người check</label>
                  <select className="input" value={checkerId} onChange={(e) => setCheckerId(e.target.value)}>
                    <option value="">-- Chọn người check --</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>{e.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Ngày check</label>
                  <input type="date" className="input" value={checkDate} onChange={(e) => setCheckDate(e.target.value)} />
                </div>
              </div>

              {/* Có kết quả Song nưng chưa? */}
              <div>
                <label className="label">Có kết quả Song nưng chưa?</label>
                <SegButton
                  options={[
                    { value: 'draft', label: 'Bản nháp' },
                    { value: 'printed', label: 'Đã in' },
                    { value: 'none', label: 'Chưa có' },
                  ]}
                  value={songNungResultStatus}
                  onChange={(v) => {
                    const nextStatus = v as 'none' | 'draft' | 'printed'
                    setSongNungResultStatus(nextStatus)
                    if (nextStatus === 'none') {
                      setSongNungLocation(undefined)
                    }
                  }}
                />
              </div>

              {/* Địa điểm Song nưng do phương án rửa máy quyết định; giữ lựa chọn cũ nếu chưa biết. */}
              {(songNungResultStatus === 'draft' || (songNungResultStatus === 'none' && requiredSongNungLocation)) && (
                <div>
                  <label className="label">Cần Song nưng ở đâu?</label>
                  <fieldset disabled={Boolean(requiredSongNungLocation)}>
                  <SegButton
                    options={[
                      { value: 'big_lot', label: 'Bãi lớn' },
                      { value: 'near_dirt_lot', label: 'Gần bãi đất' },
                    ]}
                    value={effectiveSongNungLocation}
                    onChange={(v) => {
                      if (!requiredSongNungLocation) setSongNungLocation(v as 'big_lot' | 'near_dirt_lot')
                    }}
                  />
                  </fieldset>
                  {requiredSongNungLocation && <p className="mt-1 text-xs text-slate-500">Tự động chọn theo địa điểm rửa máy.</p>}
                </div>
              )}

              <div>
                <label className="label">Phải rửa máy không?</label>
                <SegButton
                  options={[
                    { value: 'yes', label: 'Có' },
                    { value: 'no', label: 'Không' },
                    { value: 'washed', label: 'Đã rửa' },
                  ]}
                  value={engineWashAnswer}
                  onChange={(v) => {
                    if (v === engineWashAnswer) return
                    if (v === 'no') {
                      editPreparation({ needsEngineWash: 'no', engineWashStatus: null, engineWashLocation: null })
                    } else {
                      editPreparation({ needsEngineWash: 'yes', engineWashStatus: v === 'washed' ? 'washed' : 'not_washed' })
                    }
                  }}
                />
                {engineWashAnswer === 'yes' && (
                  <div className="mt-3">
                    <label className="label">Rửa ở đâu?</label>
                    <SegButton
                      options={[
                        { value: 'couple', label: '2 vợ chồng' },
                        { value: 'upstairs', label: 'Trên kia' },
                      ]}
                      value={engineWashLocation}
                      onChange={(v) => editPreparation({ engineWashLocation: v as CheckSheet['engineWashLocation'] })}
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="label">Cần dán kính không?</label>
                <SegButton
                  options={[{ value: 'yes', label: 'Có' }, { value: 'no', label: 'Không' }]}
                  value={needsWindowTint}
                  onChange={(v) => editPreparation({ needsWindowTint: v as CheckSheet['needsWindowTint'] })}
                />
              </div>

              {/* Kiểm tra gầm (chụp ảnh gầm) */}
              <div>
                <label className="label">Kiểm tra gầm (chụp ảnh gầm)</label>
                <SegButton
                  options={[
                    { value: 'ok', label: 'OK' },
                    { value: 'slightly_rusty', label: 'Hơi gỉ' },
                    { value: 'very_rusty', label: 'Gỉ nhiều' },
                  ]}
                  value={undercarriageStatus}
                  onChange={(v) => setUndercarriageStatus(v as 'ok' | 'slightly_rusty' | 'very_rusty')}
                />
              </div>

              {/* Chìa khóa */}
              <div>
                <label className="label">Chìa khóa</label>
                <SegButton
                  options={[
                    { value: 'smartkey', label: 'Smartkey' },
                    { value: 'mechanical', label: 'Khóa cơ' },
                    { value: 'both', label: 'Cả 2' },
                  ]}
                  value={keyType ?? ''}
                  onChange={(v) => setKeyType(v as 'smartkey' | 'mechanical' | 'both')}
                />
              </div>

              {/* Số lượng chìa (chỉ khi smartkey hoặc both) */}
              {(keyType === 'smartkey' || keyType === 'both') && (
                <div>
                  <label className="label">Số lượng chìa</label>
                  <SegButton
                    options={[
                      { value: 'one', label: '1 chìa' },
                      { value: 'two', label: '2 chìa' },
                      { value: 'damaged', label: 'Có chìa hỏng' },
                    ]}
                    value={smartkeyStatus ?? ''}
                    onChange={(v) => setSmartkeyStatus(v as 'one' | 'two' | 'damaged')}
                  />
                </div>
              )}

              {/* Mức nhiên liệu */}
              <div>
                <label className="label">Mức nhiên liệu</label>
                <div className="grid grid-cols-3 gap-2">
                  {FUEL_LEVEL_ITEMS.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setFuelLevelIdx(idx)}
                      className={`rounded-lg border px-2 py-2 text-center text-xs font-medium transition-colors ${
                        fuelLevelIdx === idx
                          ? 'border-brand-400 bg-brand-500 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Option xe */}
              <div className="space-y-4">
                <OptionRow label="Màn hình" value={screen} onChange={(v) => setScreen(v as ScreenState)} options={[
                  { value: 'normal', label: 'Thường' }, { value: 'android', label: 'Android' }, { value: 'broken', label: 'Hỏng' },
                ]} />
                <OptionRow label="Camera lùi" value={rearCamera} onChange={(v) => setRearCamera(v as CameraState)} options={[
                  { value: 'ok', label: 'OK' }, { value: 'blurry', label: 'Mờ' }, { value: 'broken', label: 'Hỏng' },
                ]} />
                <OptionRow label="Hi-Pass" value={hipass} onChange={(v) => setHipass(v as HipassState)} options={[
                  { value: 'mirror', label: 'Gương' }, { value: 'device', label: 'Thiết bị' }, { value: 'none', label: 'Không có' },
                ]} />
                <OptionRow label="Cảm biến lùi" value={rearSensor} onChange={(v) => setRearSensor(v as SensorState)} options={[
                  { value: 'ok', label: 'OK' }, { value: 'broken', label: 'Hỏng' }, { value: 'none', label: 'Không có' },
                ]} />
                <OptionRow label="Camera hành trình" value={dashcam} onChange={(v) => setDashcam(v as DashcamState)} options={[
                  { value: 'good', label: 'Có thẻ nhớ' }, { value: 'maybe', label: 'Thiếu thẻ nhớ' }, { value: 'none', label: 'Chưa có' },
                ]} />
                <OptionRow label="Điều hòa" value={inputDieuHoa.status?.trim() || 'not_checked'} onChange={(v) => setInputDieuHoa({ status: v as DieuHoaStatus })} options={INPUT_DIEU_HOA_OPTIONS} />
                <SuoiGheRow label="Sưởi ghế" entry={inputSuoiGhe} onChange={(p) => setInputSuoiGhe((prev) => ({ ...prev, ...p }))} />
                <TireCheckRow label="Tình trạng lốp" entry={inputTireState} onChange={(p) => setInputTireState((prev) => ({ ...prev, ...p }))} />
                <OptionRow label="Bơm lốp chưa?" value={inputTireInflated} onChange={(v) => setInputTireInflated(v as TireInflatedStatus)} options={TIRE_INFLATED_OPTIONS} />
                <OptionRow label="Kiểm tra lọc gió trong" value={cabinAirFilter?.trim() || 'not_checked'} onChange={(v) => setCabinAirFilter(v as CabinAirFilterStatus)} options={CABIN_AIR_FILTER_OPTIONS} />
                <OptionRow label="Kiểm tra dầu máy" value={engineOilLevel?.trim() || 'not_checked'} onChange={(v) => setEngineOilLevel(v as EngineOilLevelStatus)} options={ENGINE_OIL_LEVEL_OPTIONS} />
                <OptionRow label="Kiểm tra lọc gió dầu máy" value={engineAirFilter?.trim() || 'not_checked'} onChange={(v) => setEngineAirFilter(v as EngineAirFilterStatus)} options={ENGINE_AIR_FILTER_OPTIONS} />
                <OptionRow label="Đèn (Pha, Cốt, Cảnh báo, Phanh)" value={inputDenPhaCot?.trim() || 'not_checked'} onChange={(v) => setInputDenPhaCot(v as InputEquipmentStatus)} options={inputDenPhaCot === 'none' ? [...EQUIPMENT_INPUT_UNCHECKED_OPTIONS, { value: 'none', label: 'Không có' }] : EQUIPMENT_INPUT_UNCHECKED_OPTIONS} />
                <OptionRow label="Motor Gương, Nút bấm" value={inputMotorGuongNutBam?.trim() || 'not_checked'} onChange={(v) => setInputMotorGuongNutBam(v as InputEquipmentStatus)} options={inputMotorGuongNutBam === 'none' ? [...EQUIPMENT_INPUT_UNCHECKED_OPTIONS, { value: 'none', label: 'Không có' }] : EQUIPMENT_INPUT_UNCHECKED_OPTIONS} />
                <OptionRow label="Cửa sổ" value={inputCuaSo?.trim() || 'not_checked'} onChange={(v) => setInputCuaSo(v as InputEquipmentStatus)} options={inputCuaSo === 'none' ? [...EQUIPMENT_INPUT_UNCHECKED_OPTIONS, { value: 'none', label: 'Không có' }] : EQUIPMENT_INPUT_UNCHECKED_OPTIONS} />
                <OptionRow label="Ghế chỉnh điện" value={inputGheChinhDien} onChange={(v) => setInputGheChinhDien(v as CheckOutStatus)} options={EQUIPMENT_INPUT_OPTIONS} />
              </div>

              {/* Battery Check - Đầu vào */}
              <BatteryCheck soh={inputAcquySOH} soc={inputAcquySOC} pickerOpen={inputAcquyPickerOpen} onSOHChange={setInputAcquySOH} onSOCChange={setInputAcquySOC} onPickerOpen={setInputAcquyPickerOpen} />

              {/* Nội thất */}
              <div className="mb-1 mt-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Nội thất</div>
              <InteriorRow label="Ghế lái" entry={interior.driverSeat} onChange={(p) => updateInterior('driverSeat', p)} />
              <InteriorRow label="Ghế phụ" entry={interior.passengerSeat} onChange={(p) => updateInterior('passengerSeat', p)} />
              <InteriorRow label="Hàng ghế sau" entry={interior.rearSeat} onChange={(p) => updateInterior('rearSeat', p)} />

              <div className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Ngoại thất</div>

              {paintCount > 0 && (
                <button onClick={scrollToExterior} className="w-full rounded-xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-left text-sm font-semibold text-amber-700 transition-all hover:border-amber-400 hover:bg-amber-100 active:scale-98">
                  {paintCount} tấm cần sơn - Click để xem chi tiết
                </button>
              )}

              <div ref={exteriorRef}>
                {EXTERIOR_SPOTS.map(([key, spotLabel]) => (
                  <ExteriorRow
                    key={key}
                    label={spotLabel}
                    spotKey={key}
                    entry={exterior[key]}
                    photos={exteriorPhotos[key] || []}
                    isUploading={uploadingSpot === key}
                    isInitializing={!sheetId}
                    uploadProgressText={spotUploadProgress?.spotKey === key ? `${spotUploadProgress.current}/${spotUploadProgress.total}` : undefined}
                    uploadError={spotUploadError?.spotKey === key ? spotUploadError.message : null}
                    onChange={(p) => updateExterior(key, p)}
                    onUploadPhotos={(files) => handleSpotPhotoUpload(key, files)}
                    onDeletePhoto={(photoKey) => handleSpotPhotoDelete(key, photoKey)}
                    onPreviewPhoto={(url, title) => setPreviewPhoto({ url, title })}
                  />
                ))}
              </div>

              {/* Ghi chú đầu vào */}
              <div>
                <label className="label">Ghi chú</label>
                <textarea className="input min-h-[60px] w-full resize-none" placeholder="Ghi chú thêm..." value={inputNotes} onChange={(e) => setInputNotes(e.target.value)} />
              </div>

              {issueLabels.length > 0 && (
                <div className="rounded-xl border-2 border-blue-200 bg-blue-50 p-4">
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-blue-700">
                    <Wrench size={16} />
                    Nhiệm vụ phát hiện ({issueLabels.length})
                  </div>
                  <ul className="space-y-1">
                    {issueLabels.map((label, i) => (
                      <li key={i}>
                        <button
                          type="button"
                          onClick={() => setShowTaskSummary(true)}
                          className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-sm text-blue-600 hover:bg-blue-100/50 transition-colors text-left"
                        >
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
                          {label.bold ? <strong>{label.text}</strong> : label.text}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {/* ĐẦU RA - 12 hạng mục kiểm tra + Ắc quy */}
          {type === 'out' && (
            <>
              <CollapsibleCard title="Kiểm tra xe">
                <div className="space-y-4">
                  {/* Còn Song nưng không? */}
                  <ConSeongnyeongRow
                    label="Còn Song nưng không?"
                    entry={outCheck.conSeongnyeong}
                    onChange={(p) => updateConSeongnyeong(p)}
                  />

                  {/* Hạn Song nưng */}
                  <div className="rounded-lg border border-slate-100 bg-slate-50/50 px-4 py-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-slate-700">Hạn Song nưng</span>
                      <span className={`text-sm font-semibold ${
                        !vehicle.songNungExpiryDate ? 'text-slate-400' :
                        new Date(vehicle.songNungExpiryDate) < new Date() ? 'text-red-600' : 'text-green-600'
                      }`}>
                        {!vehicle.songNungExpiryDate ? 'Chưa có dữ liệu' :
                         new Date(vehicle.songNungExpiryDate) < new Date() ? 'Hết hạn' : 'Còn hạn'}
                      </span>
                    </div>
                    {vehicle.songNungExpiryDate && (
                      <div className="mt-1 text-xs text-slate-500">
                        Hạn: {new Date(vehicle.songNungExpiryDate).toLocaleDateString('vi-VN')}
                      </div>
                    )}
                  </div>

                  {/* Hạn đăng kiểm */}
                  <div className="rounded-lg border border-slate-100 bg-slate-50/50 px-4 py-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-slate-700">Hạn đăng kiểm</span>
                      <span className={`text-sm font-semibold ${
                        !vehicle.registrationExpiryDate ? 'text-slate-400' :
                        new Date(vehicle.registrationExpiryDate) < new Date() ? 'text-red-600' : 'text-green-600'
                      }`}>
                        {!vehicle.registrationExpiryDate ? 'Chưa có dữ liệu' :
                         new Date(vehicle.registrationExpiryDate) < new Date() ? 'Hết hạn' : 'Còn hạn'}
                      </span>
                    </div>
                    {vehicle.registrationExpiryDate && (
                      <div className="mt-1 text-xs text-slate-500">
                        Hạn: {new Date(vehicle.registrationExpiryDate).toLocaleDateString('vi-VN')}
                      </div>
                    )}
                  </div>

                  {/* Dầu máy */}
                  <DauMayRow
                    label="Dầu máy"
                    entry={outCheck.dauMay}
                    onChange={(p) => updateDauMay(p)}
                  />

                  {/* Nước làm mát */}
                  <NuocLamMatRow
                    label="Nước làm mát"
                    entry={outCheck.nuocLamMat}
                    onChange={(p) => updateNuocLamMat(p)}
                  />

                  {/* Chìa khóa - Đầu ra */}
                  <div>
                    <label className="label">Chìa khóa</label>
                    <SegButton
                      options={[
                        { value: 'smartkey', label: 'Smartkey' },
                        { value: 'mechanical', label: 'Khóa cơ' },
                        { value: 'both', label: 'Cả 2' },
                      ]}
                      value={outKeyType ?? ''}
                      onChange={(v) => setOutKeyType(v as 'smartkey' | 'mechanical' | 'both')}
                    />
                  </div>

                  {(outKeyType === 'smartkey' || outKeyType === 'both') && (
                    <div>
                      <label className="label">Số lượng chìa</label>
                      <SegButton
                        options={[
                          { value: 'one', label: '1 chìa' },
                          { value: 'two', label: '2 chìa' },
                          { value: 'damaged', label: 'Có chìa hỏng' },
                        ]}
                        value={outSmartkeyStatus ?? ''}
                        onChange={(v) => setOutSmartkeyStatus(v as 'one' | 'two' | 'damaged')}
                      />
                    </div>
                  )}

                  {/* Các item generic */}
                  {OUT_CHECK_ITEMS.map(({ key, label }) => (
                    <OutCheckRow
                      key={key}
                      label={label}
                      entry={outCheck[key] as CheckOutItem}
                      onChange={(p) => updateOutCheck(key, p)}
                    />
                  ))}

                  {/* Điều hòa */}
                  <DieuHoaRow
                    label="Điều hòa"
                    entry={outCheck.dieuHoa}
                    onChange={(p) => updateDieuHoa(p)}
                  />

                  {/* Sưởi ghế */}
                  <SuoiGheRow
                    label="Sưởi ghế"
                    entry={outCheck.suoiGhe}
                    onChange={(p) => updateSuoiGhe(p)}
                  />

                  {/* Tình trạng lốp */}
                  <TireCheckRow
                    label="Tình trạng lốp"
                    entry={outTireState}
                    onChange={(p) => setOutTireState((prev) => ({ ...prev, ...p }))}
                  />

                  {/* Bơm lốp chưa? - Đầu ra (lưu độc lập với Đầu vào) */}
                  <OptionRow
                    label="Bơm lốp chưa?"
                    value={outputTireInflated}
                    onChange={(v) => setOutputTireInflated(v as TireInflatedStatus)}
                    options={TIRE_INFLATED_OPTIONS}
                  />
                </div>
              </CollapsibleCard>

              {/* Battery Check - Đầu ra */}
              <BatteryCheck
                soh={acquySOH}
                soc={acquySOC}
                pickerOpen={acquyPickerOpen}
                onSOHChange={setAcquySOH}
                onSOCChange={setAcquySOC}
                onPickerOpen={setAcquyPickerOpen}
              />

              {/* Ghi chú đầu ra */}
              <CollapsibleCard title="Ghi chú thêm">
                <textarea
                  className="input min-h-[80px] w-full resize-none"
                  placeholder="Ngoài ra còn lỗi gì không?"
                  value={outNotes}
                  onChange={(e) => setOutNotes(e.target.value)}
                />
              </CollapsibleCard>

              {/* Tổng kết Đầu ra */}
              {outIssueLabels.length > 0 && (
                <div className="rounded-xl border-2 border-red-200 bg-red-50 p-4">
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-red-700">
                    <Wrench size={16} />
                    Lỗi phát hiện ({outIssueLabels.length}) - Tự động tạo Task
                  </div>
                  <ul className="space-y-1">
                    {outIssueLabels.map((label, i) => (
                      <li key={i}>
                        <button
                          type="button"
						  onClick={() => setShowTaskSummary(true)}
                          className="flex w-full items-start gap-2 rounded px-1 py-0.5 text-sm text-red-600 hover:bg-red-100/50 transition-colors text-left"
                        >
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" />
                          {label.bold ? <strong>{label.text}</strong> : label.text}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
        {/* Buttons */}
        <div className="flex shrink-0 gap-3 border-t border-slate-200 bg-white pt-4">
          <button className="btn-secondary flex-1" onClick={onCancel} type="button" disabled={isSaving}>
            Huỷ
          </button>
          <button className="btn-primary flex-1" onClick={handleSaveAndClose} type="button" disabled={isSaving}>
            {isSaving ? 'Đang lưu...' : `Lưu ${type === 'in' ? 'đầu vào' : 'đầu ra'}`}
          </button>
        </div>
      </div>

      {/* Task Summary Modal */}
      {showTaskSummary && (() => {
        const vehicleTasks = tasks.filter((t) => t.vehicleId === vehicle.id)
        const todoTasks = vehicleTasks.filter((t) => t.status === 'todo' && !t.deferred)
        const deferredTasks = vehicleTasks.filter((t) => t.status === 'todo' && t.deferred)
        const doingTasks = vehicleTasks.filter((t) => t.status === 'doing')
        const doneTasks = vehicleTasks.filter((t) => t.status === 'done')

        const sections = [
          { label: 'Chưa làm', count: todoTasks.length, tasks: todoTasks, icon: '🔧', color: 'text-slate-600', bg: 'bg-slate-50' },
          { label: 'Chưa cần làm ngay', count: deferredTasks.length, tasks: deferredTasks, icon: '📌', color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: 'Đang làm', count: doingTasks.length, tasks: doingTasks, icon: '🟡', color: 'text-orange-600', bg: 'bg-orange-50' },
          { label: 'Đã làm', count: doneTasks.length, tasks: doneTasks, icon: '🟢', color: 'text-green-600', bg: 'bg-green-50' },
        ]

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShowTaskSummary(false)}>
            <div className="mx-4 w-full max-w-lg rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b px-5 py-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">Nhiệm vụ xe {vehicle.plate || '—'}</h3>
                  <p className="mt-0.5 text-xs text-slate-500">{vehicle.model}</p>
                </div>
                <button onClick={() => setShowTaskSummary(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
                  <X size={18} />
                </button>
              </div>
              <div className="max-h-[65vh] overflow-y-auto px-5 py-4 space-y-4">
                {sections.map((section) => (
                  <div key={section.label}>
                    <div className={`flex items-center justify-between rounded-lg px-3 py-2 ${section.bg}`}>
                      <span className={`text-sm font-semibold ${section.color}`}>
                        {section.icon} {section.label}
                      </span>
                      <span className={`text-sm font-bold ${section.color}`}>{section.count}</span>
                    </div>
                    {section.tasks.length > 0 && (
                      <div className="mt-1.5 space-y-1 pl-3">
                        {section.tasks.map((t) => (
                          <div key={t.id} className="flex items-center gap-2 rounded px-2 py-1 text-sm text-slate-700 hover:bg-slate-50">
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />
                            {t.title}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {vehicleTasks.length === 0 && (
                  <div className="py-8 text-center text-sm text-slate-400">Chưa có nhiệm vụ nào</div>
                )}
              </div>
            </div>
          </div>
        )
      })()}

      {/* Photo Preview Modal */}
      {previewPhoto && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/95" onClick={() => setPreviewPhoto(null)}>
          <div className="flex shrink-0 items-center justify-between px-4 py-3 text-white" onClick={(e) => e.stopPropagation()}>
            <span className="text-sm font-medium">{previewPhoto.title}</span>
            <button
              onClick={() => setPreviewPhoto(null)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <X size={18} />
            </button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-3" onClick={(e) => e.stopPropagation()}>
            <img src={previewPhoto.url} className="max-h-full max-w-full object-contain select-none" alt="Preview" />
          </div>
        </div>
      )}
    </>
  )
}

// ====== HELPER COMPONENTS ======

function OptionRow({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string | null | undefined
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <SegButton options={options} value={value} onChange={onChange} />
    </div>
  )
}

function InteriorRow({
  label,
  entry,
  onChange,
}: {
  label: string
  entry: InteriorCheck[keyof InteriorCheck]
  onChange: (p: Partial<InteriorCheck[keyof InteriorCheck]>) => void
}) {
  return (
    <div className="mb-3">
      <label className="label">{label}</label>
      <SegButton options={INTERIOR_OPTIONS} value={entry.condition} onChange={(v) => onChange({ condition: v as InteriorCondition })} />
      <input
        className="input mt-2"
        placeholder="Ghi chú (tuỳ chọn)"
        value={entry.note || ''}
        onChange={(e) => onChange({ note: e.target.value })}
      />
    </div>
  )
}

function ExteriorRow({
  label,
  spotKey,
  entry,
  photos = [],
  isUploading = false,
  isInitializing = false,
  uploadProgressText,
  uploadError,
  onChange,
  onUploadPhotos,
  onDeletePhoto,
  onPreviewPhoto,
}: {
  label: string
  spotKey: ExteriorSpotKey
  entry: { condition: ExteriorCondition }
  photos?: Array<{ key: string; downloadUrl: string }>
  isUploading?: boolean
  isInitializing?: boolean
  uploadProgressText?: string
  uploadError?: string | null
  onChange: (p: { condition: ExteriorCondition }) => void
  onUploadPhotos: (files: File[] | FileList | null) => void
  onDeletePhoto: (key: string) => void
  onPreviewPhoto: (url: string, title: string) => void
}) {
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const hasIssues = entry.condition === 'dent' || entry.condition === 'discolor'

  return (
    <div className={`mb-3 rounded-xl border p-3 transition-colors ${hasIssues ? 'border-amber-200 bg-amber-50/30' : 'border-slate-100 bg-white'}`}>
      <div className="flex items-center justify-between gap-2">
        <label className="text-sm font-medium text-slate-800">{label}</label>
        {photos.length > 0 && (
          <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-600">
            {photos.length} ảnh
          </span>
        )}
      </div>

      <div className="mt-2">
        <SegButton options={EXTERIOR_OPTIONS} value={entry.condition} onChange={(v) => onChange({ condition: v as ExteriorCondition })} />
      </div>

      {/* Photo Controls & Thumbnails */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {/* Hidden inputs for camera and gallery */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const picked = Array.from(e.target.files || [])
            e.target.value = ''
            onUploadPhotos(picked)
          }}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.heic,.heif"
          multiple
          className="hidden"
          onChange={(e) => {
            const picked = Array.from(e.target.files || [])
            e.target.value = ''
            onUploadPhotos(picked)
          }}
        />

        {/* Buttons */}
        <button
          type="button"
          onClick={() => cameraInputRef.current?.click()}
          disabled={isUploading || isInitializing}
          className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 active:scale-95 transition-all disabled:opacity-50"
        >
          <Camera size={13} className="text-brand-600" /> Chụp ảnh
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading || isInitializing}
          className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 active:scale-95 transition-all disabled:opacity-50"
        >
          <ImagePlus size={13} className="text-slate-600" /> Chọn từ máy
        </button>

        {isUploading && (
          <div className="flex items-center gap-1 text-xs text-brand-600 font-medium">
            <Loader2 size={13} className="animate-spin" /> Đang tải{uploadProgressText ? ` (${uploadProgressText})` : '...'}
          </div>
        )}
      </div>

      {uploadError && (
        <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
          {uploadError}
        </div>
      )}

      {/* Thumbnails row */}
      {photos.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-2 pt-1">
          {photos.map((photo, pIdx) => (
            <div
              key={photo.key || pIdx}
              className="group relative h-14 w-14 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 shadow-sm"
            >
              <img
                src={photo.downloadUrl}
                alt={`${label} ${pIdx + 1}`}
                className="h-full w-full cursor-pointer object-cover transition-transform group-hover:scale-105"
                onClick={() => onPreviewPhoto(photo.downloadUrl, `${label} (Ảnh ${pIdx + 1})`)}
                loading="lazy"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  if (confirm('Xác nhận xóa ảnh này?')) {
                    onDeletePhoto(photo.key)
                  }
                }}
                className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-1 text-white hover:bg-red-600 transition-colors"
                title="Xóa ảnh"
              >
                <Trash2 size={10} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function OutCheckRow({
  label,
  entry,
  onChange,
}: {
  label: string
  entry: CheckOutItem
  onChange: (p: Partial<CheckOutItem>) => void
}) {
  const hasError = entry?.status === 'error'

  return (
    <div>
      <label className="label">{label}</label>
      <SegButton
        options={OUT_STATUS_OPTIONS}
        value={entry?.status ?? ''}
        onChange={(v) => onChange({ status: v as CheckOutStatus })}
      />
      {hasError && (
        <input
          className="input mt-2"
          placeholder="Chi tiết lỗi..."
          value={entry?.detail || ''}
          onChange={(e) => onChange({ detail: e.target.value })}
        />
      )}
    </div>
  )
}

// Con Song nưng Row
function ConSeongnyeongRow({
  label,
  entry,
  onChange,
}: {
  label: string
  entry: ConSeongnyeongItem
  onChange: (p: Partial<ConSeongnyeongItem>) => void
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <SegButton
        options={CON_SEONGNYEONG_OPTIONS}
        value={entry?.status ?? ''}
        onChange={(v) => onChange({ status: v as ConSeongnyeongStatus })}
      />
    </div>
  )
}

// Dầu máy Row
function DauMayRow({
  label,
  entry,
  onChange,
}: {
  label: string
  entry: DauMayItem
  onChange: (p: Partial<DauMayItem>) => void
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <SegButton
        options={DAU_MAY_OPTIONS}
        value={entry?.status ?? ''}
        onChange={(v) => onChange({ status: v as DauMayStatus })}
      />
    </div>
  )
}

// Nước làm mát Row
function NuocLamMatRow({
  label,
  entry,
  onChange,
}: {
  label: string
  entry: NuocLamMatItem
  onChange: (p: Partial<NuocLamMatItem>) => void
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <SegButton
        options={NUOC_LAM_MAT_OPTIONS}
        value={entry?.status ?? ''}
        onChange={(v) => onChange({ status: v as NuocLamMatStatus })}
      />
    </div>
  )
}

// Điều hòa Row
function DieuHoaRow({
  label,
  entry,
  onChange,
}: {
  label: string
  entry: DieuHoaItem
  onChange: (p: Partial<DieuHoaItem>) => void
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <SegButton
        options={DIEU_HOA_OPTIONS}
        value={entry?.status ?? ''}
        onChange={(v) => onChange({ status: v as DieuHoaStatus })}
      />
    </div>
  )
}

// Sưởi ghế Row
function SuoiGheRow({
  label,
  entry,
  onChange,
}: {
  label: string
  entry: SuoiGheItem
  onChange: (p: Partial<SuoiGheItem>) => void
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <SegButton
        options={SUOI_GHE_OPTIONS}
        value={entry?.status ?? ''}
        onChange={(v) => onChange({ status: v as SuoiGheStatus })}
      />
    </div>
  )
}

// TIRE STATUS OPTIONS - 3 choices instead of 3
const TIRE_STATUS_OPTIONS: { value: CheckOutStatus; label: string }[] = [
  { value: 'ok', label: 'Còn ngon' },     // good
  { value: 'error', label: 'Hơi mòn' },   // worn
  { value: 'none', label: 'Mòn lắm' },    // badd
]

function TireCheckRow({
  label,
  entry,
  onChange,
}: {
  label: string
  entry: CheckOutItem
  onChange: (p: Partial<CheckOutItem>) => void
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <SegButton
        options={TIRE_STATUS_OPTIONS}
        value={entry?.status ?? ''}
        onChange={(v) => onChange({ status: v as CheckOutStatus })}
      />
    </div>
  )
}

function SummaryStat({
  icon,
  label,
  count,
  tone,
}: {
  icon: React.ReactNode
  label: string
  count: number
  tone: 'green' | 'red' | 'slate' | 'brand'
}) {
  const toneClass =
    tone === 'green'
      ? 'bg-green-50 text-green-600'
      : tone === 'red'
      ? 'bg-red-50 text-red-600'
      : tone === 'brand'
      ? 'bg-brand-50 text-brand-600'
      : 'bg-slate-50 text-slate-600'
  return (
    <div className={`flex items-center gap-2 rounded-xl p-3 ${toneClass}`}>
      <span className="shrink-0">{icon}</span>
      <div>
        <div className="text-xl font-bold">{count}</div>
        <div className="text-xs opacity-80">{label}</div>
      </div>
    </div>
  )
}
