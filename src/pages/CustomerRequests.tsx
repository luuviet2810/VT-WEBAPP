import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Phone,
  RefreshCw,
  Search,
  UserCheck,
  UserSearch,
  Trash2,
} from 'lucide-react'
import VehicleRequestDetailDrawer, {
  ALL_REQUEST_STATUSES,
  REQUEST_STATUS_META,
  formatDateTimeVi,
  formatRequestBrandsSummary,
  formatRequestModelsSummary,
  formatVisaSummary,
} from '../components/VehicleRequestDetailDrawer'
import { Badge } from '../components/ui'
import { CAR_BRAND_CATALOG, formatBudgetRangeDisplay } from '../public/config/carCatalog'
import { deleteVehicleRequests, getVehicleRequests, getVehicleRequestStats } from '../services/vehicleRequest.service'
import { useAuthStore } from '../store/useAuthStore'
import { useStore } from '../store/useStore'
import { useVehicleRequestBadgeStore } from '../store/useVehicleRequestBadgeStore'
import type {
  AdminVehicleRequestItem,
  CarRequestStatus,
  VehicleRequestStats,
} from '../types/vehicleRequest'

const BUDGET_FILTER_PRESETS = [
  { id: 'all', label: 'Mọi ngân sách', min: undefined, max: undefined },
  { id: '0-10', label: 'Dưới 10 triệu ₩', min: 0, max: 10_000_000 },
  { id: '10-20', label: '10 – 20 triệu ₩', min: 10_000_000, max: 20_000_000 },
  { id: '20-30', label: '20 – 30 triệu ₩', min: 20_000_000, max: 30_000_000 },
  { id: '30-100', label: 'Trên 30 triệu ₩', min: 30_000_000, max: 100_000_000 },
] as const

