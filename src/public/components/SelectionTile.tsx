import type { ReactNode } from 'react'
import { Check } from 'lucide-react'

export interface SelectionTileProps {
  label: string
  icon?: ReactNode
  trailingIcon?: ReactNode
  badgeText?: string | null
  selected: boolean
  expanded?: boolean
  onSelect: () => void
  layout?: 'row' | 'stack'
  disabled?: boolean
  selectionMode?: 'checkbox' | 'radio'
  className?: string
  testId?: string
}

/**
 * Ô lựa chọn cảm ứng dùng chung (Giai đoạn 1.1):
 * - Mặc định: nền trắng #FFFFFF, viền 2px #E2E8F0, chữ navy #0F2744 căn giữa.
 * - Được chọn: nền #E8F2FF, viền 2px #2684DF, chữ #1765BA, tick cố định góc trên phải
 *   nên KHÔNG làm lệch vị trí chữ hay đổi chiều cao tile khi bấm chọn.
 * - Không dùng overflow-wrap:anywhere / word-break:break-all để giữ nguyên vẹn từ.
 */
export default function SelectionTile({
  label,
  icon,
  trailingIcon,
  badgeText,
  selected,
  expanded,
  onSelect,
  layout = 'row',
  disabled = false,
  selectionMode = 'checkbox',
  className = '',
  testId,
}: SelectionTileProps) {
  const isStack = layout === 'stack'
  const isHighlighted = selected || Boolean(expanded)

  return (
    <button
      type="button"
      data-testid={testId}
      role={selectionMode === 'radio' ? 'radio' : undefined}
      aria-checked={selectionMode === 'radio' ? selected : undefined}
      aria-pressed={selectionMode === 'checkbox' && expanded === undefined ? selected : undefined}
      aria-expanded={expanded}
      disabled={disabled}
      onClick={onSelect}
      className={`relative flex h-full min-h-[48px] w-full select-none flex-col items-center justify-center rounded-[14px] border-2 px-0.5 py-2 text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-accent,#2684DF)] focus-visible:ring-offset-1 active:scale-[0.985] disabled:pointer-events-none disabled:opacity-45 min-[360px]:px-1.5 sm:px-2.5 ${
        isStack ? 'gap-1.5 py-2.5' : ''
      } ${
        isHighlighted
          ? 'border-[var(--public-accent,#2684DF)] bg-[var(--public-soft-surface,#E8F2FF)] text-[var(--public-primary,#1765BA)]'
          : 'border-[var(--public-border,#E2E8F0)] bg-white text-[var(--public-primary,#0F2744)] active:bg-[var(--public-page-bg,#F5F9FF)]'
      } ${className}`}
    >
      {/* Dấu tick cố định ở góc trên phải — không chiếm bề ngang hay làm lệch chữ giữa ô */}
      {selected && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--public-accent,#2684DF)] text-[var(--public-on-accent,#ffffff)]"
        >
          <Check size={10} strokeWidth={3} />
        </span>
      )}

      {isStack && icon && (
        <span
          className={`flex h-6 w-6 items-center justify-center ${
            isHighlighted ? 'text-[var(--public-primary,#1765BA)]' : 'text-[var(--public-secondary-text,#3B5575)]'
          }`}
          aria-hidden="true"
        >
          {icon}
        </span>
      )}

      <span className="inline-flex max-w-full items-center justify-center gap-1 whitespace-normal text-[12.5px] font-semibold leading-snug tracking-[-0.01em] min-[360px]:text-[14px] min-[390px]:text-[15.5px] min-[412px]:text-[16px]">
        <span className="whitespace-normal">{label}</span>
        {badgeText && (
          <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[var(--public-accent,#2684DF)] px-1.5 text-[11px] font-bold text-[var(--public-on-accent,#ffffff)]">
            {badgeText}
          </span>
        )}
        {trailingIcon && <span className="inline-flex shrink-0 items-center">{trailingIcon}</span>}
      </span>
    </button>
  )
}
