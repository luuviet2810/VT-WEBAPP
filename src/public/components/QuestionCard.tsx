import type { ReactNode } from 'react'

interface Props {
  title: string
  titleId: string
  htmlFor?: string
  required?: boolean
  rightMeta?: ReactNode
  hint?: string
  children: ReactNode
  className?: string
  testId?: string
}

/**
 * Thẻ câu hỏi dùng chung cho Bước 1 & Bước 2:
 * - Nền #F5F9FF siêu nhạt, viền 1px #E6EEF8, bo góc 16px, padding 14–16px.
 * - Tách bạch từng nhóm câu hỏi mà không cần đường kẻ ngang dư thừa.
 */
export default function QuestionCard({
  title,
  titleId,
  htmlFor,
  required = false,
  rightMeta,
  hint,
  children,
  className = '',
  testId,
}: Props) {
  return (
    <section
      data-testid={testId}
      aria-labelledby={titleId}
      className={`rounded-[16px] border border-[var(--public-border,#E6EEF8)] bg-[var(--public-page-bg,#F5F9FF)] p-3 sm:p-4 ${className}`}
    >
      <div className="mb-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          {htmlFor ? (
            <label
              id={titleId}
              htmlFor={htmlFor}
              className="text-[18px] font-semibold leading-snug text-[var(--public-primary,#0F2744)] sm:text-[20px]"
            >
              {title}
              {required && <span className="ml-1 text-rose-600">*</span>}
            </label>
          ) : (
            <h3
              id={titleId}
              className="text-[18px] font-semibold leading-snug text-[var(--public-primary,#0F2744)] sm:text-[20px]"
            >
              {title}
              {required && <span className="ml-1 text-rose-600">*</span>}
            </h3>
          )}
          {rightMeta && <div className="shrink-0">{rightMeta}</div>}
        </div>
        {hint && (
          <p className="mt-1 text-[13px] italic leading-snug text-[var(--public-secondary-text,#52657D)]">{hint}</p>
        )}
      </div>
      {children}
    </section>
  )
}
