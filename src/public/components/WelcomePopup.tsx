import { useEffect, useRef } from 'react'
import { Car, ChevronRight, Search, X } from 'lucide-react'
import { PublicLogo } from './PublicHeader'
import { usePublicScrollLock } from '../utils/scrollLock'

interface Props {
  open: boolean
  onChooseBrowse: () => void
  onChooseRequestCar: () => void
  onDismiss: () => void
}

/**
 * Welcome Popup (Section 5 & 6):
 * - Phong cách Apple tối giản, nền trắng/xám xanh nhạt/navy, dùng VTLogo chính thức.
 * - Desktop: modal giữa màn hình; Mobile: bottom sheet hỗ trợ safe-area iPhone.
 * - Quản lý focus, đóng bằng Escape / nút X / Bỏ qua, khóa cuộn nền an toàn.
 */
export default function WelcomePopup({
  open,
  onChooseBrowse,
  onChooseRequestCar,
  onDismiss,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const onDismissRef = useRef(onDismiss)
  onDismissRef.current = onDismiss

  usePublicScrollLock(open)

  useEffect(() => {
    if (!open) return
    previousFocusRef.current = document.activeElement as HTMLElement | null

    const focusTimer = setTimeout(() => {
      closeBtnRef.current?.focus()
    }, 30)

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        onDismissRef.current()
      }
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      clearTimeout(focusTimer)
      window.removeEventListener('keydown', handleKeyDown)
      previousFocusRef.current?.focus?.()
    }
  }, [open])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-[2px] sm:items-center sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-popup-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss()
      }}
    >
      <div
        ref={containerRef}
        className="animate-sheet-up relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[24px] bg-white shadow-2xl sm:max-w-[460px] sm:rounded-[24px]"
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        {/* Top bar với logo website & nút đóng */}
        <div className="flex items-center justify-between px-4 pb-1 pt-4 sm:px-6 sm:pt-5">
          <PublicLogo className="h-9 w-auto" />
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onDismiss}
            aria-label="Đóng thông báo chào"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-primary,#2684DF)] active:scale-95"
          >
            <X size={20} />
          </button>
        </div>

        {/* Nội dung chính */}
        <div className="overflow-y-auto px-4 pb-2 pt-2 sm:px-6">
          <h2
            id="welcome-popup-title"
            className="text-[24px] font-bold leading-tight tracking-tight text-[var(--public-secondary,#0F2744)] sm:text-[26px]"
          >
            Hôm nay bạn muốn làm gì?
          </h2>

          <div className="mt-4 space-y-3">
            {/* Lựa chọn 1 */}
            <button
              type="button"
              data-testid="welcome-choice-browse"
              onClick={onChooseBrowse}
              className="group flex min-h-[76px] w-full items-center gap-3.5 rounded-[16px] border-2 border-transparent bg-[var(--public-muted,#F5F7FA)] p-4 text-left transition-colors hover:border-[var(--public-border-tint,rgba(38,132,223,0.4))] hover:bg-[var(--public-primary-soft,#EFF5FD)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-primary,#2684DF)] active:scale-[0.985]"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-white text-[var(--public-primary,#1D6CD0)] shadow-xs">
                <Car size={26} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-bold leading-snug text-[var(--public-secondary,#0F2744)]">
                  Lướt chơi chơi, thấy ưng thì mua
                </span>
                <span className="mt-0.5 block text-[14px] leading-snug text-slate-600 sm:text-[15px]">
                  Xem danh sách xe đang có.
                </span>
              </span>
              <ChevronRight size={20} className="shrink-0 text-slate-400" aria-hidden="true" />
            </button>

            {/* Lựa chọn 2 */}
            <button
              type="button"
              data-testid="welcome-choice-request"
              onClick={onChooseRequestCar}
              className="group flex min-h-[88px] w-full items-center gap-3.5 rounded-[16px] border-2 border-[var(--public-primary,#2684DF)] bg-[var(--public-primary-soft,#E8F2FF)] p-4 text-left transition-colors hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-primary,#2684DF)] active:scale-[0.985]"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[var(--public-primary,#2684DF)] text-white shadow-xs">
                <Search size={25} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-bold leading-snug text-[var(--public-secondary,#0D4A9E)]">
                  Tìm xe theo yêu cầu
                </span>
                <span className="mt-0.5 block text-[14px] leading-snug text-[var(--public-secondary,#1F4B85)] opacity-85 sm:text-[15px]">
                  Bạn muốn tìm xe thế nào? Trả lời các câu hỏi này mình sẽ liên hệ lại cho bạn ngay!!!
                </span>
              </span>
              <ChevronRight size={20} className="shrink-0 text-[var(--public-primary,#1D6CD0)]" aria-hidden="true" />
            </button>
          </div>

          {/* Nút Bỏ qua */}
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={onDismiss}
              className="min-h-[44px] rounded-xl px-5 text-[15px] font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-primary,#2684DF)]"
            >
              Bỏ qua
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
