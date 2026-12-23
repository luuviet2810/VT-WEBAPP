import { useEffect, useRef, useState } from 'react'
import {
  BUDGET_MAX_LIMIT_KRW,
  BUDGET_MIN_LIMIT_KRW,
  BUDGET_PRESETS,
  BUDGET_STEPS_KRW,
  budgetKrwToPercent,
  findNearestBudgetStepIndex,
  formatBudgetRangeDisplay,
  KRW_NUMBER_FORMATTER,
  percentToBudgetKrw,
} from '../config/carCatalog'

interface Props {
  minKrw: number
  maxKrw: number
  onChange: (nextMinKrw: number, nextMaxKrw: number) => void
}

type DragHandle = 'min' | 'max'

/**
 * Dual-thumb Range Slider phi tuyến cho ngân sách (0–100 triệu KRW):
 * - Ánh xạ trực tiếp vị trí slider vào mảng BUDGET_STEPS_KRW (0–20tr: step 500k -> >55% track;
 *   20–40tr: step 1tr; 40–100tr: step 5tr).
 * - Giá trị lưu cuối cùng luôn là số nguyên KRW chính xác (không mất số khi nhập tay).
 * - Vùng chạm mỗi thumb >= 44px, xử lý được ngay cả khi 2 thumb nằm sát/trùng nhau.
 */
