import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MessageSquarePlus,
  Phone,
  Search,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react'
import {
  BRAND_BY_ID,
  FUEL_OPTIONS,
  KRW_NUMBER_FORMATTER,
  PAYMENT_OPTIONS,
  SEAT_OPTIONS,
  formatBudgetRangeDisplay,
  parseModelKey,
} from '../public/config/carCatalog'
import {
  addVehicleRequestNote,
  assignVehicleRequest,
  getVehicleRequestDetail,
  getVehicleRequestMatches,
  updateVehicleRequestStatus,
} from '../services/vehicleRequest.service'
import type { Employee } from '../types'
import type {
  AdminVehicleRequestItem,
  CarRequestStatus,
  MatchedVehicleItem,
  VehicleRequestDetailResponse,
  VehicleRequestLogItem,
  VehicleRequestMatchesResponse,
} from '../types/vehicleRequest'
import { Badge } from './ui'

export const REQUEST_STATUS_META: Record<
  CarRequestStatus,
  { label: string; tone: 'blue' | 'orange' | 'purple' | 'green' | 'slate' | 'red' }
> = {
  new: { label: 'Mới', tone: 'red' },
  contacted: { label: 'Đã liên hệ', tone: 'blue' },
  searching: { label: 'Đang tìm xe', tone: 'orange' },
  suggested: { label: 'Đã giới thiệu xe', tone: 'purple' },
  won: { label: 'Thành công', tone: 'green' },
  cancelled: { label: 'Hủy', tone: 'slate' },
}

export const ALL_REQUEST_STATUSES: CarRequestStatus[] = [
  'new',
  'contacted',
  'searching',
  'suggested',
  'won',
  'cancelled',
]

export function formatRequestBrandsSummary(item: AdminVehicleRequestItem): string {
  const parts: string[] = []
  for (const b of item.preferredBrands) {
    if (b === 'any') return 'Không quan trọng'
    if (b === 'other') {
      if (item.customBrand) parts.push(`Khác: ${item.customBrand}`)
    } else {
      parts.push(BRAND_BY_ID[b]?.shortLabel || BRAND_BY_ID[b]?.label || b)
    }
  }
  if (parts.length === 0 && item.customBrand) {
    parts.push(`Khác: ${item.customBrand}`)
  }
  return parts.length > 0 ? parts.join(', ') : 'Chưa chọn'
}

export function formatRequestModelsSummary(item: AdminVehicleRequestItem): string {
  const parts: string[] = []
  for (const m of item.preferredModels) {
    if (m === 'any') return 'Không quan trọng'
    if (m === 'other') {
      if (item.customModel) parts.push(`Khác: ${item.customModel}`)
    } else {
      const parsed = parseModelKey(m)
      parts.push(parsed ? parsed.modelName : m)
    }
  }
  if (parts.length === 0 && item.customModel) {
    parts.push(`Khác: ${item.customModel}`)
  }
  return parts.length > 0 ? parts.join(', ') : 'Chưa chọn'
}

export function formatSeatLabel(seatPreference: string | null): string {
  if (!seatPreference) return 'Chưa chọn'
  return SEAT_OPTIONS.find((s) => s.value === seatPreference)?.label || seatPreference
}

export function formatFuelsLabel(fuels: string[]): string {
  if (!fuels || fuels.length === 0) return 'Chưa chọn'
  if (fuels.includes('any')) return 'Không quan trọng'
  return fuels
    .map((f) => FUEL_OPTIONS.find((o) => o.value === f)?.label || f)
    .join(', ')
}

export function formatPaymentLabel(method: AdminVehicleRequestItem['paymentMethod']): string {
  if (!method) return 'Chưa chọn'
  return PAYMENT_OPTIONS.find((p) => p.value === method)?.label || method
}

