import { useMemo, useState } from 'react'
import { AlertCircle, Check, Database, Globe2, Loader2, Plus, RefreshCw, ShieldCheck } from 'lucide-react'
import { normalizeDomainToOrigin, type WhiteLabelSite } from './WhiteLabelSitesEditor'
import { createQuickPartnerSite } from '../services/siteManagement.service'
import { getAvailableUiVersions } from '../public/uiVersionRegistry'

interface Props {
  existingSites: WhiteLabelSite[]
  onCreated: (created: WhiteLabelSite) => void
}

function slugifySiteCode(name: string): string {
  const ascii = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40)
  return ascii || 'partner_site'
}

function generateUniqueSiteCode(name: string, takenCodes: Set<string>): string {
  const base = slugifySiteCode(name)
  if (base.length >= 2 && !takenCodes.has(base)) return base
  const normalizedBase = base.length >= 2 ? base : 'partner'
  for (let i = 2; i < 1000; i += 1) {
    const candidate = `${normalizedBase}_${i}`
    if (!takenCodes.has(candidate)) return candidate
  }
  return `${normalizedBase}_${Date.now().toString(36)}`
}

function TemplatePreviewWireframe({ variant }: { variant: 'v1' | 'v2' }) {
  if (variant === 'v1') {
    return (
      <div
        aria-hidden="true"
        className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2"
      >
        <div className="mx-auto w-[132px] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs">
          {/* V1 header + navy search bar */}
          <div className="flex h-3.5 items-center justify-center border-b border-slate-100 bg-white">
            <span className="h-1.5 w-6 rounded-xs bg-slate-700" />
          </div>
          <div className="flex items-center gap-1 bg-[#14243e] px-1.5 py-1">
            <span className="h-2 w-2 rounded-xs border border-white/50" />
            <span className="h-2 flex-1 rounded-full bg-white" />
          </div>
          {/* Heading + filter pill + fuel pills */}
          <div className="space-y-1 p-1.5">
            <div className="flex items-center justify-between">
              <span className="h-1.5 w-10 rounded-xs bg-slate-700" />
              <span className="h-2 w-6 rounded-xs border border-slate-300 bg-white" />
            </div>
            <div className="grid grid-cols-5 gap-0.5">
              <span className="h-2 rounded-xs bg-[#14243e]" />
              <span className="h-2 rounded-xs bg-slate-100" />
              <span className="h-2 rounded-xs bg-slate-100" />
              <span className="h-2 rounded-xs bg-slate-100" />
              <span className="h-2 rounded-xs bg-slate-100" />
            </div>
            <div className="grid grid-cols-3 gap-1 pt-0.5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="overflow-hidden rounded-xs border border-slate-200 bg-white p-0.5">
                  <div className="aspect-[4/3] w-full rounded-[2px] bg-slate-200" />
                  <div className="mt-0.5 space-y-0.5">
                    <div className="h-1 w-full rounded-xs bg-slate-700" />
                    <div className="h-1 w-2/3 rounded-xs bg-slate-300" />
                    <div className="h-1 w-4/5 rounded-xs bg-slate-800" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2"
    >
      <div className="mx-auto w-[132px] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs">
        {/* V2 compact single-row white header */}
        <div className="flex h-4 items-center justify-between border-b border-slate-100 bg-white px-1.5">
          <span className="h-1.5 w-2 rounded-xs bg-slate-600" />
          <span className="h-2 w-6 rounded-xs bg-slate-800" />
          <span className="h-1.5 w-1.5 rounded-full bg-slate-600" />
        </div>
        {/* Search + Filter icon */}
        <div className="space-y-1 p-1.5">
          <div className="flex items-center gap-1">
            <span className="h-2.5 flex-1 rounded-sm border border-slate-200 bg-white" />
            <span className="h-2.5 w-2.5 rounded-sm border border-slate-200 bg-white" />
          </div>
          <div className="flex items-center justify-between">
            <span className="h-1.5 w-10 rounded-xs bg-slate-700" />
            <span className="h-2 w-2 rounded-xs border border-slate-200 bg-white" />
          </div>
          <div className="grid grid-cols-5 gap-0.5">
            <span className="h-1.5 rounded-xs bg-[#14243e]" />
            <span className="h-1.5 rounded-xs bg-slate-100" />
            <span className="h-1.5 rounded-xs bg-slate-100" />
            <span className="h-1.5 rounded-xs bg-slate-100" />
            <span className="h-1.5 rounded-xs bg-slate-100" />
          </div>
          <div className="grid grid-cols-3 gap-1 pt-0.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="overflow-hidden rounded-xs border border-slate-200 bg-white p-0.5">
                <div className="aspect-[4/3] w-full rounded-[2px] bg-slate-200" />
                <div className="mt-0.5 space-y-0.5">
                  <div className="h-1 w-full rounded-xs bg-slate-700" />
                  <div className="h-1 w-full rounded-xs bg-slate-300" />
                  <div className="h-1 w-4/5 rounded-xs bg-[#14243e]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function QuickCreateSitePanel({ existingSites, onCreated }: Props) {
  const takenCodes = useMemo(() => {
    const set = new Set<string>(['vtauto'])
    for (const s of existingSites) {
      if (s.brand_key) set.add(s.brand_key.trim().toLowerCase())
    }
    return set
  }, [existingSites])

  const templateOptions = useMemo(() => {
    const list = getAvailableUiVersions('partner_new', false)
    const v1 = list.find((item) => item.id === 'v1')
    const v2 = list.find((item) => item.id === 'v2')
    return [v1, v2].filter((item): item is NonNullable<typeof item> => Boolean(item))
  }, [])

  const [siteName, setSiteName] = useState('')
  const [siteCode, setSiteCode] = useState(() => generateUniqueSiteCode('partner', takenCodes))
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false)
  const [domainInput, setDomainInput] = useState('')
  const [selectedUiVersion, setSelectedUiVersion] = useState<string>('v1')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cleanCode = siteCode.trim().toLowerCase()
  const codeFormatValid = /^[a-z0-9][a-z0-9_-]{1,58}$/.test(cleanCode)
  const codeDuplicate = Boolean(cleanCode && takenCodes.has(cleanCode))

  function handleNameChange(nextName: string) {
    setSiteName(nextName)
    if (!codeManuallyEdited) {
      setSiteCode(generateUniqueSiteCode(nextName || 'partner', takenCodes))
    }
  }

  function handleRegenerateCode() {
    const next = generateUniqueSiteCode(siteName || 'partner', takenCodes)
    setSiteCode(next)
    setCodeManuallyEdited(false)
    setError(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    const trimmedName = siteName.trim()
    if (!trimmedName) {
      setError('Vui lòng nhập tên thương hiệu website.')
      return
    }
    if (!codeFormatValid) {
      setError('Mã website chỉ gồm chữ thường a-z, số 0-9, gạch dưới (_) hoặc gạch ngang (-), từ 2 ký tự trở lên.')
      return
    }
    if (codeDuplicate) {
      setError(`Mã website "${cleanCode}" đã tồn tại. Vui lòng chọn mã khác.`)
      return
    }

    const trimmedDomain = domainInput.trim()
    const normalizedOrigin = trimmedDomain ? normalizeDomainToOrigin(trimmedDomain) : null
    if (trimmedDomain && !normalizedOrigin) {
      setError('Tên miền chưa đúng định dạng. Ví dụ: partner02.kr hoặc https://partner02.kr')
      return
    }

    setSubmitting(true)
    try {
      const created = await createQuickPartnerSite({
        name: trimmedName,
        brandKey: cleanCode,
        origin: normalizedOrigin,
        uiVersion: selectedUiVersion,
      })
      onCreated(created)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo website mới. Vui lòng thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="quick-create-site-form">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700"
        >
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Bước 1: Thông tin định danh website */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="quick-site-name" className="mb-1 block text-xs font-semibold text-slate-700">
            Tên thương hiệu <span className="text-rose-500">*</span>
          </label>
          <input
            id="quick-site-name"
            data-testid="quick-site-name-input"
            type="text"
            required
            value={siteName}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="Ví dụ: Auto Seoul 88"
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor="quick-site-code" className="text-xs font-semibold text-slate-700">
              Mã website <span className="text-rose-500">*</span>
            </label>
            <button
              type="button"
              onClick={handleRegenerateCode}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-600 hover:underline"
            >
              <RefreshCw size={11} />
              <span>Tạo mã duy nhất</span>
            </button>
          </div>
          <input
            id="quick-site-code"
            data-testid="quick-site-code-input"
            type="text"
            required
            value={siteCode}
            onChange={(e) => {
              setSiteCode(e.target.value.toLowerCase())
              setCodeManuallyEdited(true)
            }}
            placeholder="auto_seoul_88"
            className={`h-10 w-full rounded-xl border bg-white px-3 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 ${
              codeDuplicate || (cleanCode && !codeFormatValid)
                ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-100'
                : 'border-slate-200 focus:border-brand-600 focus:ring-brand-100'
            }`}
          />
          {codeDuplicate ? (
            <p className="mt-1 text-[11px] font-medium text-rose-600">Mã website này đã tồn tại trên hệ thống.</p>
          ) : cleanCode && !codeFormatValid ? (
            <p className="mt-1 text-[11px] font-medium text-rose-600">Chỉ dùng chữ thường a-z, số 0-9, _ hoặc -.</p>
          ) : (
            <p className="mt-1 text-[11px] text-slate-500">Định danh riêng để quản lý giao diện, không dùng làm xác thực.</p>
          )}
        </div>
      </div>

      {/* Bước 2: Tên miền (tùy chọn cấu hình sau) */}
      <div>
        <label htmlFor="quick-site-domain" className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <Globe2 size={14} className="text-slate-500" />
          <span>Tên miền riêng (không bắt buộc — có thể cấu hình sau)</span>
        </label>
        <input
          id="quick-site-domain"
          data-testid="quick-site-domain-input"
          type="text"
          value={domainInput}
          onChange={(e) => setDomainInput(e.target.value)}
          placeholder="Để trống để tạo bản nháp xem trước ngay, hoặc nhập ví dụ: partner02.kr"
          className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100"
        />
        <p className="mt-1 text-[11px] text-slate-500">
          Website mới mặc định tạo ở trạng thái Bản nháp (xem trước được ngay). Tên miền riêng chỉ hoạt động công khai sau khi hoàn tất cấu hình DNS và bật kích hoạt trong tab Cài đặt.
        </p>
      </div>

      {/* Bước 3: Chọn giao diện khởi tạo từ UI Version Registry */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-slate-800">Chọn giao diện khởi tạo</div>
            <p className="text-[11px] text-slate-500">
              Chọn bố cục khởi tạo từ UI Version Registry. Có thể nâng cấp hoặc quay lại phiên bản khác bất cứ lúc nào.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
              <Database size={11} /> Đồng bộ xe: Tự động
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
              <ShieldCheck size={11} /> Tự động cập nhật UI: TẮT
            </span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {templateOptions.map((tpl) => {
            const isSelected = selectedUiVersion === tpl.id
            const isV1 = tpl.family === 'v1'
            return (
              <button
                key={tpl.id}
                type="button"
                data-testid={`quick-ui-template-${tpl.id}`}
                aria-pressed={isSelected}
                onClick={() => setSelectedUiVersion(tpl.id)}
                className={`flex flex-col gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                  isSelected
                    ? 'border-brand-600 bg-blue-50/50 ring-2 ring-brand-600/20'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                <TemplatePreviewWireframe variant={tpl.family} />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-900">
                        {isV1 ? 'Giao diện V1 (Giống T-AUTO)' : 'Giao diện V2 (Giống VT AUTO)'}
                      </span>
                      {isV1 && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          Mặc định
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] font-semibold text-slate-500">
                      Mã mẫu: {tpl.id}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{tpl.description}</p>
                  </div>
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      isSelected
                        ? 'border-brand-600 bg-brand-600 text-white'
                        : 'border-slate-300 bg-white text-transparent'
                    }`}
                  >
                    <Check size={12} />
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Ghi chú bảo toàn độc lập & nút Submit */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <p className="text-[11px] text-slate-500">
          Không sao chép logo, banner, hotline, địa chỉ hay dữ liệu riêng từ VT AUTO hoặc T-AUTO. Chỉ dùng chung dữ liệu xe và ảnh R2.
        </p>
        <button
          type="submit"
          data-testid="quick-create-site-submit"
          disabled={submitting || !siteName.trim() || !codeFormatValid || codeDuplicate}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-5 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
          <span>{submitting ? 'Đang tạo website...' : 'Tạo website nhanh'}</span>
        </button>
      </div>
    </form>
  )
}