export default function CustomerRequests() {
  const { id: routeRequestId } = useParams<{ id?: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  const isAdmin = useAuthStore((s) => s.currentUser?.role === 'admin')
  const employees = useStore((s) => s.employees)
  const [checkedIds, setCheckedIds] = useState<string[]>([])
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const setBadgeNewCount = useVehicleRequestBadgeStore((s) => s.setNewCount)

  const [stats, setStats] = useState<VehicleRequestStats | null>(null)
  const [items, setItems] = useState<AdminVehicleRequestItem[]>([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalItems, setTotalItems] = useState(0)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<CarRequestStatus | ''>(() => {
    const qsStatus = searchParams.get('status')
    return ALL_REQUEST_STATUSES.includes(qsStatus as CarRequestStatus)
      ? (qsStatus as CarRequestStatus)
      : ''
  })
  const [brandFilter, setBrandFilter] = useState('')
  const [modelFilter, setModelFilter] = useState('')
  const [budgetPresetId, setBudgetPresetId] = useState('all')
  const [assignedFilter, setAssignedFilter] = useState('')

  const [selectedId, setSelectedId] = useState<string | null>(routeRequestId || null)

  useEffect(() => {
    setSelectedId(routeRequestId || null)
  }, [routeRequestId])

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [searchInput])

  const selectedBudgetPreset = useMemo(
    () => BUDGET_FILTER_PRESETS.find((b) => b.id === budgetPresetId) || BUDGET_FILTER_PRESETS[0],
    [budgetPresetId],
  )

  const fetchAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [statsRes, listRes] = await Promise.all([
        getVehicleRequestStats(),
        getVehicleRequests({
          page,
          limit: 20,
          search: debouncedSearch || undefined,
          status: statusFilter || undefined,
          brand: brandFilter || undefined,
          model: modelFilter.trim() || undefined,
          budgetMin: selectedBudgetPreset.min,
          budgetMax: selectedBudgetPreset.max,
          assignedTo: assignedFilter || undefined,
        }),
      ])
      setStats(statsRes)
      setBadgeNewCount(statsRes.newCount)
      setItems(listRes.items)
      setTotalPages(listRes.pagination.totalPages)
      setTotalItems(listRes.pagination.total)
    } catch (err: any) {
      setError(err?.message || 'Không thể tải danh sách khách hàng tìm xe.')
    } finally {
      setLoading(false)
    }
  }, [
    page,
    debouncedSearch,
    statusFilter,
    brandFilter,
    modelFilter,
    selectedBudgetPreset,
    assignedFilter,
    setBadgeNewCount,
  ])

  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  const allVisibleChecked = items.length > 0 && items.every((item) => checkedIds.includes(item.id))
  function toggleAllVisible() {
    const visible = new Set(items.map((item) => item.id))
    setCheckedIds((prev) => allVisibleChecked ? prev.filter((id) => !visible.has(id)) : [...new Set([...prev, ...visible])])
  }
  function toggleChecked(id: string) {
    setCheckedIds((prev) => prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id])
  }
  async function handleDelete(ids: string[], label: string) {
    if (!window.confirm(`Bạn có chắc muốn xóa ${label}? Thao tác này không thể hoàn tác.`)) return
    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteVehicleRequests(ids)
      setCheckedIds((prev) => prev.filter((id) => !ids.includes(id)))
      if (selectedId && ids.includes(selectedId)) handleCloseDetail()
      if (page > 1 && items.every((item) => ids.includes(item.id))) setPage((p) => p - 1)
      else await fetchAll()
    } catch (err: any) {
      setDeleteError(err?.message || 'Không thể xóa yêu cầu.')
    } finally {
      setDeleting(false)
    }
  }

  function handleOpenDetail(id: string) {
    setSelectedId(id)
    navigate(`/khach-hang-tim-xe/${id}`, { replace: true })
  }

  function handleCloseDetail() {
    setSelectedId(null)
    if (routeRequestId) {
      navigate('/khach-hang-tim-xe', { replace: true })
    }
  }

  function applyStatusFilter(nextStatus: CarRequestStatus | '') {
    setStatusFilter(nextStatus)
    setPage(1)
    if (nextStatus) {
      setSearchParams({ status: nextStatus }, { replace: true })
    } else {
      setSearchParams({}, { replace: true })
    }
  }

  function resetFilters() {
    setSearchInput('')
    setDebouncedSearch('')
    applyStatusFilter('')
    setBrandFilter('')
    setModelFilter('')
    setBudgetPresetId('all')
    setAssignedFilter('')
    setPage(1)
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <UserSearch className="text-brand-600" size={24} />
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
              Khách hàng tìm xe
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Tiếp nhận nhu cầu tìm xe từ Public Web, theo dõi tư vấn và gợi ý xe sẵn bán.
          </p>
        </div>

        <button
          type="button"
          data-testid="refresh-customer-requests-btn"
          onClick={fetchAll}
          disabled={loading}
          className="btn-secondary"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Dashboard Thống kê thực từ DB */}
      <section
        data-testid="customer-requests-stats"
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <button
          type="button"
          onClick={() => applyStatusFilter(statusFilter === 'new' ? '' : 'new')}
          className={`card p-4 text-left transition hover:border-red-300 ${
            statusFilter === 'new' ? 'ring-2 ring-red-500/30 border-red-400' : ''
          }`}
        >
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Yêu cầu mới
          </div>
          <div data-testid="stat-new-count" className="mt-1.5 text-2xl font-extrabold text-red-600">
            {stats ? stats.newCount : '—'}
          </div>
          <div className="mt-0.5 text-xs text-slate-400">Chưa tiếp nhận</div>
        </button>

        <div className="card p-4 text-left">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Đang xử lý
          </div>
          <div
            data-testid="stat-processing-count"
            className="mt-1.5 text-2xl font-extrabold text-brand-600"
          >
            {stats ? stats.processingCount : '—'}
          </div>
          <div className="mt-0.5 text-xs text-slate-400">Liên hệ / tìm / giới thiệu</div>
        </div>

        <button
          type="button"
          onClick={() => applyStatusFilter(statusFilter === 'searching' ? '' : 'searching')}
          className={`card p-4 text-left transition hover:border-amber-300 ${
            statusFilter === 'searching' ? 'ring-2 ring-amber-500/30 border-amber-400' : ''
          }`}
        >
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Đang tìm xe
          </div>
          <div
            data-testid="stat-searching-count"
            className="mt-1.5 text-2xl font-extrabold text-amber-600"
          >
            {stats ? stats.searchingCount : '—'}
          </div>
          <div className="mt-0.5 text-xs text-slate-400">Đang đối chiếu kho</div>
        </button>

        <button
          type="button"
          onClick={() => applyStatusFilter(statusFilter === 'won' ? '' : 'won')}
          className={`card p-4 text-left transition hover:border-emerald-300 ${
            statusFilter === 'won' ? 'ring-2 ring-emerald-500/30 border-emerald-400' : ''
          }`}
        >
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Thành công
          </div>
          <div data-testid="stat-won-count" className="mt-1.5 text-2xl font-extrabold text-emerald-600">
            {stats ? stats.wonCount : '—'}
          </div>
          <div className="mt-0.5 text-xs text-slate-400">
            Hủy: {stats ? stats.cancelledCount : '—'} • Tổng: {stats ? stats.totalCount : '—'}
          </div>
        </button>
      </section>

      {/* Tìm kiếm & Bộ lọc */}
      <section className="card p-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              data-testid="requests-search-input"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm tên, SĐT, mã VT-..., hãng hoặc dòng xe..."
              className="input pl-10"
            />
          </div>

          <select
            data-testid="filter-status-select"
            value={statusFilter}
            onChange={(e) => applyStatusFilter(e.target.value as CarRequestStatus | '')}
            className="input"
          >
            <option value="">Tất cả trạng thái</option>
            {ALL_REQUEST_STATUSES.map((st) => (
              <option key={st} value={st}>
                {REQUEST_STATUS_META[st].label}
              </option>
            ))}
          </select>

          <select
            data-testid="filter-brand-select"
            value={brandFilter}
            onChange={(e) => {
              setBrandFilter(e.target.value)
              setPage(1)
            }}
            className="input"
          >
            <option value="">Tất cả hãng xe</option>
            {CAR_BRAND_CATALOG.map((b) => (
              <option key={b.id} value={b.id}>
                {b.shortLabel || b.label}
              </option>
            ))}
            <option value="other">Hãng nhập tay</option>
          </select>

          <select
            data-testid="filter-budget-select"
            value={budgetPresetId}
            onChange={(e) => {
              setBudgetPresetId(e.target.value)
              setPage(1)
            }}
            className="input"
          >
            {BUDGET_FILTER_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="text"
            data-testid="filter-model-input"
            value={modelFilter}
            onChange={(e) => {
              setModelFilter(e.target.value)
              setPage(1)
            }}
            placeholder="Lọc theo dòng xe (vd: K5, Sorento, Cayenne)..."
            className="input"
          />

          <select
            data-testid="filter-assigned-select"
            value={assignedFilter}
            onChange={(e) => {
              setAssignedFilter(e.target.value)
              setPage(1)
            }}
            className="input"
          >
            <option value="">Tất cả nhân viên phụ trách</option>
            <option value="unassigned">Chưa phân công</option>
            {employees
              .filter((e) => !e.disabled)
              .map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
          </select>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Hiển thị {items.length} / {totalItems} yêu cầu
            </span>
            <button type="button" onClick={resetFilters} className="btn-ghost text-xs">
              Xóa bộ lọc
            </button>
          </div>
        </div>
      </section>

      {isAdmin && items.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-slate-600 md:hidden">
            <input type="checkbox" checked={allVisibleChecked} onChange={toggleAllVisible} disabled={deleting} /> Chọn tất cả trên trang
          </label>
          {checkedIds.length > 0 && <button type="button" disabled={deleting} onClick={() => handleDelete(checkedIds, `${checkedIds.length} yêu cầu đã chọn`)} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">Xóa đã chọn ({checkedIds.length})</button>}
        </div>
      )}
      {deleteError && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{deleteError}</div>}

      {/* Trạng thái Loading / Error / Empty / List */}
      {loading && items.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="card h-28 animate-pulse bg-slate-100" />
          ))}
        </div>
      ) : error ? (
        <div className="card border-red-200 bg-red-50 p-6 text-center">
          <AlertCircle className="mx-auto text-red-500" size={32} />
          <p className="mt-2 font-semibold text-red-700">{error}</p>
          <button type="button" onClick={fetchAll} className="btn-secondary mt-3">
            Thử lại
          </button>
        </div>
      ) : items.length === 0 ? (
        <div data-testid="requests-empty-state" className="card p-10 text-center">
          <UserSearch className="mx-auto text-slate-300" size={40} />
          <h3 className="mt-3 text-base font-bold text-slate-800">
            Chưa có yêu cầu tìm xe phù hợp bộ lọc
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Thử xóa bộ lọc hoặc chờ khách hàng gửi nhu cầu từ Public Web.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden" data-testid="requests-mobile-list">
            {items.map((item) => (
              <article
                key={item.id}
                data-testid={`request-card-${item.requestCode}`}
                onClick={() => handleOpenDetail(item.id)}
                className="card cursor-pointer p-4 transition active:scale-[0.99] hover:border-brand-300"
              >
                <div className="flex items-start justify-between gap-2">
                  {isAdmin && <input aria-label={`Chọn ${item.requestCode}`} type="checkbox" className="mt-1 h-4 w-4" checked={checkedIds.includes(item.id)} disabled={deleting} onClick={(e) => e.stopPropagation()} onChange={() => toggleChecked(item.id)} />}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-base font-bold text-slate-900">
                        {item.customerName}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-500">
                        {item.requestCode}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      {formatDateTimeVi(item.createdAt)}
                    </div>
                  </div>
                  <Badge tone={REQUEST_STATUS_META[item.status].tone}>
                    {REQUEST_STATUS_META[item.status].label}
                  </Badge>
                  {isAdmin && <button type="button" aria-label={`Xóa ${item.requestCode}`} disabled={deleting} className="rounded-lg p-2 text-red-600 hover:bg-red-50" onClick={(e) => { e.stopPropagation(); void handleDelete([item.id], `yêu cầu ${item.requestCode}`) }}><Trash2 size={18} /></button>}
                </div>

                {/* Ngân sách nổi bật */}
                <div className="mt-2.5 rounded-xl bg-brand-50 px-3 py-2 text-base font-extrabold text-brand-700">
                  Ngân sách: {formatBudgetRangeDisplay(item.budgetMinKrw, item.budgetMaxKrw)}
                </div>

                <div className="mt-2.5 space-y-1 text-sm text-slate-700">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <Phone size={14} className="text-brand-600" />
                    <span>{item.phoneFormatted}</span>
                  </div>
                  <div className="truncate">
                    <span className="text-slate-500">Xe:</span>{' '}
                    <strong>{formatRequestBrandsSummary(item)}</strong>
                    {item.preferredModels.length > 0 || item.customModel
                      ? ` • ${formatRequestModelsSummary(item)}`
                      : ''}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                    <span
                      className={`font-medium ${
                        item.needsCosigner ? 'text-amber-700 font-semibold' : 'text-slate-600'
                      }`}
                    >
                      Visa: {formatVisaSummary(item)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <UserCheck size={12} />
                      {item.assignedToName || 'Chưa phân công'}
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="card hidden overflow-x-auto md:block" data-testid="requests-desktop-table">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  {isAdmin && <th className="px-4 py-3"><input aria-label="Chọn tất cả yêu cầu trên trang" type="checkbox" checked={allVisibleChecked} onChange={toggleAllVisible} disabled={deleting} /></th>}
                  <th className="px-4 py-3">Khách hàng</th>
                  <th className="px-4 py-3">Số điện thoại</th>
                  <th className="px-4 py-3">Hãng & Dòng xe</th>
                  <th className="px-4 py-3">Ngân sách</th>
                  <th className="px-4 py-3">Visa / Đứng tên</th>
                  <th className="px-4 py-3">Phụ trách</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  {isAdmin && <th className="px-4 py-3"><span className="sr-only">Xóa</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    data-testid={`request-row-${item.requestCode}`}
                    onClick={() => handleOpenDetail(item.id)}
                    className="cursor-pointer transition hover:bg-brand-50/40"
                  >
                    {isAdmin && <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}><input aria-label={`Chọn ${item.requestCode}`} type="checkbox" checked={checkedIds.includes(item.id)} disabled={deleting} onChange={() => toggleChecked(item.id)} /></td>}
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-slate-900">{item.customerName}</div>
                      <div className="mt-0.5 text-xs text-slate-400">
                        {item.requestCode} • {formatDateTimeVi(item.createdAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-800 whitespace-nowrap">
                      {item.phoneFormatted}
                    </td>
                    <td className="px-4 py-3.5 max-w-[230px]">
                      <div className="font-semibold text-slate-800 truncate">
                        {formatRequestBrandsSummary(item)}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {formatRequestModelsSummary(item)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="inline-block rounded-lg bg-brand-50 px-2.5 py-1 text-sm font-extrabold text-brand-700">
                        {formatBudgetRangeDisplay(item.budgetMinKrw, item.budgetMaxKrw)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {item.needsCosigner ? (
                        <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-800">
                          Nhờ đứng tên hộ
                        </span>
                      ) : (
                        <span className="font-medium text-slate-700">{formatVisaSummary(item)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {item.assignedToName || 'Chưa phân công'}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <Badge tone={REQUEST_STATUS_META[item.status].tone}>
                        {REQUEST_STATUS_META[item.status].label}
                      </Badge>
                    </td>
                    {isAdmin && <td className="px-4 py-3.5"><button type="button" aria-label={`Xóa ${item.requestCode}`} disabled={deleting} className="rounded-lg p-2 text-red-600 hover:bg-red-50" onClick={(e) => { e.stopPropagation(); void handleDelete([item.id], `yêu cầu ${item.requestCode}`) }}><Trash2 size={18} /></button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs font-medium text-slate-500">
                Trang {page} / {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="btn-secondary px-3 py-2"
                >
                  <ChevronLeft size={16} />
                  <span>Trước</span>
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="btn-secondary px-3 py-2"
                >
                  <span>Sau</span>
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <VehicleRequestDetailDrawer
        requestId={selectedId}
        employees={employees}
        onClose={handleCloseDetail}
        onUpdated={fetchAll}
      />
    </div>
  )
}
