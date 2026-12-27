import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, CheckCircle2, Loader2, X } from 'lucide-react'
import { PublicLogo } from './PublicHeader'
import { createInitialCarRequestState, isCarRequestDirty } from '../config/carCatalog'
import { trackCarRequestFunnelEvent } from '../config/welcomePopupConfig'
import { trackPublicEvent } from '../analytics'
import {
  CarRequestSubmitError,
  createIdempotencyKey,
  isCarRequestMockEnabled,
  submitCarRequest,
} from '../services/carRequestApi'
import { useBranding } from '../SiteSettingsContext'
import type { CarRequestFormState } from '../types/carRequest'
import { parseAndValidateKoreanPhone } from '../utils/phoneKr'
import CarRequestStep1 from './CarRequestStep1'
import CarRequestStep2 from './CarRequestStep2'
import { usePublicScrollLock } from '../utils/scrollLock'

let modalHistoryTokenSeq = 0
let activeModalHistoryToken: number | null = null
let pendingHistoryBackTimer: ReturnType<typeof setTimeout> | null = null

interface Props {
  open: boolean
  presentation?: 'modal' | 'page'
  form: CarRequestFormState
  onFormChange: (next: CarRequestFormState) => void
  onClose: () => void
  onResetForm: () => void
}

/**
 * Modal / Sheet biểu mẫu Tìm xe theo yêu cầu (2 bước + màn hình hoàn tất):
 * - Mobile: full-height dvh sheet với header + footer sticky, hỗ trợ safe-area iPhone.
 * - Desktop: modal giữa màn hình, tối đa 620px, cuộn mượt bên trong.
 * - Bảo toàn lựa chọn giữa 2 bước & vị trí cuộn mỗi bước; xác nhận thoát chỉ khi có thay đổi chưa lưu.
 * - Hỗ trợ nút Back Android/trình duyệt qua history state nhẹ, không làm thoát nhầm website.
 */
