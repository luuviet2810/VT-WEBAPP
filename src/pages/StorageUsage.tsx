import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  Cloud,
  Database,
  ExternalLink,
  HardDrive,
  Info,
  RefreshCw,
} from 'lucide-react'
import { apiGet } from '../services/api.client'

type MetricStatusReason = 'ok' | 'missing_token' | 'insufficient_permission' | 'api_unsupported' | 'query_error'

interface StorageUsageReport {
  fetchedAt: string
  cacheTtlMinutes: number
  cached: boolean
  supabase: {
    projectRef: string
    dashboardUrl: string
    managementConfigured: boolean
    secretName?: string
    planName: string | null
    organizationId: string | null
    region: string | null
    billingPeriodStart: string | null
    billingPeriodEnd: string | null
    dbUsedBytes: number | null
    dbQuotaBytes: number | null
    storageUsedBytes: number | null
    storageQuotaBytes: number | null
    storageBuckets: Array<{ bucketId: string; objectCount: number; totalBytes: number }>
    edgeInvocations: number | null
    edgeInvocationsQuota: number | null
    egressBytes: number | null
    egressQuotaBytes: number | null
    cachedEgressBytes: number | null
    cachedEgressQuotaBytes: number | null
    overageCostUsd: number | null
    tables: Array<{ tableName: string; totalBytes: number; tableBytes: number; rowEstimate: number }>
    diagnostics?: {
      status: MetricStatusReason
      detail: string
      apiCountsAvailable: boolean
      billingMetricsReason: MetricStatusReason
    }
    error: string | null
  }
  cloudflareR2: {
    dashboardUrl: string
    configured: boolean
    accountId: string | null
    billingPeriodStart: string | null
    billingPeriodEnd: string | null
    currentStorageBytes: number | null
    gbMonthUsed: number | null
    totalObjects: number | null
    classAOps: number | null
    classBOps: number | null
    overageCostUsd: number | null
    freeTier: {
      storageGbMonth: number
      classAOps: number
      classBOps: number
      storageRatePerGbMonthUsd: number
      classARatePerMillionUsd: number
      classBRatePerMillionUsd: number
    }
    diagnostics?: {
      restStatus: MetricStatusReason
      graphqlStorageStatus: MetricStatusReason
      graphqlOpsStatus: MetricStatusReason
      errors: string[]
    }
    buckets: Array<{
      name: string
      purpose: string
      currentBytes: number | null
      objectCount: number | null
      gbMonth: number | null
      classAOps: number | null
      classBOps: number | null
    }>
    error: string | null
  }
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) return 'Chưa có dữ liệu'
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(1)} KB`
  const mb = kb / 1024
  if (mb < 1024) return `${mb.toFixed(2)} MB`
  const gb = mb / 1024
  return `${gb.toFixed(2)} GB`
}

function formatCount(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return 'Chưa có dữ liệu'
  return n.toLocaleString('vi-VN')
}

function barColor(pct: number): string {
  if (pct >= 90) return 'bg-rose-600'
  if (pct >= 70) return 'bg-amber-500'
  return 'bg-emerald-500'
}

function badgeColor(pct: number): string {
  if (pct >= 90) return 'bg-rose-100 text-rose-800'
  if (pct >= 70) return 'bg-amber-100 text-amber-800'
  return 'bg-emerald-100 text-emerald-800'
}

function ProgressRow({
  label,
  usedLabel,
  quotaLabel,
  usedValue,
  quotaValue,
  isBytes = false,
  note,
}: {
  label: string
  usedLabel: string
  quotaLabel: string
  usedValue: number | null
  quotaValue: number | null
  isBytes?: boolean
  note?: string
}) {
  const hasPct = usedValue != null && quotaValue != null && quotaValue > 0
  const pct = hasPct ? Math.min(100, Number(((usedValue / quotaValue) * 100).toFixed(1))) : null

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-700">{label}</span>
        <div className="flex items-center gap-2">
          <span className="font-mono text-slate-800">
            {usedLabel} / {quotaLabel}
          </span>
          {pct != null && (
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${badgeColor(pct)}`}>
              {pct}%
            </span>
          )}
        </div>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
        {pct != null ? (
          <div className={`h-full rounded-full transition-all ${barColor(pct)}`} style={{ width: `${Math.max(2, pct)}%` }} />
        ) : (
          <div className="h-full w-0 rounded-full bg-slate-300" />
        )}
      </div>
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span>{note || ''}</span>
        {hasPct && (
          <span>
            Còn lại:{' '}
            {isBytes
              ? formatBytes(Math.max(0, quotaValue - usedValue))
              : formatCount(Math.max(0, quotaValue - usedValue))}
          </span>
        )}
      </div>
    </div>
  )
}