export function formatVisaSummary(item: AdminVehicleRequestItem): string {
  if (item.needsCosigner) return 'Nhờ người đứng tên hộ'
  if (!item.visaType) return 'Chưa cung cấp'
  if (item.visaType === 'KR_CITIZEN') return 'Quốc tịch'
  if (item.visaType === 'prefer_not_to_say') return 'Không cung cấp'
  if (item.visaType === 'other') return item.customVisa ? `Visa khác (${item.customVisa})` : 'Visa khác'
  return item.visaType
}

export function formatDateTimeVi(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function MatchedVehicleCard({ v }: { v: MatchedVehicleItem }) {
  const statusTag = v.isComingSoon
    ? { text: 'Sắp về', cls: 'bg-amber-100 text-amber-700' }
    : v.isPublic
      ? { text: 'Đang đăng Web', cls: 'bg-emerald-100 text-emerald-700' }
      : { text: 'Trong kho (chưa đăng Web)', cls: 'bg-slate-100 text-slate-600' }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-900">
              {v.brand ? `${v.brand} ` : ''}
              {v.model}
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
              {v.plate}
            </span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusTag.cls}`}>
              {statusTag.text}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
            {v.year && <span>Đời {v.year}</span>}
            {v.fuelType && <span>• {v.fuelType}</span>}
            {v.mileage && <span>• {v.mileage}</span>}
            {v.color && <span>• {v.color}</span>}
          </div>
        </div>
        <div className="text-right">
          {v.sellPrice != null && v.sellPrice > 0 ? (
            <div className="text-sm font-bold text-brand-700">
              {KRW_NUMBER_FORMATTER.format(v.sellPrice)} ₩
            </div>
          ) : (
            <div className="text-xs font-semibold text-amber-600">Chưa cập nhật giá</div>
          )}
          <Link
            to={`/xe/${v.id}`}
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
          >
            <span>Mở xe</span>
            <ExternalLink size={12} />
          </Link>
        </div>
      </div>

      {v.matchReasons.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {v.matchReasons.map((reason, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700"
            >
              <CheckCircle2 size={11} />
              {reason}
            </span>
          ))}
        </div>
      )}

      {v.mismatchReasons.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {v.mismatchReasons.map((reason, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700"
            >
              <AlertTriangle size={11} />
              {reason}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

interface Props {
  requestId: string | null
  employees: Employee[]
  onClose: () => void
  onUpdated: () => void
}

export default function VehicleRequestDetailDrawer({
  requestId,
  employees,
  onClose,
  onUpdated,
}: Props) {
  const [detail, setDetail] = useState<VehicleRequestDetailResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [actionBusy, setActionBusy] = useState(false)
  const [actionMsg, setActionMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const [noteInput, setNoteInput] = useState('')
  const [showNoteForm, setShowNoteForm] = useState(false)

  const [showMatches, setShowMatches] = useState(false)
  const [matchesLoading, setMatchesLoading] = useState(false)
  const [matchesError, setMatchesError] = useState<string | null>(null)
  const [matchesData, setMatchesData] = useState<VehicleRequestMatchesResponse | null>(null)

  async function loadDetail(id: string) {
    setLoading(true)
    setError(null)
    try {
      const res = await getVehicleRequestDetail(id)
      setDetail(res)
    } catch (err: any) {
      setError(err?.message || 'Không thể tải chi tiết yêu cầu.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!requestId) {
      setDetail(null)
      setMatchesData(null)
      setShowMatches(false)
      setShowNoteForm(false)
      setActionMsg(null)
      return
    }
    setMatchesData(null)
    setShowMatches(false)
    setShowNoteForm(false)
    setNoteInput('')
    setActionMsg(null)
    loadDetail(requestId)
  }, [requestId])

  useEffect(() => {
    if (!requestId) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [requestId, onClose])

  if (!requestId) return null

  const item = detail?.request
  const logs: VehicleRequestLogItem[] = detail?.logs || []

  async function handleStatusChange(nextStatus: CarRequestStatus) {
    if (!item || actionBusy || item.status === nextStatus) return
    setActionBusy(true)
    setActionMsg(null)
    try {
      const updated = await updateVehicleRequestStatus(item.id, nextStatus)
      setDetail(updated)
      setActionMsg({
        kind: 'ok',
        text: `Đã cập nhật trạng thái sang "${REQUEST_STATUS_META[nextStatus].label}".`,
      })
      onUpdated()
    } catch (err: any) {
      setActionMsg({ kind: 'err', text: err?.message || 'Cập nhật trạng thái thất bại.' })
    } finally {
      setActionBusy(false)
    }
  }

  async function handleAssignChange(nextUserId: string) {
    if (!item || actionBusy) return
    const targetId = nextUserId || null
    if ((item.assignedTo || null) === targetId) return
    setActionBusy(true)
    setActionMsg(null)
    try {
      const updated = await assignVehicleRequest(item.id, targetId)
      setDetail(updated)
      setActionMsg({ kind: 'ok', text: 'Đã cập nhật nhân viên phụ trách.' })
      onUpdated()
    } catch (err: any) {
      setActionMsg({ kind: 'err', text: err?.message || 'Phân công nhân viên thất bại.' })
    } finally {
      setActionBusy(false)
    }
  }

  async function handleSubmitNote(e: React.FormEvent) {
    e.preventDefault()
    if (!item || actionBusy || !noteInput.trim()) return
    setActionBusy(true)
    setActionMsg(null)
    try {
      const updated = await addVehicleRequestNote(item.id, noteInput.trim())
      setDetail(updated)
      setNoteInput('')
      setShowNoteForm(false)
      setActionMsg({ kind: 'ok', text: 'Đã lưu ghi chú tư vấn.' })
      onUpdated()
    } catch (err: any) {
      setActionMsg({ kind: 'err', text: err?.message || 'Lưu ghi chú thất bại.' })
    } finally {
      setActionBusy(false)
    }
  }

  async function handleFindMatches() {
    if (!item) return
    setShowMatches(true)
    setMatchesLoading(true)
    setMatchesError(null)
    try {
      const res = await getVehicleRequestMatches(item.id)
      setMatchesData(res)
    } catch (err: any) {
      setMatchesError(err?.message || 'Không thể tìm xe phù hợp lúc này.')
    } finally {
      setMatchesLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]" onClick={onClose} />

      <div
        data-testid="vehicle-request-detail-drawer"
        className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-slate-50 shadow-2xl animate-slide-in-right"
      >
        {/* Header */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-bold text-slate-900">
                {item ? item.customerName : 'Chi tiết yêu cầu tìm xe'}
              </h2>
              {item && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                  {item.requestCode}
                </span>
              )}
              {item && (
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                    item.siteId ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {item.siteId ? (item.siteName || 'Đối tác') : 'DXEHAN'}
                </span>
              )}
              {item && (
                <Badge tone={REQUEST_STATUS_META[item.status].tone}>
                  {REQUEST_STATUS_META[item.status].label}
                </Badge>
              )}
            </div>
            {item && (
              <p className="mt-0.5 text-xs text-slate-500">
                Gửi lúc {formatDateTimeVi(item.createdAt)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết"
            className="btn-icon shrink-0"
          >
            <X size={20} />
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 sm:p-6">
          {loading && (
            <div className="card flex items-center justify-center gap-2 p-10 text-slate-500">
              <Loader2 size={20} className="animate-spin text-brand-600" />
              <span>Đang tải thông tin khách hàng...</span>
            </div>
          )}

          {!loading && error && (
            <div className="card border-red-200 bg-red-50 p-5 text-sm text-red-700">
              <p className="font-semibold">{error}</p>
              <button
                type="button"
                onClick={() => loadDetail(requestId)}
                className="btn-secondary mt-3"
              >
                Thử lại
              </button>
            </div>
          )}

          {!loading && item && (
            <>
              {actionMsg && (
                <div
                  data-testid="detail-action-toast"
                  className={`rounded-xl border px-4 py-2.5 text-sm font-medium ${
                    actionMsg.kind === 'ok'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-red-200 bg-red-50 text-red-700'
                  }`}
                >
                  {actionMsg.text}
                </div>
              )}

              {/* Thao tác nhanh Mobile-First (nút lớn >= 44px) */}
              <section className="card p-4">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Thao tác nhanh
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <a
                    data-testid="quick-call-link"
                    href={`tel:${item.phoneNormalized}`}
                    className="btn-primary w-full justify-center"
                  >
                    <Phone size={18} />
                    <span>Gọi khách ({item.phoneFormatted})</span>
                  </a>

                  <button
                    type="button"
                    data-testid="quick-find-matches-btn"
                    onClick={handleFindMatches}
                    className="btn-secondary w-full justify-center border-brand-200 bg-brand-50/70 text-brand-700 hover:bg-brand-100"
                  >
                    <Search size={18} />
                    <span>Tìm xe phù hợp</span>
                  </button>

                  <button
                    type="button"
                    data-testid="quick-toggle-note-btn"
                    onClick={() => setShowNoteForm((v) => !v)}
                    className="btn-secondary w-full justify-center"
                  >
                    <MessageSquarePlus size={18} />
                    <span>Ghi chú tư vấn</span>
                  </button>
                </div>

                {/* Form nhập ghi chú */}
                {showNoteForm && (
                  <form onSubmit={handleSubmitNote} className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                    <textarea
                      data-testid="note-textarea"
                      rows={3}
                      maxLength={500}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Nhập nội dung đã tư vấn, phản hồi của khách hoặc hẹn xem xe..."
                      className="input resize-none"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-400">{noteInput.length}/500</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setShowNoteForm(false)}
                          className="btn-ghost"
                        >
                          Đóng
                        </button>
                        <button
                          type="submit"
                          data-testid="save-note-btn"
                          disabled={actionBusy || !noteInput.trim()}
                          className="btn-primary"
                        >
                          {actionBusy ? 'Đang lưu...' : 'Lưu ghi chú'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {/* Cập nhật trạng thái */}
                <div className="mt-4 border-t border-slate-100 pt-3.5">
                  <div className="mb-2 text-xs font-semibold text-slate-600">
                    Cập nhật trạng thái (chỉ thay đổi khi bạn bấm chọn)
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {ALL_REQUEST_STATUSES.map((st) => {
                      const active = item.status === st
                      return (
                        <button
                          key={st}
                          type="button"
                          data-testid={`status-btn-${st}`}
                          disabled={actionBusy}
                          onClick={() => handleStatusChange(st)}
                          className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-semibold transition-all ${
                            active
                              ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {REQUEST_STATUS_META[st].label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Phân công nhân viên */}
                <div className="mt-4 border-t border-slate-100 pt-3.5">
                  <label
                    htmlFor="assign-staff-select"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-600"
                  >
                    <UserCheck size={14} />
                    <span>Phân công nhân viên phụ trách</span>
                  </label>
                  <select
                    id="assign-staff-select"
                    data-testid="assign-staff-select"
                    disabled={actionBusy}
                    value={item.assignedTo || ''}
                    onChange={(e) => handleAssignChange(e.target.value)}
                    className="input min-h-[44px]"
                  >
                    <option value="">-- Chưa phân công --</option>
                    {employees
                      .filter((emp) => !emp.disabled)
                      .map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name}
                          {emp.isAdmin ? ' (Admin)' : ''}
                        </option>
                      ))}
                  </select>
                </div>
              </section>

              {/* Kết quả Gợi ý xe phù hợp */}
              {showMatches && (
                <section data-testid="matches-panel" className="card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Car size={18} className="text-brand-600" />
                      <h3 className="text-base font-bold text-slate-900">
                        Xe đang sẵn bán phù hợp
                      </h3>
                    </div>
                    {matchesData && (
                      <span className="text-xs font-medium text-slate-500">
                        Đã quét {matchesData.totalAvailableChecked} xe sẵn bán
                      </span>
                    )}
                  </div>

                  {matchesLoading && (
                    <div className="flex items-center gap-2 py-4 text-sm text-slate-500">
                      <Loader2 size={16} className="animate-spin text-brand-600" />
                      <span>Đang đối chiếu kho xe thực tế...</span>
                    </div>
                  )}

                  {matchesError && (
                    <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                      {matchesError}
                    </div>
                  )}

                  {!matchesLoading && matchesData && (
                    <>
                      {matchesData.seatVerificationNote && (
                        <div
                          data-testid="seat-verification-note"
                          className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800"
                        >
                          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                          <span>{matchesData.seatVerificationNote}</span>
                        </div>
                      )}

                      <div>
                        <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-700">
                          {matchesData.seatVerificationRequired
                            ? `Phù hợp tiêu chí xe & giá — cần đối chiếu số chỗ (${matchesData.matchedVehicles.length})`
                            : `Phù hợp đầy đủ (${matchesData.matchedVehicles.length})`}
                        </h4>
                        {matchesData.matchedVehicles.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-slate-200 p-3 text-sm text-slate-500">
                            Chưa có xe sẵn bán khớp hoàn toàn tất cả tiêu chí đã chọn.
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {matchesData.matchedVehicles.map((v) => (
                              <MatchedVehicleCard key={v.id} v={v} />
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-700">
                          Gần phù hợp ({matchesData.nearMatchedVehicles.length})
                        </h4>
                        {matchesData.nearMatchedVehicles.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-slate-200 p-3 text-sm text-slate-500">
                            Không có xe gần phù hợp trong kho sẵn bán.
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {matchesData.nearMatchedVehicles.map((v) => (
                              <MatchedVehicleCard key={v.id} v={v} />
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </section>
              )}

              {/* Thông tin khách hàng */}
              <section className="card p-4">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Thông tin liên hệ & Visa
                </h3>
                <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-slate-500">Họ và tên</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">{item.customerName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Số điện thoại</dt>
                    <dd className="mt-0.5 font-semibold text-brand-700">
                      <a href={`tel:${item.phoneNormalized}`} className="hover:underline">
                        {item.phoneFormatted}
                      </a>{' '}
                      <span className="text-xs font-normal text-slate-400">
                        ({item.phoneNormalized})
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Loại Visa</dt>
                    <dd className="mt-0.5 font-medium text-slate-900">
                      {item.needsCosigner
                        ? 'Không khai báo riêng (chọn đứng tên hộ)'
                        : formatVisaSummary(item)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Nhu cầu nhờ người đứng tên hộ</dt>
                    <dd className="mt-0.5 font-medium">
                      {item.needsCosigner ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                          Có — Cần tư vấn đứng tên hộ
                        </span>
                      ) : (
                        <span className="text-slate-600">Không</span>
                      )}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Chi tiết nhu cầu tìm xe */}
              <section className="card p-4">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Nhu cầu tìm xe chi tiết
                </h3>

                <div className="mb-4 rounded-xl bg-brand-50/80 p-3.5 border border-brand-100">
                  <div className="text-xs font-medium text-brand-700">Khoảng ngân sách</div>
                  <div className="mt-0.5 text-xl font-extrabold text-brand-800">
                    {formatBudgetRangeDisplay(item.budgetMinKrw, item.budgetMaxKrw)}
                  </div>
                  <div className="mt-0.5 text-xs text-brand-600">
                    {KRW_NUMBER_FORMATTER.format(item.budgetMinKrw)} ₩ –{' '}
                    {KRW_NUMBER_FORMATTER.format(item.budgetMaxKrw)} ₩
                  </div>
                </div>

                <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-slate-500">Số chỗ mong muốn</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {formatSeatLabel(item.seatPreference)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Nhiên liệu</dt>
                    <dd className="mt-0.5 font-medium text-slate-900">
                      {formatFuelsLabel(item.fuelPreferences)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Các hãng đã chọn</dt>
                    <dd className="mt-0.5 font-medium text-slate-900">
                      {formatRequestBrandsSummary(item)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Các dòng xe đã chọn</dt>
                    <dd className="mt-0.5 font-medium text-slate-900">
                      {formatRequestModelsSummary(item)}
                    </dd>
                  </div>
                  {(item.customBrand || item.customModel) && (
                    <div className="sm:col-span-2 rounded-xl bg-slate-50 p-3 border border-slate-200/70">
                      <dt className="text-xs font-semibold text-slate-500">
                        Nội dung hãng / dòng xe khách nhập tay
                      </dt>
                      <dd className="mt-1 text-sm text-slate-800 space-y-0.5">
                        {item.customBrand && (
                          <div>
                            Hãng nhập tay: <strong>{item.customBrand}</strong>
                          </div>
                        )}
                        {item.customModel && (
                          <div>
                            Dòng xe nhập tay: <strong>{item.customModel}</strong>
                          </div>
                        )}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs text-slate-500">Phương thức thanh toán</dt>
                    <dd className="mt-0.5 font-medium text-slate-900">
                      {formatPaymentLabel(item.paymentMethod)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Số tiền trả trước</dt>
                    <dd className="mt-0.5 font-medium text-slate-900">
                      {item.paymentMethod === 'downpayment_installment' &&
                      item.downPaymentKrw != null
                        ? `${KRW_NUMBER_FORMATTER.format(item.downPaymentKrw)} ₩`
                        : '—'}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-slate-500">Yêu cầu thêm của khách</dt>
                    <dd className="mt-1 rounded-xl bg-slate-50 p-3 text-sm text-slate-800 whitespace-pre-wrap">
                      {item.customerNote || 'Không có ghi chú thêm'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Nhân viên phụ trách</dt>
                    <dd className="mt-0.5 font-medium text-slate-900">
                      {item.assignedToName || 'Chưa phân công'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Đồng ý quyền riêng tư</dt>
                    <dd className="mt-0.5 text-xs text-slate-600">
                      Đã đồng ý ({item.privacyPolicyVersion}) • {formatDateTimeVi(item.consentAt)}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Lịch sử tư vấn */}
              <section className="card p-4">
                <div className="mb-3 flex items-center gap-2">
                  <Clock size={16} className="text-slate-400" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Lịch sử tư vấn & thay đổi trạng thái ({logs.length})
                  </h3>
                </div>

                {logs.length === 0 ? (
                  <p className="text-sm text-slate-500">Chưa có lịch sử ghi nhận.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {logs.map((l) => (
                      <li
                        key={l.id}
                        className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800">{l.actorName}</span>
                          <span className="text-xs text-slate-400">
                            {formatDateTimeVi(l.createdAt)}
                          </span>
                        </div>

                        <div className="mt-1 text-slate-700">
                          {l.action === 'created' && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-700">
                              <Sparkles size={12} /> Khách gửi yêu cầu tìm xe mới
                            </span>
                          )}

                          {l.action === 'status_change' && l.fromStatus && l.toStatus && (
                            <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
                              <span>Đổi trạng thái:</span>
                              <Badge tone={REQUEST_STATUS_META[l.fromStatus].tone}>
                                {REQUEST_STATUS_META[l.fromStatus].label}
                              </Badge>
                              <span>→</span>
                              <Badge tone={REQUEST_STATUS_META[l.toStatus].tone}>
                                {REQUEST_STATUS_META[l.toStatus].label}
                              </Badge>
                            </div>
                          )}

                          {l.action === 'assign_change' && (
                            <div className="text-xs font-medium text-slate-700">
                              {l.note || 'Thay đổi nhân viên phụ trách'}
                            </div>
                          )}

                          {l.action === 'note' && l.note && (
                            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
                              {l.note}
                            </p>
                          )}

                          {l.action === 'status_change' && l.note && (
                            <p className="mt-1.5 whitespace-pre-wrap text-xs text-slate-600">
                              Ghi chú: {l.note}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
