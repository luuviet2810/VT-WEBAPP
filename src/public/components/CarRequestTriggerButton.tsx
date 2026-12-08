import { Search } from 'lucide-react'

interface Props {
  visible: boolean
  onClick: () => void
}

/**
 * Nút mở lại biểu mẫu "Tìm xe theo yêu cầu" đặt cố định góc dưới trái (tách biệt hoàn toàn
 * với ContactBubble ở góc dưới phải và tôn trọng safe-area iPhone).
 */
export default function CarRequestTriggerButton({ visible, onClick }: Props) {
  if (!visible) return null

  return (
    <button
      type="button"
      data-testid="open-car-request-trigger"
      onClick={onClick}
      style={{ bottom: 'max(16px, env(safe-area-inset-bottom))' }}
      className="fixed left-4 z-40 inline-flex min-h-[46px] items-center gap-2 rounded-full border border-[#2684DF]/25 bg-white/95 px-3.5 py-2.5 text-[14px] font-bold text-[#0F2744] shadow-lg backdrop-blur transition-transform hover:border-[#2684DF] hover:bg-[#E8F2FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2684DF] active:scale-95 sm:px-4 sm:text-[15px]"
    >
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#2684DF] text-white">
        <Search size={15} />
      </span>
      <span className="whitespace-nowrap">Tìm xe theo yêu cầu</span>
    </button>
  )
}
