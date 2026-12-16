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
      style={{ bottom: 'max(12px, env(safe-area-inset-bottom))', ...btnStyle }}
      className="public-theme-request-btn fixed left-3 sm:left-4 z-40 inline-flex min-h-[46px] items-center gap-2 rounded-full border border-[var(--public-border-tint,#d2dbe6)] bg-white/95 px-3 py-2 text-[12px] font-bold text-[var(--public-secondary,#0F2744)] shadow-lg backdrop-blur transition-transform hover:border-[var(--public-primary,#14243e)] hover:bg-[var(--public-primary-soft,#f3f5f8)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-primary,#14243e)] active:scale-95 sm:px-4 sm:text-[15px]"
    >
      <span className="public-theme-request-icon flex h-7 w-7 items-center justify-center rounded-full bg-[var(--public-secondary,#14243e)] text-white">
        <Search size={15} />
      </span>
      <span className="whitespace-nowrap">{customText.requestButtonLabel?.trim() || 'Tìm xe theo yêu cầu'}</span>
    </button>
  )
}