export default function CarRequestModal({
  open,
  presentation = 'modal',
  form,
  onFormChange,
  onClose,
  onResetForm,
}: Props) {
  const isPage = presentation === 'page'
  const { name: brandName, siteAttributionToken, isPreview } = useBranding()
  const [step, setStep] = useState<1 | 2 | 'success'>(1)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submittedCode, setSubmittedCode] = useState<string | null>(null)
  const [simulateNetworkError, setSimulateNetworkError] = useState(false)
  const [showExitConfirm, setShowExitConfirm] = useState(false)
  const mockModeActive = isCarRequestMockEnabled()

  const bodyRef = useRef<HTMLDivElement>(null)
  const stepScrollRef = useRef<Record<1 | 2, number>>({ 1: 0, 2: 0 })
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const historyActiveRef = useRef(false)
  const submittingLockRef = useRef(false)
  const idempotencyKeyRef = useRef<string>(createIdempotencyKey())

  const isDirty = isCarRequestDirty(form) && step !== 'success'

  // Lưu trạng thái refs để handler popstate / Escape luôn đọc giá trị mới nhất
  const stepRef = useRef(step)
  stepRef.current = step
  const isDirtyRef = useRef(isDirty)
  isDirtyRef.current = isDirty
  const showExitConfirmRef = useRef(showExitConfirm)
  showExitConfirmRef.current = showExitConfirm

  const finishClose = useCallback(() => {
    setShowExitConfirm(false)
    setSubmitError(null)
    if (stepRef.current === 'success') {
      setStep(1)
      stepScrollRef.current = { 1: 0, 2: 0 }
    }
    onClose()
  }, [onClose])

  const requestClose = useCallback(() => {
    if (submittingLockRef.current) return
    if (!isPage && isDirtyRef.current) {
      setShowExitConfirm(true)
      return
    }
    finishClose()
  }, [finishClose, isPage])

  usePublicScrollLock(open && !isPage)

  // Khóa cuộn nền, khôi phục focus & xử lý Back button Android khi mở modal
  useEffect(() => {
    if (!open || isPage) return
    const myToken = ++modalHistoryTokenSeq
    activeModalHistoryToken = myToken
    if (pendingHistoryBackTimer) {
      clearTimeout(pendingHistoryBackTimer)
      pendingHistoryBackTimer = null
    }
    previousFocusRef.current = document.activeElement as HTMLElement | null

    const focusTimer = setTimeout(() => {
      closeBtnRef.current?.focus()
    }, 30)

    // Đẩy history marker đúng 1 lần (an toàn tuyệt đối với StrictMode và đóng/mở lại nhanh)
    try {
      if (!window.history.state?.vtautoCarRequestModal) {
        window.history.pushState({ vtautoCarRequestModal: true }, '')
      }
      historyActiveRef.current = true
    } catch {
      historyActiveRef.current = false
    }

    function onPopState() {
      if (!historyActiveRef.current || activeModalHistoryToken !== myToken) return
      if (stepRef.current === 2) {
        try {
          window.history.pushState({ vtautoCarRequestModal: true }, '')
        } catch {
          // Ignore
        }
        goToStep(1)
        return
      }
      if (isDirtyRef.current) {
        try {
          window.history.pushState({ vtautoCarRequestModal: true }, '')
        } catch {
          // Ignore
        }
        setShowExitConfirm(true)
        return
      }
      historyActiveRef.current = false
      finishClose()
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (showExitConfirmRef.current) {
          setShowExitConfirm(false)
        } else {
          requestClose()
        }
      }
    }

    window.addEventListener('popstate', onPopState)
    window.addEventListener('keydown', onKeyDown)

    return () => {
      if (activeModalHistoryToken === myToken) {
        activeModalHistoryToken = null
      }
      clearTimeout(focusTimer)
      window.removeEventListener('popstate', onPopState)
      window.removeEventListener('keydown', onKeyDown)

      // Trì hoãn nhẹ để không pop nhầm khi StrictMode remount hoặc mở lại ngay
      pendingHistoryBackTimer = setTimeout(() => {
        pendingHistoryBackTimer = null
        if (activeModalHistoryToken !== null) return
        if (historyActiveRef.current) {
          historyActiveRef.current = false
          try {
            if (window.history.state?.vtautoCarRequestModal) {
              window.history.back()
            }
          } catch {
            // Ignore
          }
        }
      }, 40)
      previousFocusRef.current?.focus?.()
    }
  }, [open, isPage, finishClose, requestClose])

  function goToStep(nextStep: 1 | 2) {
    if (bodyRef.current && (step === 1 || step === 2)) {
      stepScrollRef.current[step] = isPage ? window.scrollY : bodyRef.current.scrollTop
    }
    setSubmitError(null)
    setStep(nextStep)
    if (nextStep === 2) {
      trackCarRequestFunnelEvent('form_step_1_complete')
    }
    requestAnimationFrame(() => {
      if (isPage) {
        window.scrollTo(0, nextStep === 2 ? 0 : stepScrollRef.current[1])
        return
      }
      if (!bodyRef.current) return
      if (nextStep === 2) {
        bodyRef.current.scrollTop = 0
      } else {
        bodyRef.current.scrollTop = stepScrollRef.current[1] ?? 0
      }
    })
  }

  function handleInputFocusIntoView(el: HTMLElement) {
    setTimeout(() => {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, 200)
  }

  const nameValid = form.step2.fullName.trim().length > 0
  const phoneValid = parseAndValidateKoreanPhone(form.step2.phoneInput).valid
  const canSubmit = nameValid && phoneValid && form.step2.consentAccepted && !submitting

  async function handleSubmit() {
    if (!canSubmit || submittingLockRef.current) return
    if (isPreview) {
      setSubmitError('Đang ở chế độ xem trước nội bộ — không gửi yêu cầu khách hàng hoặc tạo thông báo Telegram.')
      return
    }
    submittingLockRef.current = true
    setSubmitting(true)
    setSubmitError(null)

    try {
      const result = await submitCarRequest(form, {
        idempotencyKey: idempotencyKeyRef.current,
        simulateError: simulateNetworkError,
        siteAttributionToken,
      })
      setSubmittedCode(result.requestCode || null)
      trackCarRequestFunnelEvent('form_submit_success')
      trackPublicEvent('request_submit', { isPreview, siteAttributionToken })
      setStep('success')
      if (isPage) {
        onResetForm()
        window.scrollTo(0, 0)
      } else if (bodyRef.current) bodyRef.current.scrollTop = 0
    } catch (err: any) {
      if (err instanceof CarRequestSubmitError && err.errorCode === 'idempotency_conflict') {
        idempotencyKeyRef.current = createIdempotencyKey()
      }
      setSubmitError(err?.message || 'Gửi yêu cầu không thành công. Vui lòng thử lại.')
    } finally {
      submittingLockRef.current = false
      setSubmitting(false)
    }
  }

  function handleFinishSuccess() {
    onResetForm()
    idempotencyKeyRef.current = createIdempotencyKey()
    setSubmittedCode(null)
    setSimulateNetworkError(false)
    setStep(1)
    stepScrollRef.current = { 1: 0, 2: 0 }
    onClose()
  }

  function handleDiscardAndClose() {
    onFormChange(createInitialCarRequestState())
    idempotencyKeyRef.current = createIdempotencyKey()
    setSubmittedCode(null)
    setSimulateNetworkError(false)
    setStep(1)
    stepScrollRef.current = { 1: 0, 2: 0 }
    finishClose()
  }

  if (!open) return null

  return (
    <div
      data-testid={isPage ? 'car-request-page' : undefined}
      className={isPage ? 'mx-auto w-full max-w-3xl px-3 py-4 sm:px-6 sm:py-8' : 'fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-[2px] sm:items-center sm:p-4 animate-fade-in'}
      role={isPage ? undefined : 'dialog'}
      aria-modal={isPage ? undefined : true}
      aria-labelledby="car-request-modal-title"
      onClick={(e) => {
        if (!isPage && e.target === e.currentTarget && step !== 'success') requestClose()
      }}
    >
      {isPage && <h1 className="mb-4 text-center text-xl font-extrabold text-[var(--public-secondary,#14243e)] sm:text-2xl">Tìm xe theo yêu cầu</h1>}
      <div className={isPage ? 'relative flex w-full flex-col rounded-2xl border border-slate-200 bg-white shadow-sm' : 'animate-sheet-up relative flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-2xl sm:h-auto sm:max-h-[min(90dvh,860px)] sm:max-w-[620px] sm:rounded-[24px]'}>
        {/* ===== STICKY HEADER ===== */}
        <header className={`shrink-0 border-b border-slate-200/80 bg-white px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))] sm:px-6 sm:pt-4 ${isPage ? 'rounded-t-2xl' : ''}`}>
          <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
            {step === 2 ? (
              <button
                type="button"
                data-testid="step-back-btn"
                onClick={() => goToStep(1)}
                aria-label="Quay lại bước 1"
                className="inline-flex h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-1.5 text-[15px] font-semibold text-[var(--public-primary-hover,#1D6CD0)] transition-colors hover:bg-[var(--public-soft-surface,#E8F2FF)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-accent,#2684DF)]"
              >
                <ArrowLeft size={19} className="shrink-0" />
                <span>Quay lại</span>
              </button>
            ) : (
              isPage ? (
                <button type="button" onClick={step === 'success' ? handleFinishSuccess : requestClose} aria-label="Về danh sách xe" disabled={submitting} className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--public-primary,#0F2744)] hover:bg-slate-100">
                  <ArrowLeft size={20} />
                </button>
              ) : <PublicLogo className="h-7 w-auto" />
            )}

            <div className="min-w-0 text-center">
              {step !== 'success' && (
                <div data-testid="step-indicator" className="text-[12px] font-bold uppercase tracking-wide text-[var(--public-primary-hover,#1D6CD0)] sm:text-[13px]">
                  Bước {step}/2
                </div>
              )}
              <h2
                id="car-request-modal-title"
                className="text-[17px] font-bold leading-snug text-[var(--public-primary,#0F2744)] sm:text-[20px]"
              >
                {step === 1 && 'Nhu cầu tìm xe'}
                {step === 2 && 'Để mình liên hệ lại cho bạn nhé!'}
                {step === 'success' && 'Hoàn tất yêu cầu'}
              </h2>
            </div>

            {isPage ? <span className="w-11" aria-hidden="true" /> : <button
              ref={closeBtnRef}
              type="button"
              data-testid="car-request-close-btn"
              onClick={step === 'success' ? handleFinishSuccess : requestClose}
              aria-label="Đóng biểu mẫu"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-accent,#2684DF)] active:scale-95"
            >
              <X size={20} />
            </button>}
          </div>

          {/* Thanh tiến trình đơn giản */}
          {step !== 'success' && (
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
              <div
                className="h-full rounded-full bg-[var(--public-accent,#2684DF)] transition-all duration-200"
                style={{ width: step === 1 ? '50%' : '100%' }}
              />
            </div>
          )}
        </header>

        {/* ===== SCROLLABLE BODY ===== */}
        <div
          ref={bodyRef}
          data-testid="car-request-body"
          className={isPage ? 'bg-white px-3 py-3.5 sm:px-5 sm:py-4' : 'flex-1 overflow-y-auto overscroll-contain bg-white px-3 py-3.5 sm:px-5 sm:py-4'}
        >
          {step === 1 && (
            <CarRequestStep1
              value={form.step1}
              onChange={(step1) => onFormChange({ ...form, step1 })}
              onInputFocusIntoView={handleInputFocusIntoView}
            />
          )}

          {step === 2 && (
            <CarRequestStep2
              form={form}
              onChangeStep2={(step2) => {
                setSubmitError(null)
                onFormChange({ ...form, step2 })
              }}
              onEditStep1={() => goToStep(1)}
              submitError={submitError}
              onRetrySubmit={handleSubmit}
              simulateNetworkError={simulateNetworkError}
              onToggleSimulateNetworkError={setSimulateNetworkError}
              onInputFocusIntoView={handleInputFocusIntoView}
            />
          )}

          {step === 'success' && (
            <div
              data-testid="car-request-success"
              className="mx-auto flex max-w-md flex-col items-center py-8 text-center"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 size={38} />
              </div>
              <h3 className="mt-5 text-[24px] font-bold text-[var(--public-primary,#0F2744)] sm:text-[26px]">
                Cảm ơn bạn!
              </h3>
              <p className="mt-2.5 text-[16px] leading-relaxed text-slate-600">
                Mình đã nhận được yêu cầu tìm xe của bạn. {brandName || 'Đội ngũ tư vấn'} sẽ liên hệ lại để tư vấn nhé!
              </p>

              {submittedCode && (
                <div
                  data-testid="submitted-request-code"
                  className="mt-4 inline-flex items-center rounded-xl border border-[var(--public-accent,#2684DF)]/30 bg-[var(--public-soft-surface,#E8F2FF)] px-4 py-2 text-[14px] font-bold text-[var(--public-primary,#0D4A9E)]"
                >
                  Mã yêu cầu: {submittedCode}
                </div>
              )}

              {mockModeActive && (
                <div className="mt-5 rounded-xl border border-[var(--public-accent,#2684DF)]/30 bg-[var(--public-soft-surface,#E8F2FF)]/70 px-4 py-2.5 text-[13px] font-medium text-[var(--public-primary,#0D4A9E)]">
                  Chế độ Demo (Kiểm thử UI): Phản hồi trên chỉ là mô phỏng để duyệt giao diện, dữ liệu chưa gửi lên hệ thống thật.
                </div>
              )}
            </div>
          )}
        </div>

        {/* ===== STICKY FOOTER ===== */}
        <footer
          className={`shrink-0 border-t border-slate-200/80 bg-white px-4 pt-3 sm:px-6 ${isPage ? 'rounded-b-2xl' : ''}`}
          style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
        >
          {step === 1 && (
            <button
              type="button"
              data-testid="step1-continue-btn"
              onClick={() => goToStep(2)}
              className="flex h-[54px] w-full items-center justify-center rounded-[14px] bg-[var(--public-accent,#2684DF)] px-5 text-[16px] font-bold text-[var(--public-on-accent,#ffffff)] shadow-sm transition-colors hover:bg-[var(--public-primary-hover,#1D6CD0)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-accent,#2684DF)] focus-visible:ring-offset-1 active:scale-[0.99] sm:h-[56px]"
            >
              Tiếp tục
            </button>
          )}

          {step === 2 && (
            <div className="space-y-2">
              {!canSubmit && !submitting && (
                <p className="text-center text-[13px] font-medium text-slate-500">
                  Vui lòng nhập họ tên, số điện thoại hợp lệ và tích đồng ý để gửi yêu cầu.
                </p>
              )}
              <button
                type="button"
                data-testid="submit-car-request-btn"
                disabled={!canSubmit}
                onClick={handleSubmit}
                className="flex h-[54px] w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--public-accent,#2684DF)] px-5 text-[16px] font-bold text-[var(--public-on-accent,#ffffff)] shadow-sm transition-colors hover:bg-[var(--public-primary-hover,#1D6CD0)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-accent,#2684DF)] focus-visible:ring-offset-1 active:scale-[0.99] disabled:pointer-events-none disabled:bg-slate-200 disabled:text-slate-400 sm:h-[56px]"
              >
                {submitting ? (
                  <>
                    <Loader2 size={20} className="animate-spin" />
                    <span>Đang gửi yêu cầu...</span>
                  </>
                ) : (
                  <span>Gửi yêu cầu</span>
                )}
              </button>
            </div>
          )}

          {step === 'success' && (
            <button
              type="button"
              data-testid="success-continue-browse-btn"
              onClick={handleFinishSuccess}
              className="flex h-[54px] w-full items-center justify-center rounded-[14px] bg-[var(--public-primary,#0F2744)] px-5 text-[16px] font-bold text-white shadow-sm transition-colors hover:bg-[var(--public-primary-hover,#183B66)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-accent,#2684DF)] active:scale-[0.99] sm:h-[56px]"
            >
              Tiếp tục xem xe
            </button>
          )}
        </footer>

        {/* ===== XÁC NHẬN THOÁT KHI ĐÃ CÓ THAY ĐỔI ===== */}
        {!isPage && showExitConfirm && (
          <div
            data-testid="exit-confirm-overlay"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="exit-confirm-title"
            className="absolute inset-0 z-20 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
          >
            <div className="w-full max-w-sm rounded-[20px] bg-white p-5 shadow-2xl">
              <h3 id="exit-confirm-title" className="text-[18px] font-bold text-[var(--public-primary,#0F2744)]">
                Bạn muốn đóng biểu mẫu?
              </h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-slate-600">
                Các thông tin bạn đã chọn có thể được giữ lại nếu bạn mở lại sau, hoặc bạn có thể xóa để bắt đầu mới.
              </p>
              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  data-testid="exit-keep-editing-btn"
                  onClick={() => setShowExitConfirm(false)}
                  className="flex h-12 w-full items-center justify-center rounded-[12px] bg-[var(--public-accent,#2684DF)] text-[15px] font-bold text-[var(--public-on-accent,#ffffff)] hover:bg-[var(--public-primary-hover,#1D6CD0)]"
                >
                  Tiếp tục điền
                </button>
                <button
                  type="button"
                  data-testid="exit-save-draft-close-btn"
                  onClick={finishClose}
                  className="flex h-12 w-full items-center justify-center rounded-[12px] bg-[var(--public-muted,#F5F7FA)] text-[15px] font-semibold text-[var(--public-primary,#0F2744)] hover:bg-slate-200/70"
                >
                  Đóng tạm (giữ lựa chọn)
                </button>
                <button
                  type="button"
                  data-testid="exit-discard-close-btn"
                  onClick={handleDiscardAndClose}
                  className="flex h-11 w-full items-center justify-center rounded-[12px] text-[14px] font-semibold text-rose-600 hover:bg-rose-50"
                >
                  Xóa thông tin & đóng
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
