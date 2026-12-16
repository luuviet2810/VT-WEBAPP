import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  AlertCircle,
  BarChart3,
  Car,
  Clock,
  Eye,
  Globe2,
  Loader2,
  MousePointerClick,
  RefreshCw,
  Send,
  Smartphone,
  TrendingUp,
  Users,
} from 'lucide-react'
import { apiGet } from '../services/api.client'

export interface WebsiteAnalyticsReport {
  range: { preset: string; fromDate: string; toDate: string; tz: string }
  hasData: boolean
  pendingMigration?: boolean
  trackingStartDate: string | null
  retentionDays: number
  summary: {
    estimatedUniqueVisitors: number
    totalPageViews: number
    sessions: number
    estimatedActiveVisitors: number
    vehicleDetailViews: number
    upcomingVehicleViews: number
    contactClicks: number
    contactBreakdown: {
      hotline: number
      facebook: number
      tiktok: number
      messenger: number
      zalo: number
    }
    requestFormOpens: number
    submittedRequests: number
    conversionRate: number
    formCompletionRate: number
  }
  trends: Array<{
    date: string
    pageViews: number
    sessions: number
    uniqueVisitors: number
    vehicleViews: number
    contactClicks: number
    submittedRequests: number
  }>
  trafficSources: Array<{ source: string; sessions: number; pageViews: number }>
  devices: { mobile: number; tablet: number; desktop: number }
  topVehicles: Array<{ vehicleId: string; model: string; brand: string | null; year: number | null; views: number }>
  peakHours: Array<{ hour: number; pageViews: number; sessions: number }>
  siteComparison?: Array<{
    siteKey: string
    siteName: string
    sessions: number
    pageViews: number
    uniqueVisitors: number
    contactClicks: number
    submittedRequests: number
    conversionRate: number
  }>
}

type Preset = 'today' | 'yesterday' | '7d' | '30d' | '90d' | 'custom'

const PRESET_OPTIONS: { id: Preset; label: string }[] = [
  { id: 'today', label: 'Hôm nay' },
  { id: 'yesterday', label: 'Hôm qua' },
  { id: '7d', label: '7 ngày' },
  { id: '30d', label: '30 ngày' },
  { id: '90d', label: '90 ngày' },
  { id: 'custom', label: 'Tuỳ chỉnh' },
]

