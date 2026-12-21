import { Search } from 'lucide-react'
import { useBuilderElementStyle, useDesignCustomText } from '../BuilderBridge'

interface Props {
  visible: boolean
  onClick: () => void
}

/**
 * Nút mở lại biểu mẫu "Tìm xe theo yêu cầu" đặt cố định góc dưới trái (tách biệt hoàn toàn
 * với ContactBubble ở góc dưới phải và tôn trọng safe-area iPhone).
 */
export default function CarRequestTriggerButton({ visible, onClick }: Props) {
  const btnStyle = useBuilderElementStyle('request-button')
  const customText = useDesignCustomText()
  if (!visible) return null

  return (
    <button
      type="button"
      data-wb-id="request-button"
      data-testid="open-car-request-trigger"
      onClick={onClick}
      style={btnStyle}
      className="public-theme-request-btn fixed bottom-[max(10px,env(safe-area-inset-bottom,0px))] left-3 z-40 inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--public-border-tint,#d2dbe6)] bg-white/95 px-2.5 py-1.5 text-[11px] font-bold text-[var(--public-secondary,#0F2744)] shadow-md backdrop-blur transition-transform hover:border-[var(--public-primary,#14243e)] hover:bg-[var(--public-primary-soft,#f3f5f8)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-primary,#14243e)] active:scale-95 sm:bottom-4 sm:left-4 sm:h-11 sm:gap-2 sm:px-3.5 sm:text-sm"
    >
      <span className="public-theme-request-icon flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--public-secondary,#14243e)] text-white sm:h-7 sm:w-7">
        <Search size={13} />
      </span>
      <span className="whitespace-nowrap">{customText.requestButtonLabel?.trim() || 'Tìm xe theo yêu cầu'}</span>
    </button>
  )
}