export default function BudgetRangeSlider({ minKrw, maxKrw, onChange }: Props) {
  const totalSteps = BUDGET_STEPS_KRW.length - 1
  const minStepIdx = findNearestBudgetStepIndex(minKrw)
  const maxStepIdx = Math.max(minStepIdx, findNearestBudgetStepIndex(maxKrw))

  const trackRef = useRef<HTMLDivElement>(null)
  const activeHandleRef = useRef<DragHandle | null>(null)
  const [draggingHandle, setDraggingHandle] = useState<DragHandle | null>(null)

  const [minText, setMinText] = useState(() => KRW_NUMBER_FORMATTER.format(minKrw))
  const [maxText, setMaxText] = useState(() => KRW_NUMBER_FORMATTER.format(maxKrw))
  const [minFocused, setMinFocused] = useState(false)
  const [maxFocused, setMaxFocused] = useState(false)
  const [inputWarning, setInputWarning] = useState<string | null>(null)

  useEffect(() => {
    if (!minFocused) setMinText(KRW_NUMBER_FORMATTER.format(minKrw))
  }, [minKrw, minFocused])

  useEffect(() => {
    if (!maxFocused) setMaxText(KRW_NUMBER_FORMATTER.format(maxKrw))
  }, [maxKrw, maxFocused])

  const leftPercent = budgetKrwToPercent(minKrw)
  const rightPercent = Math.max(leftPercent, budgetKrwToPercent(maxKrw))

  function clientXToStepIndex(clientX: number): number {
    const track = trackRef.current
    if (!track) return 0
    const rect = track.getBoundingClientRect()
    if (rect.width <= 0) return 0
    const ratio = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1)
    return findNearestBudgetStepIndex(percentToBudgetKrw(ratio * 100))
  }

  function applyStepHandle(handle: DragHandle, stepIdx: number) {
    const clampedIdx = Math.min(Math.max(stepIdx, 0), totalSteps)
    setInputWarning(null)
    if (handle === 'min') {
      const nextMinIdx = Math.min(clampedIdx, maxStepIdx)
      const nextMin = BUDGET_STEPS_KRW[nextMinIdx]
      const nextMax = Math.max(maxKrw, nextMin)
      onChange(nextMin, nextMax)
    } else {
      const nextMaxIdx = Math.max(clampedIdx, minStepIdx)
      const nextMax = BUDGET_STEPS_KRW[nextMaxIdx]
      const nextMin = Math.min(minKrw, nextMax)
      onChange(nextMin, nextMax)
    }
  }

  function handleThumbPointerDown(handle: DragHandle, e: React.PointerEvent<HTMLButtonElement>) {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    activeHandleRef.current = handle
    setDraggingHandle(handle)
  }

  function handleThumbPointerMove(e: React.PointerEvent<HTMLButtonElement>) {
    const handle = activeHandleRef.current
    if (!handle) return
    const nextIdx = clientXToStepIndex(e.clientX)

    // Khi 2 thumb đang trùng nhau mà người dùng đổi hướng kéo, chuyển sang thumb tương ứng
    if (minStepIdx === maxStepIdx) {
      if (handle === 'min' && nextIdx > maxStepIdx) {
        activeHandleRef.current = 'max'
        setDraggingHandle('max')
        applyStepHandle('max', nextIdx)
        return
      }
      if (handle === 'max' && nextIdx < minStepIdx) {
        activeHandleRef.current = 'min'
        setDraggingHandle('min')
        applyStepHandle('min', nextIdx)
        return
      }
    }

    applyStepHandle(handle, nextIdx)
  }

  function handleThumbPointerUp(e: React.PointerEvent<HTMLButtonElement>) {
    if (activeHandleRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId)
      } catch {
        // Ignore if capture already released
      }
    }
    activeHandleRef.current = null
    setDraggingHandle(null)
  }

  function handleTrackPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).dataset.sliderThumb) return
    const clickedIdx = clientXToStepIndex(e.clientX)
    const distMin = Math.abs(clickedIdx - minStepIdx)
    const distMax = Math.abs(clickedIdx - maxStepIdx)

    let target: DragHandle
    if (minStepIdx === maxStepIdx) {
      target = clickedIdx < minStepIdx ? 'min' : 'max'
    } else {
      target = distMin <= distMax ? 'min' : 'max'
    }
    applyStepHandle(target, clickedIdx)
  }

  function handleThumbKeyDown(handle: DragHandle, e: React.KeyboardEvent<HTMLButtonElement>) {
    const cur = handle === 'min' ? minStepIdx : maxStepIdx
    const bigStep = 4
    let next: number | null = null

    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = cur + 1
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = cur - 1
    else if (e.key === 'PageUp') next = cur + bigStep
    else if (e.key === 'PageDown') next = cur - bigStep
    else if (e.key === 'Home') next = handle === 'min' ? 0 : minStepIdx
    else if (e.key === 'End') next = handle === 'min' ? maxStepIdx : totalSteps

    if (next !== null) {
      e.preventDefault()
      applyStepHandle(handle, next)
    }
  }

  function handleManualInputChange(side: 'min' | 'max', rawValue: string) {
    const digitsOnly = rawValue.replace(/[^\d]/g, '')
    if (digitsOnly === '') {
      if (side === 'min') setMinText('')
      else setMaxText('')
      setInputWarning(null)
      return
    }

    const parsed = Number.parseInt(digitsOnly, 10)
    if (!Number.isFinite(parsed) || parsed < BUDGET_MIN_LIMIT_KRW) return

    const displayFormatted = KRW_NUMBER_FORMATTER.format(parsed)
    if (side === 'min') setMinText(displayFormatted)
    else setMaxText(displayFormatted)

    if (parsed > BUDGET_MAX_LIMIT_KRW) {
      setInputWarning('Ngân sách tối đa hỗ trợ đến 100.000.000 ₩.')
      return
    }

    if (side === 'min') {
      if (parsed > maxKrw) {
        setInputWarning('Mức tối thiểu không thể lớn hơn mức tối đa.')
        return
      }
      setInputWarning(null)
      onChange(parsed, maxKrw)
    } else {
      if (parsed < minKrw) {
        setInputWarning('Mức tối đa không thể nhỏ hơn mức tối thiểu.')
        return
      }
      setInputWarning(null)
      onChange(minKrw, parsed)
    }
  }

  function handleManualInputBlur(side: 'min' | 'max') {
    if (side === 'min') {
      setMinFocused(false)
      const parsed = Number.parseInt(minText.replace(/[^\d]/g, ''), 10)
      if (!Number.isFinite(parsed) || parsed < 0) {
        setMinText(KRW_NUMBER_FORMATTER.format(minKrw))
        setInputWarning(null)
        return
      }
      const bounded = Math.min(Math.max(parsed, BUDGET_MIN_LIMIT_KRW), maxKrw)
      if (parsed > maxKrw || parsed > BUDGET_MAX_LIMIT_KRW) {
        setInputWarning(null)
      }
      onChange(bounded, maxKrw)
      setMinText(KRW_NUMBER_FORMATTER.format(bounded))
    } else {
      setMaxFocused(false)
      const parsed = Number.parseInt(maxText.replace(/[^\d]/g, ''), 10)
      if (!Number.isFinite(parsed) || parsed < 0) {
        setMaxText(KRW_NUMBER_FORMATTER.format(maxKrw))
        setInputWarning(null)
        return
      }
      const bounded = Math.max(Math.min(parsed, BUDGET_MAX_LIMIT_KRW), minKrw)
      setInputWarning(null)
      onChange(minKrw, bounded)
      setMaxText(KRW_NUMBER_FORMATTER.format(bounded))
    }
  }

  return (
    <div className="space-y-4">
      {/* Giá trị hiển thị lớn 24–26px */}
      <div className="rounded-[14px] border border-[var(--public-border,#E2E8F0)] bg-white px-4 py-3 text-center">
        <div
          data-testid="budget-readout"
          className="text-[24px] font-bold tracking-tight text-[var(--public-primary,#0F2744)] sm:text-[26px]"
        >
          {formatBudgetRangeDisplay(minKrw, maxKrw)}
        </div>
        <div className="mt-0.5 text-[14px] text-slate-500">
          {KRW_NUMBER_FORMATTER.format(minKrw)} ₩ – {KRW_NUMBER_FORMATTER.format(maxKrw)} ₩
        </div>
      </div>

      {/* Thanh trượt 2 đầu kéo thực sự (touch-action: pan-y xung quanh track, thumb >= 44px) */}
      <div className="px-2 py-2" style={{ touchAction: 'pan-y' }}>
        <div
          ref={trackRef}
          data-testid="budget-slider-track"
          onPointerDown={handleTrackPointerDown}
          className="relative flex h-11 cursor-pointer items-center select-none"
          style={{ touchAction: 'pan-y' }}
        >
          {/* Nền track */}
          <div className="h-2 w-full rounded-full bg-slate-200" />
          {/* Đoạn được chọn */}
          <div
            className="absolute h-2 rounded-full bg-[var(--public-accent,#2684DF)]"
            style={{
              left: `${leftPercent}%`,
              width: `${Math.max(0, rightPercent - leftPercent)}%`,
            }}
          />

          {/* Mốc chia trực quan 2tr, 10tr & 20tr theo thang phi tuyến */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 h-3 w-0.5 -translate-y-1/2 bg-slate-300"
            style={{ left: `${budgetKrwToPercent(2_000_000)}%` }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 h-3 w-0.5 -translate-y-1/2 bg-slate-300"
            style={{ left: `${budgetKrwToPercent(10_000_000)}%` }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 h-3 w-0.5 -translate-y-1/2 bg-slate-300"
            style={{ left: `${budgetKrwToPercent(20_000_000)}%` }}
          />

          {/* Thumb Min (vùng chạm 44x44px) */}
          <button
            type="button"
            role="slider"
            data-slider-thumb="min"
            data-testid="budget-thumb-min"
            aria-label="Ngân sách tối thiểu"
            aria-valuemin={BUDGET_MIN_LIMIT_KRW}
            aria-valuemax={maxKrw}
            aria-valuenow={minKrw}
            aria-valuetext={`${KRW_NUMBER_FORMATTER.format(minKrw)} won`}
            onPointerDown={(e) => handleThumbPointerDown('min', e)}
            onPointerMove={handleThumbPointerMove}
            onPointerUp={handleThumbPointerUp}
            onPointerCancel={handleThumbPointerUp}
            onKeyDown={(e) => handleThumbKeyDown('min', e)}
            style={{
              left: `${leftPercent}%`,
              touchAction: 'none',
            }}
            className={`absolute top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-accent,#2684DF)] ${
              minStepIdx >= totalSteps - 2 ? 'z-30' : 'z-20'
            }`}
          >
            <span
              className={`h-6 w-6 rounded-full border-2 border-[var(--public-accent,#2684DF)] bg-white shadow-md transition-transform ${
                draggingHandle === 'min' ? 'scale-110 ring-4 ring-[var(--public-accent,#2684DF)]/20' : ''
              }`}
            />
          </button>

          {/* Thumb Max (vùng chạm 44x44px) */}
          <button
            type="button"
            role="slider"
            data-slider-thumb="max"
            data-testid="budget-thumb-max"
            aria-label="Ngân sách tối đa"
            aria-valuemin={minKrw}
            aria-valuemax={BUDGET_MAX_LIMIT_KRW}
            aria-valuenow={maxKrw}
            aria-valuetext={`${KRW_NUMBER_FORMATTER.format(maxKrw)} won`}
            onPointerDown={(e) => handleThumbPointerDown('max', e)}
            onPointerMove={handleThumbPointerMove}
            onPointerUp={handleThumbPointerUp}
            onPointerCancel={handleThumbPointerUp}
            onKeyDown={(e) => handleThumbKeyDown('max', e)}
            style={{
              left: `${rightPercent}%`,
              touchAction: 'none',
            }}
            className="absolute top-1/2 z-20 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-accent,#2684DF)]"
          >
            <span
              className={`h-6 w-6 rounded-full border-2 border-[var(--public-accent,#2684DF)] bg-white shadow-md transition-transform ${
                draggingHandle === 'max' ? 'scale-110 ring-4 ring-[var(--public-accent,#2684DF)]/20' : ''
              }`}
            />
          </button>
        </div>

        {/* Nhãn thang đo phi tuyến (căn vị trí chuẩn, không chồng chữ trên mobile) */}
        <div className="relative h-5 text-[12px] font-medium text-slate-500 sm:text-[13px]">
          <span className="absolute left-0 top-0">0</span>
          <span className="absolute top-0 -translate-x-1/2 whitespace-nowrap" style={{ left: '10%' }}>
            2tr
          </span>
          <span className="absolute top-0 -translate-x-1/2 whitespace-nowrap" style={{ left: '80%' }}>
            10tr
          </span>
          <span className="absolute right-0 top-0 whitespace-nowrap">100tr ₩</span>
        </div>
      </div>

      {/* Nhập tay min / max bằng bàn phím số (KRW nguyên bản, không bị slider làm tròn âm thầm) */}
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label htmlFor="budget-min-input" className="mb-1 block text-[14px] font-medium text-slate-600">
            Tối thiểu (₩)
          </label>
          <input
            id="budget-min-input"
            data-testid="budget-min-input"
            type="text"
            inputMode="numeric"
            value={minText}
            onFocus={() => setMinFocused(true)}
            onChange={(e) => handleManualInputChange('min', e.target.value)}
            onBlur={() => handleManualInputBlur('min')}
            className="min-h-[48px] w-full rounded-[12px] border border-slate-200 bg-white px-3 text-[16px] font-semibold text-slate-900 focus:border-[var(--public-accent,#2684DF)] focus:outline-none focus:ring-2 focus:ring-[var(--public-accent,#2684DF)]/20"
          />
        </div>
        <div>
          <label htmlFor="budget-max-input" className="mb-1 block text-[14px] font-medium text-slate-600">
            Tối đa (₩)
          </label>
          <input
            id="budget-max-input"
            data-testid="budget-max-input"
            type="text"
            inputMode="numeric"
            value={maxText}
            onFocus={() => setMaxFocused(true)}
            onChange={(e) => handleManualInputChange('max', e.target.value)}
            onBlur={() => handleManualInputBlur('max')}
            className="min-h-[48px] w-full rounded-[12px] border border-slate-200 bg-white px-3 text-[16px] font-semibold text-slate-900 focus:border-[var(--public-accent,#2684DF)] focus:outline-none focus:ring-2 focus:ring-[var(--public-accent,#2684DF)]/20"
          />
        </div>
      </div>

      {inputWarning && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[14px] font-medium text-amber-800">
          {inputWarning}
        </div>
      )}

      {/* Preset chọn nhanh hàng ngang (đồng bộ 2 chiều) */}
      <div>
        <div className="mb-2 text-[14px] font-medium text-slate-600">Chọn nhanh</div>
        <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3">
          {BUDGET_PRESETS.map((preset) => {
            const isSelected = minKrw === preset.minKrw && maxKrw === preset.maxKrw
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  setInputWarning(null)
                  onChange(preset.minKrw, preset.maxKrw)
                }}
                className={`min-h-[48px] rounded-[12px] border-2 px-1.5 py-2 text-center text-[14.5px] font-semibold leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-accent,#2684DF)] active:scale-[0.985] min-[390px]:text-[16px] ${
                  isSelected
                    ? 'border-[var(--public-accent,#2684DF)] bg-[var(--public-soft-surface,#E8F2FF)] text-[var(--public-primary,#1765BA)]'
                    : 'border-[var(--public-border,#E2E8F0)] bg-white text-[var(--public-primary,#0F2744)] active:bg-[var(--public-page-bg,#F5F9FF)]'
                }`}
              >
                {preset.label}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