function formatSeoulDateTime(iso: string | null): string {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

interface WebsiteAnalyticsPanelProps {
  endpointBase: string // e.g. `/api/partner/sites/1/analytics` or `/api/branding/analytics?siteKey=all`
  title?: string
}

export default function WebsiteAnalyticsPanel({ endpointBase, title = 'Thống kê hiệu suất website' }: WebsiteAnalyticsPanelProps) {
  const [preset, setPreset] = useState<Preset>('7d')
  const [customFrom, setCustomFrom] = useState(() => new Date(Date.now() - 6 * 86400_000).toISOString().slice(0, 10))
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10))
  const [report, setReport] = useState<WebsiteAnalyticsReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadAnalytics = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const sep = endpointBase.includes('?') ? '&' : '?'
      const qs =
        preset === 'custom'
          ? `preset=custom&from=${encodeURIComponent(customFrom)}&to=${encodeURIComponent(customTo)}&tz=Asia%2FSeoul`
          : `preset=${encodeURIComponent(preset)}&tz=Asia%2FSeoul`
      const data = await apiGet<WebsiteAnalyticsReport>(`${endpointBase}${sep}${qs}`, { timeoutMs: 15000 })
      setReport(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu thống kê.')
    } finally {
      setLoading(false)
    }
  }, [endpointBase, preset, customFrom, customTo])

  useEffect(() => {
    void loadAnalytics()
  }, [loadAnalytics])

  const totalDeviceSessions = report ? report.devices.mobile + report.devices.tablet + report.devices.desktop : 0
  const maxTrendViews = report ? Math.max(1, ...report.trends.map((t) => t.pageViews)) : 1
  const maxHourViews = report ? Math.max(1, ...report.peakHours.map((h) => h.pageViews)) : 1

  return (
    <div className="space-y-4">
      {/* Header & Date Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 size={16} className="text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">{title}</h2>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
              Múi giờ: Asia/Seoul
            </span>
          </div>
          {report?.trackingStartDate ? (
            <p className="mt-0.5 text-[11px] text-slate-500">
              Dữ liệu thực tế từ {formatSeoulDateTime(report.trackingStartDate)} (lưu trữ {report.retentionDays} ngày)
            </p>
          ) : (
            <p className="mt-0.5 text-[11px] text-slate-500">
              Ghi nhận từ lưu lượng thực tế trên website công khai (loại trừ preview & trang quản trị)
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
            {PRESET_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreset(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  preset === opt.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="Từ ngày"
                className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-700"
              />
              <span className="text-xs text-slate-400">–</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label="Đến ngày"
                className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-700"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => void loadAnalytics()}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <div className="flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadAnalytics()}
            className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
          >
            Thử lại
          </button>
        </div>
      )}

      {loading && !report ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-14 text-xs text-slate-500">
          <Loader2 size={18} className="mr-2 animate-spin" />
          Đang tải thống kê thực tế...
        </div>
      ) : report ? (
        <>
          {report.pendingMigration && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              Bảng lưu trữ thống kê chưa được khởi tạo trên cơ sở dữ liệu sản xuất. Dữ liệu sẽ bắt đầu ghi nhận ngay sau khi áp dụng migration.
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Khách truy cập (ước tính)</span>
                <Users size={14} className="text-blue-600" />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
                {report.summary.estimatedUniqueVisitors.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {report.summary.sessions.toLocaleString()} phiên truy cập
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Lượt xem trang</span>
                <Eye size={14} className="text-indigo-600" />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
                {report.summary.totalPageViews.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                Đang hoạt động (5p): ~{report.summary.estimatedActiveVisitors}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Xem chi tiết xe</span>
                <Car size={14} className="text-emerald-600" />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
                {report.summary.vehicleDetailViews.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                Xe sắp về: {report.summary.upcomingVehicleViews.toLocaleString()}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Nhấp liên hệ</span>
                <MousePointerClick size={14} className="text-amber-600" />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
                {report.summary.contactClicks.toLocaleString()}
              </div>
              <div className="mt-0.5 truncate text-[10px] text-slate-400">
                Gọi: {report.summary.contactBreakdown.hotline} · Zalo: {report.summary.contactBreakdown.zalo} · FB/Msg: {report.summary.contactBreakdown.facebook + report.summary.contactBreakdown.messenger}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Yêu cầu tìm xe đã gửi</span>
                <Send size={14} className="text-teal-600" />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
                {report.summary.submittedRequests.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                Mở form: {report.summary.requestFormOpens.toLocaleString()} lần
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Tỷ lệ chuyển đổi</span>
                <TrendingUp size={14} className="text-violet-600" />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
                {report.summary.conversionRate}%
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                Yêu cầu gửi thành công / phiên
              </div>
            </div>

            <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Phân bố thiết bị (theo phiên)</span>
                <Smartphone size={14} className="text-slate-500" />
              </div>
              {totalDeviceSessions === 0 ? (
                <div className="mt-3 text-xs text-slate-400">Chưa có dữ liệu thiết bị trong khoảng thời gian này.</div>
              ) : (
                <div className="mt-2.5 space-y-2">
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      style={{ width: `${(report.devices.mobile / totalDeviceSessions) * 100}%` }}
                      className="bg-blue-600"
                      title="Mobile"
                    />
                    <div
                      style={{ width: `${(report.devices.tablet / totalDeviceSessions) * 100}%` }}
                      className="bg-amber-500"
                      title="Tablet"
                    />
                    <div
                      style={{ width: `${(report.devices.desktop / totalDeviceSessions) * 100}%` }}
                      className="bg-slate-700"
                      title="Desktop"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-blue-600" />
                      Mobile: <strong>{report.devices.mobile}</strong> ({Math.round((report.devices.mobile / totalDeviceSessions) * 100)}%)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-amber-500" />
                      Tablet: <strong>{report.devices.tablet}</strong> ({Math.round((report.devices.tablet / totalDeviceSessions) * 100)}%)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-slate-700" />
                      Desktop: <strong>{report.devices.desktop}</strong> ({Math.round((report.devices.desktop / totalDeviceSessions) * 100)}%)
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {!report.hasData ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <Activity size={28} className="mx-auto text-slate-300" />
              <div className="mt-2 text-sm font-semibold text-slate-700">Chưa có dữ liệu thống kê trong khoảng thời gian đã chọn</div>
              <p className="mt-1 text-xs text-slate-500">
                Các số liệu thật sẽ tự động hiển thị khi có khách truy cập website công khai ({report.range.fromDate} → {report.range.toDate}).
              </p>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {/* Trends */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Xu hướng truy cập theo ngày</h3>
                <div className="mt-3 space-y-2">
                  {report.trends.map((t) => (
                    <div key={t.date} className="flex items-center gap-2 text-xs">
                      <span className="w-20 shrink-0 font-mono text-[11px] text-slate-500">{t.date.slice(5)}</span>
                      <div className="flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-2.5 rounded-full bg-blue-600"
                          style={{ width: `${Math.max(4, (t.pageViews / maxTrendViews) * 100)}%` }}
                        />
                      </div>
                      <span className="w-24 shrink-0 text-right text-[11px] text-slate-600">
                        {t.pageViews} xem · {t.sessions} phiên
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Traffic Sources */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Nguồn truy cập</h3>
                {report.trafficSources.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">Chưa có dữ liệu nguồn truy cập.</div>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100">
                    {report.trafficSources.map((src) => (
                      <div key={src.source} className="flex items-center justify-between py-2 text-xs">
                        <span className="truncate font-medium text-slate-700">{src.source}</span>
                        <span className="shrink-0 text-slate-500">
                          <strong className="text-slate-800">{src.sessions}</strong> phiên · {src.pageViews} lượt xem
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Most Viewed Vehicles */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Xe được xem nhiều nhất</h3>
                {report.topVehicles.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">Chưa có lượt xem chi tiết xe nào.</div>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100">
                    {report.topVehicles.map((v, idx) => (
                      <div key={v.vehicleId} className="flex items-center justify-between py-2 text-xs">
                        <div className="min-w-0">
                          <span className="mr-1.5 font-bold text-slate-400">#{idx + 1}</span>
                          <span className="font-semibold text-slate-800">{v.model}</span>
                          {v.year && <span className="ml-1 text-slate-400">{v.year}</span>}
                          {v.brand && <span className="ml-1.5 text-[11px] text-slate-500">({v.brand})</span>}
                        </div>
                        <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                          {v.views} lượt
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Peak Visiting Hours */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Khung giờ cao điểm (Asia/Seoul)</h3>
                  <Clock size={13} className="text-slate-400" />
                </div>
                <div className="mt-4 flex h-28 items-end gap-1">
                  {Array.from({ length: 24 }, (_, hour) => {
                    const row = report.peakHours.find((h) => h.hour === hour)
                    const views = row?.pageViews || 0
                    const pct = views > 0 ? Math.max(8, Math.round((views / maxHourViews) * 100)) : 4
                    return (
                      <div key={hour} className="flex flex-1 flex-col items-center gap-1" title={`${hour}h: ${views} lượt xem`}>
                        <div
                          className={`w-full rounded-t ${views > 0 ? 'bg-indigo-600' : 'bg-slate-100'}`}
                          style={{ height: `${pct}%` }}
                        />
                        {hour % 4 === 0 && <span className="text-[9px] text-slate-400">{hour}h</span>}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Multi-site Comparison (VT AUTO Admin only) */}
          {report.siteComparison && report.siteComparison.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="mb-3 flex items-center gap-2">
                <Globe2 size={15} className="text-blue-600" />
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">So sánh hiệu suất các website</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Website</th>
                      <th className="py-2 px-3 font-semibold text-right">Khách (ước tính)</th>
                      <th className="py-2 px-3 font-semibold text-right">Phiên</th>
                      <th className="py-2 px-3 font-semibold text-right">Lượt xem</th>
                      <th className="py-2 px-3 font-semibold text-right">Nhấp liên hệ</th>
                      <th className="py-2 px-3 font-semibold text-right">Yêu cầu đã gửi</th>
                      <th className="py-2 pl-3 font-semibold text-right">Chuyển đổi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.siteComparison.map((row) => (
                      <tr key={row.siteKey}>
                        <td className="py-2 pr-3 font-semibold text-slate-900">{row.siteName}</td>
                        <td className="py-2 px-3 text-right text-slate-700">{row.uniqueVisitors.toLocaleString()}</td>
                        <td className="py-2 px-3 text-right text-slate-700">{row.sessions.toLocaleString()}</td>
                        <td className="py-2 px-3 text-right text-slate-700">{row.pageViews.toLocaleString()}</td>
                        <td className="py-2 px-3 text-right text-slate-700">{row.contactClicks.toLocaleString()}</td>
                        <td className="py-2 px-3 text-right font-semibold text-teal-700">{row.submittedRequests.toLocaleString()}</td>
                        <td className="py-2 pl-3 text-right font-semibold text-slate-900">{row.conversionRate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  )
}
