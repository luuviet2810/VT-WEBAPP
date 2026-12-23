import { useEffect, useMemo, useState } from 'react'
import { Check, CheckCircle2, Copy, Database, Globe2, Layers, Loader2, RotateCcw, Save, ShieldCheck } from 'lucide-react'
import { apiPost, apiPut } from '../services/api.client'
import {
  resolveUiShareCode,
  updateSiteUiVersion,
  type ResolvedUiShareCodeInfo,
} from '../services/siteManagement.service'
import {
  formatUiShareCode,
  getAvailableUiVersions,
  normalizeSiteCode,
  resolveSiteUiVersion,
} from '../public/uiVersionRegistry'
import {
  normalizeDomainToOrigin,
  SiteTelegramSettingsSection,
  type WhiteLabelSite,
} from './WhiteLabelSitesEditor'

interface Props {
  site: WhiteLabelSite
  isPrimaryVtAuto?: boolean
  onSiteUpdated: (updated: WhiteLabelSite) => void
}

export default function SiteAdminSettingsPanel({ site, isPrimaryVtAuto = false, onSiteUpdated }: Props) {
  const siteCode = normalizeSiteCode(site.brand_key, isPrimaryVtAuto)
  const resolvedCurrentUi = useMemo(
    () => resolveSiteUiVersion(site.ui_version, siteCode, isPrimaryVtAuto, Boolean(site.auto_update_ui)),
    [site.ui_version, siteCode, isPrimaryVtAuto, site.auto_update_ui],
  )
  const availableVersions = useMemo(
    () => getAvailableUiVersions(siteCode, isPrimaryVtAuto),
    [siteCode, isPrimaryVtAuto],
  )

  const [selectedUiVersion, setSelectedUiVersion] = useState(resolvedCurrentUi.id)
  const [autoUpdateUi, setAutoUpdateUi] = useState(Boolean(site.auto_update_ui))
  const [savingUi, setSavingUi] = useState(false)
  const [uiNotice, setUiNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [copiedKey, setCopiedKey] = useState<'siteCode' | 'uiVersion' | 'shareCode' | null>(null)
  const [cloneCodeInput, setCloneCodeInput] = useState('')
  const [resolvingClone, setResolvingClone] = useState(false)
  const [resolvedClone, setResolvedClone] = useState<ResolvedUiShareCodeInfo | null>(null)

  const shareUiCode = useMemo(
    () => formatUiShareCode(siteCode, resolvedCurrentUi.id, isPrimaryVtAuto),
    [siteCode, resolvedCurrentUi.id, isPrimaryVtAuto],
  )

  const [domainInput, setDomainInput] = useState(site.origin || '')
  const [status, setStatus] = useState<'draft' | 'disabled' | 'active'>(
    site.status === 'active' || site.status === 'disabled' ? site.status : 'draft',
  )
  const [saving, setSaving] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null)

  useEffect(() => {
    setSelectedUiVersion(resolvedCurrentUi.id)
    setAutoUpdateUi(Boolean(site.auto_update_ui))
    setUiNotice(null)
    setCloneCodeInput('')
    setResolvedClone(null)
  }, [site.id, resolvedCurrentUi.id, site.auto_update_ui])

  useEffect(() => {
    setDomainInput(site.origin || '')
    setStatus(site.status === 'active' || site.status === 'disabled' ? site.status : 'draft')
    setNotice(null)
    setVerifyMessage(null)
  }, [site.id, site.origin, site.status])

  async function handleCopy(kind: 'siteCode' | 'uiVersion' | 'shareCode', value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(kind)
      setTimeout(() => setCopiedKey((prev) => (prev === kind ? null : prev)), 1800)
    } catch {
      // ignore clipboard permission error
    }
  }

  async function handleResolveCloneCode() {
    const trimmed = cloneCodeInput.trim()
    if (!trimmed) {
      setUiNotice({ kind: 'error', text: 'Vui lòng nhập mã giao diện để áp dụng.' })
      return
    }
    setResolvingClone(true)
    setUiNotice(null)
    setResolvedClone(null)
    try {
      const info = await resolveUiShareCode(trimmed, isPrimaryVtAuto ? 'vtauto' : String(site.id))
      setResolvedClone(info)
    } catch (err) {
      setUiNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Mã giao diện không hợp lệ hoặc không khả dụng.',
      })
    } finally {
      setResolvingClone(false)
    }
  }

  async function handleConfirmApplyClone() {
    if (!resolvedClone) return
    setSavingUi(true)
    setUiNotice(null)
    try {
      const updated = await updateSiteUiVersion(
        site,
        { uiCode: resolvedClone.uiCode },
        isPrimaryVtAuto,
      )
      onSiteUpdated(updated)
      setResolvedClone(null)
      setCloneCodeInput('')
      setUiNotice({
        kind: 'success',
        text: `Đã sao chép giao diện từ ${resolvedClone.sourceSiteName} (phiên bản ${updated.ui_version || resolvedClone.targetVersion.id}). Thông tin thương hiệu riêng được giữ nguyên.`,
      })
    } catch (err) {
      setUiNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Không thể áp dụng mã giao diện.',
      })
    } finally {
      setSavingUi(false)
    }
  }

  async function handleApplyUiVersion() {
    setSavingUi(true)
    setUiNotice(null)
    try {
      const updated = await updateSiteUiVersion(
        site,
        { uiVersion: selectedUiVersion, autoUpdateUi },
        isPrimaryVtAuto,
      )
      onSiteUpdated(updated)
      setUiNotice({
        kind: 'success',
        text: `Đã áp dụng phiên bản giao diện ${updated.ui_version || selectedUiVersion}.`,
      })
    } catch (err) {
      setUiNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Không thể cập nhật phiên bản giao diện.',
      })
    } finally {
      setSavingUi(false)
    }
  }

  async function handleToggleAutoUpdate(nextValue: boolean) {
    setAutoUpdateUi(nextValue)
    setSavingUi(true)
    setUiNotice(null)
    try {
      const updated = await updateSiteUiVersion(site, { autoUpdateUi: nextValue }, isPrimaryVtAuto)
      onSiteUpdated(updated)
      setUiNotice({
        kind: 'success',
        text: nextValue
          ? `Đã bật Tự động cập nhật giao diện (hiện tại: ${updated.ui_version || selectedUiVersion}).`
          : 'Đã tắt Tự động cập nhật giao diện — website giữ nguyên phiên bản hiện tại.',
      })
    } catch (err) {
      setAutoUpdateUi(!nextValue)
      setUiNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Không thể thay đổi công tắc tự động cập nhật.',
      })
    } finally {
      setSavingUi(false)
    }
  }

  async function handleRollbackUiVersion() {
    setSavingUi(true)
    setUiNotice(null)
    try {
      const updated = await updateSiteUiVersion(site, { rollback: true }, isPrimaryVtAuto)
      onSiteUpdated(updated)
      setUiNotice({
        kind: 'success',
        text: `Đã quay lại phiên bản giao diện ${updated.ui_version}.`,
      })
    } catch (err) {
      setUiNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Không thể quay lại phiên bản trước.',
      })
    } finally {
      setSavingUi(false)
    }
  }

  async function handleSaveDomainAndStatus(e: React.FormEvent) {
    e.preventDefault()
    setNotice(null)
    const trimmed = domainInput.trim()
    const normalizedOrigin = trimmed ? normalizeDomainToOrigin(trimmed) : null
    if (trimmed && !normalizedOrigin) {
      setNotice({ kind: 'error', text: 'Tên miền không hợp lệ. Ví dụ: tauto.fun hoặc https://tauto.fun' })
      return
    }
    if (status === 'active' && !normalizedOrigin) {
      setNotice({ kind: 'error', text: 'Cần nhập tên miền hợp lệ trước khi bật Hoạt động công khai.' })
      return
    }

    setSaving(true)
    try {
      const siteAny = site as unknown as { updated_at?: string }
      const updated = await apiPut<WhiteLabelSite>(
        `/api/branding/sites/${encodeURIComponent(String(site.id))}`,
        {
          name: site.name,
          brand_key: site.brand_key,
          origin: normalizedOrigin,
          status,
          enabled: status === 'active',
          branding: site.branding || {},
          baseUpdatedAt: siteAny.updated_at || null,
          baseBranding: site.branding || {},
          baseName: site.name,
        },
        { timeoutMs: 20000 },
      )
      onSiteUpdated(updated)
      setNotice({ kind: 'success', text: 'Đã lưu tên miền và trạng thái website.' })
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Không thể lưu cài đặt website.',
      })
    } finally {
      setSaving(false)
    }
  }

  async function handleVerifyDomain() {
    setVerifying(true)
    setVerifyMessage(null)
    setNotice(null)
    try {
      const res = await apiPost<{ ok?: boolean; message?: string; verified?: boolean }>(
        `/api/branding/sites/${encodeURIComponent(String(site.id))}/verify-domain`,
      )
      setVerifyMessage(res?.message || (res?.verified ? 'Tên miền đã trỏ đúng về hệ thống.' : 'Đã kiểm tra tên miền.'))
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Kiểm tra tên miền thất bại.',
      })
    } finally {
      setVerifying(false)
    }
  }

  const previousVersion =
    typeof site.previous_ui_version === 'string' &&
    site.previous_ui_version.trim() &&
    site.previous_ui_version.trim() !== resolvedCurrentUi.id
      ? site.previous_ui_version.trim()
      : null

  return (
    <div className="space-y-6">
      {/* QUẢN LÝ PHIÊN BẢN GIAO DIỆN ĐỘC LẬP */}
      <section
        data-testid="ui-version-manager"
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Layers size={16} className="text-brand-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">Quản lý giao diện</h2>
              <p className="text-xs text-slate-500">
                Giao diện độc lập cho {site.name} — dữ liệu xe và ảnh R2 dùng chung với kho VT AUTO.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
            <Database size={12} />
            <span>Đồng bộ xe: Bật (Dùng chung)</span>
          </span>
        </div>

        {uiNotice && (
          <div
            className={`flex items-center gap-1.5 rounded-xl border p-3 text-xs font-medium ${
              uiNotice.kind === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {uiNotice.kind === 'success' && <Check size={14} />}
            <span>{uiNotice.text}</span>
          </div>
        )}

        {/* Mã định danh website & Mã phiên bản hiện tại */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Mã website</div>
              <div data-testid="ui-site-code" className="truncate font-mono text-xs font-bold text-slate-900">
                {siteCode}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy('siteCode', siteCode)}
              aria-label="Sao chép mã website"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              {copiedKey === 'siteCode' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
              <span>{copiedKey === 'siteCode' ? 'Đã chép' : 'Sao chép'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Phiên bản giao diện hiện tại</div>
              <div className="flex items-center gap-1.5">
                <span data-testid="ui-current-version" className="truncate font-mono text-xs font-bold text-slate-900">
                  {resolvedCurrentUi.id}
                </span>
                <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                  {resolvedCurrentUi.family.toUpperCase()}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy('uiVersion', resolvedCurrentUi.id)}
              aria-label="Sao chép mã phiên bản giao diện"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              {copiedKey === 'uiVersion' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
              <span>{copiedKey === 'uiVersion' ? 'Đã chép' : 'Sao chép'}</span>
            </button>
          </div>
        </div>

        {/* Sao chép & Áp dụng giao diện bằng mã */}
        <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Mã giao diện để sao chép sang site khác</div>
              <div data-testid="ui-share-code" className="truncate font-mono text-xs font-bold text-slate-900">
                {shareUiCode}
              </div>
            </div>
            <button
              type="button"
              data-testid="ui-copy-share-code-btn"
              onClick={() => void handleCopy('shareCode', shareUiCode)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              {copiedKey === 'shareCode' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
              <span>{copiedKey === 'shareCode' ? 'Đã chép mã' : 'Sao chép mã giao diện'}</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`ui-clone-input-${site.id}`} className="block text-[11px] font-semibold text-slate-700">
              Nhập mã giao diện từ website nguồn
            </label>
            <div className="flex gap-2">
              <input
                id={`ui-clone-input-${site.id}`}
                data-testid="ui-clone-code-input"
                type="text"
                value={cloneCodeInput}
                onChange={(e) => {
                  setCloneCodeInput(e.target.value)
                  if (resolvedClone) setResolvedClone(null)
                }}
                placeholder="Ví dụ: vtauto:vtauto-v2-r1"
                disabled={savingUi || resolvingClone}
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-slate-400 focus:outline-none disabled:opacity-60"
              />
              <button
                type="button"
                data-testid="ui-clone-check-btn"
                disabled={savingUi || resolvingClone || !cloneCodeInput.trim()}
                onClick={() => void handleResolveCloneCode()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-brand-600 bg-white px-3 py-1.5 text-xs font-bold text-brand-600 hover:bg-brand-50 disabled:opacity-50"
              >
                {resolvingClone ? <Loader2 size={13} className="animate-spin" /> : <Layers size={13} />}
                <span>Áp dụng giao diện</span>
              </button>
            </div>
          </div>

          {resolvedClone && (
            <div
              data-testid="ui-clone-confirm-box"
              className="sm:col-span-2 flex flex-col gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-slate-800"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-900">
                    Xác nhận sao chép giao diện sang {site.name}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Website nguồn: <strong className="text-slate-900">{resolvedClone.sourceSiteName}</strong>
                    {resolvedClone.sourceSiteCode ? ` (${resolvedClone.sourceSiteCode})` : ''} · Phiên bản:{' '}
                    <strong className="font-mono text-slate-900">{resolvedClone.targetVersion.id}</strong> (
                    {resolvedClone.targetVersion.name})
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Toàn bộ logo, tên thương hiệu, SĐT, địa chỉ, MXH, tên miền, analytics, Telegram và dữ liệu xe/ảnh R2 dùng chung được giữ nguyên; tự động cập nhật giao diện sẽ giữ ở trạng thái TẮT.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="ui-clone-cancel-btn"
                    disabled={savingUi}
                    onClick={() => setResolvedClone(null)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    data-testid="ui-clone-confirm-btn"
                    disabled={savingUi}
                    onClick={() => void handleConfirmApplyClone()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
                  >
                    {savingUi ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                    <span>Xác nhận áp dụng</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Chọn & áp dụng phiên bản thủ công + Công tắc tự động cập nhật */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor={`ui-version-select-${site.id}`} className="block text-xs font-semibold text-slate-700">
              Danh sách phiên bản khả dụng
            </label>
            <div className="flex gap-2">
              <select
                id={`ui-version-select-${site.id}`}
                data-testid="ui-version-select"
                value={selectedUiVersion}
                onChange={(e) => setSelectedUiVersion(e.target.value)}
                disabled={savingUi}
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-slate-400 focus:outline-none disabled:opacity-60"
              >
                {availableVersions.map((ver) => (
                  <option key={ver.id} value={ver.id}>
                    {ver.name} ({ver.id})
                  </option>
                ))}
              </select>
              <button
                type="button"
                data-testid="ui-version-apply-btn"
                disabled={savingUi || selectedUiVersion === resolvedCurrentUi.id}
                onClick={() => void handleApplyUiVersion()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
              >
                {savingUi ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                <span>Áp dụng</span>
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              {availableVersions.find((v) => v.id === selectedUiVersion)?.description}
            </p>
          </div>

          <div className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-800">Tự động cập nhật giao diện</div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                  Mặc định TẮT với đối tác để giữ nguyên bố cục. Khi BẬT, chỉ cập nhật phiên bản tương thích đã phát hành và không ghi đè bản tùy chỉnh.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                data-testid="ui-auto-update-switch"
                aria-checked={autoUpdateUi}
                aria-label="Tự động cập nhật giao diện"
                disabled={savingUi}
                onClick={() => void handleToggleAutoUpdate(!autoUpdateUi)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600 disabled:opacity-60 ${
                  autoUpdateUi ? 'bg-brand-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                    autoUpdateUi ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200/70 pt-2">
              <span className="text-[11px] text-slate-500">
                {previousVersion ? (
                  <>Phiên bản trước: <strong className="font-mono text-slate-700">{previousVersion}</strong></>
                ) : (
                  'Chưa có phiên bản trước đó'
                )}
              </span>
              <button
                type="button"
                data-testid="ui-version-rollback-btn"
                disabled={savingUi || !previousVersion}
                onClick={() => void handleRollbackUiVersion()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45"
              >
                <RotateCcw size={12} />
                <span>Quay lại phiên bản trước</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {!isPrimaryVtAuto && (
      <form
        onSubmit={handleSaveDomainAndStatus}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Globe2 size={16} className="text-brand-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">Tên miền & Trạng thái website</h2>
              <p className="text-xs text-slate-500">
                Cấu hình tên miền riêng và trạng thái hoạt động công khai của {site.name}.
              </p>
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            <span>{saving ? 'Đang lưu...' : 'Lưu cài đặt'}</span>
          </button>
        </div>

        {notice && (
          <div
            className={`flex items-center gap-1.5 rounded-xl border p-3 text-xs font-medium ${
              notice.kind === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {notice.kind === 'success' && <Check size={14} />}
            <span>{notice.text}</span>
          </div>
        )}

        {verifyMessage && (
          <div className="flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs font-medium text-blue-800">
            <CheckCircle2 size={14} />
            <span>{verifyMessage}</span>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Tên miền website</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                placeholder="https://tauto.fun"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={verifying || !domainInput.trim()}
                onClick={() => void handleVerifyDomain()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {verifying ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
                <span>Kiểm tra</span>
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Trạng thái website</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'draft' | 'disabled' | 'active')}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-slate-400 focus:outline-none"
            >
              <option value="draft">Bản nháp (Chưa công khai)</option>
              <option value="disabled">Đã tắt</option>
              <option value="active">Hoạt động công khai</option>
            </select>
          </div>
        </div>
      </form>
      )}

      {!isPrimaryVtAuto && (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <SiteTelegramSettingsSection
          mode="admin"
          site={site}
          onSiteUpdated={onSiteUpdated}
        />
      </div>
      )}
    </div>
  )
}
