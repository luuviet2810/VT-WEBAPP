import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Globe2, Loader2, LogOut, ShieldCheck } from 'lucide-react'
import { apiGet, apiPost, apiPut, getApiBaseUrl } from '../services/api.client'
import { useAuthStore } from '../store/useAuthStore'
import {
  BrandingCmsEditor,
  EditorForm,
  TabKey,
  UploadField,
  WhiteLabelSite,
  blankForm,
  buildBrandingPayload,
  directPutToPresignedR2,
  fromSite,
  isValidWebUrl,
  normalizeDomainToOrigin,
  serializeForm,
} from '../components/WhiteLabelSitesEditor'

const WebsiteBuilderWorkspace = lazy(() => import('../modules/website-builder/editor/WebsiteBuilderWorkspace'))

function PartnerBuilderView({ siteId }: { siteId: string }) {
  return <WebsiteBuilderWorkspace mode="partner" initialSiteId={siteId} />
}

export default function PartnerPortal() {
  const navigate = useNavigate()
  const { currentUser, logout } = useAuthStore()

  const [sites, setSites] = useState<WhiteLabelSite[]>([])
  const [selectedId, setSelectedId] = useState<string>('')
  const [form, setForm] = useState<EditorForm>(blankForm)
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => serializeForm(blankForm()))
  const [tab, setTab] = useState<TabKey>('branding')
  const [builderMode, setBuilderMode] = useState(false)
  const [loading, setLoading] = useState(true)
  const [uploadingField, setUploadingField] = useState<UploadField | null>(null)
  const [saving, setSaving] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string; onRetry?: () => void } | null>(null)

  const savingRef = useRef(false)
  const uploadingRef = useRef(false)
  const previewingRef = useRef(false)
  const uploadAbortRef = useRef<AbortController | null>(null)
  const saveAbortRef = useRef<AbortController | null>(null)
  const previewAbortRef = useRef<AbortController | null>(null)

  const abortInFlight = () => {
    uploadAbortRef.current?.abort()
    saveAbortRef.current?.abort()
    previewAbortRef.current?.abort()
  }

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    apiGet<WhiteLabelSite[]>('/api/partner/sites', { signal: controller.signal, timeoutMs: 15000 })
      .then((rows) => {
        if (!active) return
        setSites(rows)
        if (rows.length > 0) {
          const first = rows[0]
          const nextForm = fromSite(first)
          setSelectedId(String(first.id))
          setForm(nextForm)
          setSavedSnapshot(serializeForm(nextForm))
        }
      })
      .catch((err) => {
        if (active) {
          setFeedback({
            kind: 'error',
            text: err instanceof Error ? err.message : 'Không thể tải thông tin website được phân quyền.',
          })
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      controller.abort()
      abortInFlight()
    }
  }, [])

  const selectedSite = useMemo(
    () => sites.find((s) => String(s.id) === selectedId) || null,
    [sites, selectedId],
  )

  function handleSiteUpdated(updated: WhiteLabelSite) {
    setSites((current) => current.map((s) => (String(s.id) === String(updated.id) ? updated : s)))
  }

  const isDirty = useMemo(() => serializeForm(form) !== savedSnapshot, [form, savedSnapshot])

  function selectSite(id: string) {
    abortInFlight()
    setUploadingField(null)
    setSaving(false)
    setPreviewing(false)
    uploadingRef.current = false
    savingRef.current = false
    previewingRef.current = false
    setSelectedId(id)
    const site = sites.find((s) => String(s.id) === id)
    if (site) {
      const nextForm = fromSite(site)
      setForm(nextForm)
      setSavedSnapshot(serializeForm(nextForm))
      setFeedback(null)
    }
  }

  function updateField<K extends keyof EditorForm>(key: K, value: EditorForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
    setFeedback(null)
  }

  async function saveChanges(): Promise<WhiteLabelSite | null> {
    if (!selectedId || savingRef.current) return null
    const siteName = form.siteName.trim()
    if (!siteName) {
      setFeedback({ kind: 'error', text: 'Vui lòng nhập Tên thương hiệu trước khi lưu.' })
      return null
    }
    const socialChecks: Array<[string, string]> = [
      ['Facebook', form.facebookUrl],
      ['Messenger', form.messengerUrl],
      ['Zalo', form.zaloUrl],
      ['KakaoTalk', form.kakaoUrl],
      ['TikTok', form.tiktokUrl],
    ]
    for (const [label, url] of socialChecks) {
      if (!isValidWebUrl(url)) {
        setFeedback({ kind: 'error', text: `Đường dẫn ${label} phải bắt đầu bằng https:// hoặc http://.` })
        return null
      }
    }

    let normalizedOrigin: string | null = null
    try {
      normalizedOrigin = normalizeDomainToOrigin(form.domainInput)
    } catch {
      setFeedback({ kind: 'error', text: 'Tên miền không hợp lệ. Vui lòng nhập dạng https://ten-mien.com.' })
      return null
    }

    const controller = new AbortController()
    saveAbortRef.current = controller
    savingRef.current = true
    setSaving(true)
    setFeedback(null)
    try {
      const saved = await apiPut<WhiteLabelSite>(
        `/api/partner/sites/${encodeURIComponent(selectedId)}/branding`,
        {
          siteName,
          origin: normalizedOrigin,
          branding: buildBrandingPayload(form),
        },
        { signal: controller.signal, timeoutMs: 20000 },
      )
      setSites((current) => current.map((s) => (String(s.id) === String(saved.id) ? saved : s)))
      const nextForm = fromSite(saved)
      setForm(nextForm)
      setSavedSnapshot(serializeForm(nextForm))
      setFeedback({ kind: 'success', text: 'Đã lưu thay đổi thương hiệu.' })
      return saved
    } catch (err) {
      if ((err as { errorCode?: string })?.errorCode !== 'aborted') {
        setFeedback({
          kind: 'error',
          text: `Không thể lưu thay đổi: ${err instanceof Error ? err.message : 'lỗi không xác định'}`,
          onRetry: () => void saveChanges(),
        })
      }
      return null
    } finally {
      savingRef.current = false
      setSaving(false)
      if (saveAbortRef.current === controller) saveAbortRef.current = null
    }
  }

  async function handleUpload(field: UploadField, file: File) {
    if (!selectedId || uploadingRef.current) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || !file.size || file.size > 2 * 1024 * 1024) {
      setFeedback({ kind: 'error', text: 'Vui lòng chọn ảnh PNG, JPEG hoặc WebP dung lượng tối đa 2 MB.' })
      return
    }
    const controller = new AbortController()
    uploadAbortRef.current = controller
    uploadingRef.current = true
    setUploadingField(field)
    setFeedback(null)
    try {
      const presigned = await apiPost<{ uploadUrl: string; key: string; path: string }>(
        `/api/partner/sites/${encodeURIComponent(selectedId)}/assets/presigned-upload`,
        {
          fileName: file.name || `${field}.png`,
          fileSize: file.size,
          mimeType: file.type,
        },
        { signal: controller.signal, timeoutMs: 15000 },
      )
      await directPutToPresignedR2(presigned.uploadUrl, file, controller.signal, 25000)
      const confirmed = await apiPost<{ verified: boolean; path: string }>(
        `/api/partner/sites/${encodeURIComponent(selectedId)}/assets/confirm-upload`,
        { key: presigned.key },
        { signal: controller.signal, timeoutMs: 15000 },
      )
      updateField(field, `${getApiBaseUrl()}${confirmed.path}`)
      setFeedback({ kind: 'success', text: 'Đã tải ảnh lên. Nhấn "Lưu thay đổi" để áp dụng.' })
    } catch (err) {
      if ((err as { errorCode?: string })?.errorCode !== 'aborted') {
        setFeedback({
          kind: 'error',
          text: `Không thể tải ảnh lên: ${err instanceof Error ? err.message : 'lỗi không xác định'}`,
          onRetry: () => void handleUpload(field, file),
        })
      }
    } finally {
      uploadingRef.current = false
      setUploadingField(null)
      if (uploadAbortRef.current === controller) uploadAbortRef.current = null
    }
  }

  async function openPreview() {
    if (!selectedId || previewingRef.current) return
    const tabWindow = window.open('', '_blank')
    if (!tabWindow) {
      setFeedback({ kind: 'error', text: 'Trình duyệt đã chặn cửa sổ xem trước. Vui lòng cho phép mở tab mới.' })
      return
    }
    tabWindow.opener = null

    if (isDirty) {
      const saved = await saveChanges()
      if (!saved) {
        tabWindow.close()
        return
      }
    }

    const controller = new AbortController()
    previewAbortRef.current = controller
    previewingRef.current = true
    setPreviewing(true)
    try {
      const { token } = await apiPost<{ token: string }>(
        `/api/partner/sites/${encodeURIComponent(selectedId)}/preview-token`,
        undefined,
        { signal: controller.signal, timeoutMs: 20000 },
      )
      tabWindow.location.replace(`${window.location.origin}/?mode=public#preview=${encodeURIComponent(token)}`)
    } catch (err) {
      tabWindow.close()
      if ((err as { errorCode?: string })?.errorCode !== 'aborted') {
        setFeedback({
          kind: 'error',
          text: `Không thể mở xem trước: ${err instanceof Error ? err.message : 'lỗi không xác định'}`,
          onRetry: () => void openPreview(),
        })
      }
    } finally {
      previewingRef.current = false
      setPreviewing(false)
      if (previewAbortRef.current === controller) previewAbortRef.current = null
    }
  }

  async function handleLogout() {
    await logout()
    navigate('/partner/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-[#f5f8fc]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Globe2 size={20} />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">
                {form.siteName.trim() || 'Cổng quản lý website đối tác'}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck size={13} className="text-emerald-600" />
                <span>{currentUser?.email}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {currentUser?.role !== 'partner' && (
              <button
                type="button"
                onClick={() => navigate('/')}
                className="btn-secondary !min-h-[38px] !px-3.5 !py-1.5 text-xs"
              >
                Quay lại trang nhân viên
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="btn-secondary !min-h-[38px] !px-3.5 !py-1.5 text-xs"
            >
              <LogOut size={14} />
              Đăng xuất
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 pb-24 sm:px-6">
        {sites.length > 1 && (
          <section className="card p-4">
            <div className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-400">
              Website được phân quyền
            </div>
            <div className="flex flex-wrap gap-2">
              {sites.map((site) => (
                <button
                  key={site.id}
                  type="button"
                  disabled={saving}
                  onClick={() => selectSite(String(site.id))}
                  className={`rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                    String(site.id) === selectedId
                      ? 'border-brand-500 bg-brand-50 text-brand-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {site.name}
                </button>
              ))}
            </div>
          </section>
        )}

        {loading ? (
          <div className="card flex items-center gap-2 p-8 text-sm text-slate-500">
            <Loader2 size={18} className="animate-spin" />
            Đang tải cấu hình website...
          </div>
        ) : sites.length === 0 ? (
          <div className="card p-8 text-center text-sm text-slate-600">
            Tài khoản của bạn chưa được phân quyền quản lý website nào hoặc quyền truy cập đã bị thu hồi.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5">
              <div className="text-xs font-semibold text-slate-600">
                Chế độ chỉnh sửa: <span className="font-bold text-slate-900">{builderMode ? 'Thiết kế website trực quan' : 'Cấu hình thương hiệu & liên hệ'}</span>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setBuilderMode(false)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold ${!builderMode ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600'}`}
                >
                  Cấu hình cơ bản
                </button>
                <button
                  type="button"
                  onClick={() => setBuilderMode(true)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold ${builderMode ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600'}`}
                >
                  Thiết kế website
                </button>
              </div>
            </div>

            {builderMode ? (
              <Suspense fallback={<div className="card p-8 text-sm text-slate-500">Đang tải trình thiết kế website...</div>}>
                <PartnerBuilderView siteId={selectedId} />
              </Suspense>
            ) : (
              <BrandingCmsEditor
                mode="partner"
                form={form}
                tab={tab}
                uploadingField={uploadingField}
                saving={saving}
                previewing={previewing}
                isDirty={isDirty}
                feedback={feedback}
                site={selectedSite}
                onSiteUpdated={handleSiteUpdated}
                onTabChange={setTab}
                onUpdateField={updateField}
                onReplaceForm={(next) => {
                  setForm(next)
                  setFeedback(null)
                }}
                onDiscard={() => {
                  const reset = selectedSite ? fromSite(selectedSite) : blankForm()
                  setForm(reset)
                  setFeedback(null)
                }}
                onUpload={(field, file) => void handleUpload(field, file)}
                onSave={() => void saveChanges()}
                onPreview={() => void openPreview()}
              />
            )}
          </div>
        )}
      </main>
    </div>
  )
}