export default function StorageUsage() {
  const [report, setReport] = useState<StorageUsageReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (force = false) => {
    if (force) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      const data = await apiGet<StorageUsageReport>(
        force ? '/api/storage-usage?refresh=1' : '/api/storage-usage',
        { timeoutMs: 25000 },
      )
      setReport(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải thống kê lưu trữ.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void load(false)
  }, [load])

  const warnings: string[] = []
  if (report) {
    const { supabase: sb, cloudflareR2: r2 } = report
    if (sb.dbUsedBytes != null && sb.dbQuotaBytes) {
      const p = (sb.dbUsedBytes / sb.dbQuotaBytes) * 100
      if (p >= 90) warnings.push(`Supabase Database đã đạt ${p.toFixed(1)}% hạn mức.`)
      else if (p >= 70) warnings.push(`Supabase Database đang ở mức ${p.toFixed(1)}% hạn mức.`)
    }
    if (r2.gbMonthUsed != null) {
      const p = (r2.gbMonthUsed / r2.freeTier.storageGbMonth) * 100
      if (p >= 90) warnings.push(`Cloudflare R2 Storage đã đạt ${p.toFixed(1)}% hạn mức miễn phí (${r2.freeTier.storageGbMonth} GB-month).`)
      else if (p >= 70) warnings.push(`Cloudflare R2 Storage đang ở mức ${p.toFixed(1)}% hạn mức miễn phí.`)
    }
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white">
            <Database size={20} />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Lưu trữ & Tài nguyên</h1>
            <p className="text-xs text-slate-500">
              {report
                ? `Cập nhật gần nhất: ${new Date(report.fetchedAt).toLocaleString('vi-VN')} · Cache ${report.cacheTtlMinutes} phút`
                : 'Theo dõi dung lượng Supabase PostgreSQL & Cloudflare R2'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? 'Đang làm mới...' : 'Làm mới'}</span>
          </button>
          <a
            href={report?.supabase.dashboardUrl || 'https://supabase.com/dashboard/project/yagemqvxkgowmjemzxzo'}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink size={13} />
            <span>Supabase Dashboard</span>
          </a>
          <a
            href={report?.cloudflareR2.dashboardUrl || 'https://dash.cloudflare.com'}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink size={13} />
            <span>Cloudflare Dashboard</span>
          </a>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">{error}</div>
      )}

      {warnings.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <div className="font-bold">Cảnh báo hạn mức lưu trữ</div>
            {warnings.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
        </div>
      )}

      {loading && !report ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="h-6 w-48 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
              <div className="h-32 w-full animate-pulse rounded-xl bg-slate-100" />
            </div>
          ))}
        </div>
      ) : report ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* ===== SUPABASE CARD ===== */}
          <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <HardDrive size={18} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Supabase ({report.supabase.projectRef})</h2>
                  <p className="text-[11px] text-slate-500">
                    Gói: <strong className="uppercase">{report.supabase.planName || 'Chưa có dữ liệu'}</strong>
                    {report.supabase.billingPeriodStart && ` · Kỳ: ${report.supabase.billingPeriodStart} → ${report.supabase.billingPeriodEnd}`}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                Project DB
              </span>
            </div>

            {!report.supabase.managementConfigured && (
              <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-[11px] text-blue-900">
                <Info size={14} className="mt-0.5 shrink-0 text-blue-600" />
                <div>
                  Dung lượng Database & từng bảng đang đọc trực tiếp từ PostgreSQL. Để hiển thị gói dịch vụ và hạn mức chính thức, thêm secret{' '}
                  <code className="rounded bg-white px-1 py-0.5 font-mono">VT_SUPABASE_ACCESS_TOKEN</code> (quyền đọc Organization/Project) vào Supabase Secrets.
                </div>
              </div>
            )}

            {report.supabase.error && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                <strong>Lỗi Management API:</strong> {report.supabase.error}
              </div>
            )}

            <div className="space-y-3.5">
              <ProgressRow
                label="Database (Project)"
                usedLabel={formatBytes(report.supabase.dbUsedBytes)}
                quotaLabel={formatBytes(report.supabase.dbQuotaBytes)}
                usedValue={report.supabase.dbUsedBytes}
                quotaValue={report.supabase.dbQuotaBytes}
                isBytes
              />
              <ProgressRow
                label="Supabase Storage"
                usedLabel={formatBytes(report.supabase.storageUsedBytes)}
                quotaLabel={formatBytes(report.supabase.storageQuotaBytes)}
                usedValue={report.supabase.storageUsedBytes}
                quotaValue={report.supabase.storageQuotaBytes}
                isBytes
              />
              <ProgressRow
                label="Edge Function Invocations"
                usedLabel={formatCount(report.supabase.edgeInvocations)}
                quotaLabel={formatCount(report.supabase.edgeInvocationsQuota)}
                usedValue={report.supabase.edgeInvocations}
                quotaValue={report.supabase.edgeInvocationsQuota}
                note={
                  report.supabase.edgeInvocations == null && report.supabase.managementConfigured
                    ? 'Management API không trả về số liệu invocations cho project này'
                    : undefined
                }
              />
              <ProgressRow
                label="Egress"
                usedLabel={formatBytes(report.supabase.egressBytes)}
                quotaLabel={formatBytes(report.supabase.egressQuotaBytes)}
                usedValue={report.supabase.egressBytes}
                quotaValue={report.supabase.egressQuotaBytes}
                isBytes
                note={
                  report.supabase.egressBytes == null && report.supabase.managementConfigured
                    ? 'Supabase Management API v1 chưa hỗ trợ đọc Egress công khai'
                    : undefined
                }
              />
              <ProgressRow
                label="Cached Egress"
                usedLabel={formatBytes(report.supabase.cachedEgressBytes)}
                quotaLabel={formatBytes(report.supabase.cachedEgressQuotaBytes)}
                usedValue={report.supabase.cachedEgressBytes}
                quotaValue={report.supabase.cachedEgressQuotaBytes}
                isBytes
                note={
                  report.supabase.cachedEgressBytes == null && report.supabase.managementConfigured
                    ? 'Supabase Management API v1 chưa hỗ trợ đọc Cached Egress công khai'
                    : undefined
                }
              />
            </div>

            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
              <span className="text-slate-600">Chi phí phát sinh kỳ này</span>
              <span className="font-bold text-slate-900">
                {report.supabase.overageCostUsd != null ? `$${report.supabase.overageCostUsd.toFixed(2)}` : 'Chưa có dữ liệu'}
              </span>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                Dung lượng từng bảng (lớn → nhỏ)
              </h3>
              <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-[11px] text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Bảng</th>
                      <th className="px-3 py-2 text-right font-semibold">Ước tính dòng</th>
                      <th className="px-3 py-2 text-right font-semibold">Tổng dung lượng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.supabase.tables.map((t) => (
                      <tr key={t.tableName}>
                        <td className="px-3 py-1.5 font-mono text-[11px] text-slate-800">{t.tableName}</td>
                        <td className="px-3 py-1.5 text-right text-slate-500">{t.rowEstimate.toLocaleString('vi-VN')}</td>
                        <td className="px-3 py-1.5 text-right font-semibold text-slate-900">{formatBytes(t.totalBytes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* ===== CLOUDFLARE R2 CARD ===== */}
          <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500 text-white">
                  <Cloud size={18} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Cloudflare R2 Object Storage</h2>
                  <p className="text-[11px] text-slate-500">
                    Gói: <strong>Standard (Free Tier 10 GB-month)</strong>
                    {report.cloudflareR2.billingPeriodStart && ` · Kỳ UTC: ${report.cloudflareR2.billingPeriodStart} → ${report.cloudflareR2.billingPeriodEnd}`}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-bold text-orange-700">
                Toàn Account
              </span>
            </div>

            {!report.cloudflareR2.configured && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-amber-900">
                <Info size={14} className="mt-0.5 shrink-0 text-amber-600" />
                <div>
                  Để đọc dung lượng tức thời, GB-month và Class A/B Operations từ Cloudflare API/GraphQL, thêm secret{' '}
                  <code className="rounded bg-white px-1 py-0.5 font-mono">CLOUDFLARE_API_TOKEN</code> (quyền đọc{' '}
                  <strong>Workers R2 Storage:Read</strong> & <strong>Account Analytics:Read</strong>) vào Supabase Secrets.
                </div>
              </div>
            )}

            {report.cloudflareR2.error && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                <strong>Chi tiết truy vấn R2 GraphQL/API:</strong> {report.cloudflareR2.error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="text-[11px] font-medium text-slate-500">Dung lượng tức thời (Toàn Account)</div>
                <div className="mt-1 text-lg font-extrabold text-slate-900">
                  {formatBytes(report.cloudflareR2.currentStorageBytes)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="text-[11px] font-medium text-slate-500">Tổng số lượng Object</div>
                <div className="mt-1 text-lg font-extrabold text-slate-900">
                  {formatCount(report.cloudflareR2.totalObjects)}
                </div>
              </div>
            </div>

            <div className="space-y-3.5">
              <ProgressRow
                label="GB-month tính phí (Kỳ thanh toán)"
                usedLabel={report.cloudflareR2.gbMonthUsed != null ? `${report.cloudflareR2.gbMonthUsed.toFixed(3)} GB-mo` : 'Chưa có dữ liệu'}
                quotaLabel={`${report.cloudflareR2.freeTier.storageGbMonth} GB-mo`}
                usedValue={report.cloudflareR2.gbMonthUsed}
                quotaValue={report.cloudflareR2.freeTier.storageGbMonth}
              />
              <ProgressRow
                label="Class A Operations (Ghi / List)"
                usedLabel={formatCount(report.cloudflareR2.classAOps)}
                quotaLabel={formatCount(report.cloudflareR2.freeTier.classAOps)}
                usedValue={report.cloudflareR2.classAOps}
                quotaValue={report.cloudflareR2.freeTier.classAOps}
              />
              <ProgressRow
                label="Class B Operations (Đọc)"
                usedLabel={formatCount(report.cloudflareR2.classBOps)}
                quotaLabel={formatCount(report.cloudflareR2.freeTier.classBOps)}
                usedValue={report.cloudflareR2.classBOps}
                quotaValue={report.cloudflareR2.freeTier.classBOps}
              />
            </div>

            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
              <span className="text-slate-600">Chi phí phát sinh ước tính (vượt Free Tier)</span>
              <span className="font-bold text-slate-900">
                {report.cloudflareR2.overageCostUsd != null ? `$${report.cloudflareR2.overageCostUsd.toFixed(4)}` : 'Chưa có dữ liệu'}
              </span>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                Phân bổ theo từng Bucket thực tế
              </h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Bucket / Mục đích</th>
                      <th className="px-3 py-2 text-right font-semibold">Objects</th>
                      <th className="px-3 py-2 text-right font-semibold">Dung lượng</th>
                      <th className="px-3 py-2 text-right font-semibold">GB-mo</th>
                      <th className="px-3 py-2 text-right font-semibold">Class A / B</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.cloudflareR2.buckets.map((b) => (
                      <tr key={b.name}>
                        <td className="px-3 py-2">
                          <div className="font-mono text-[11px] font-semibold text-slate-800">{b.name}</div>
                          <div className="text-[10px] text-slate-500">{b.purpose}</div>
                        </td>
                        <td className="px-3 py-2 text-right text-slate-700">{formatCount(b.objectCount)}</td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-900">{formatBytes(b.currentBytes)}</td>
                        <td className="px-3 py-2 text-right text-slate-600">
                          {b.gbMonth != null ? `${b.gbMonth.toFixed(3)}` : 'Chưa có dữ liệu'}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-600">
                          {b.classAOps != null && b.classBOps != null
                            ? `${formatCount(b.classAOps)} / ${formatCount(b.classBOps)}`
                            : 'Chưa có dữ liệu'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  )
}
