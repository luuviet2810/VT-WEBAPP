import { Camera, ClipboardCheck, Droplets, FileText, Sparkles, Check, Loader2, Square, FileCheck2 } from 'lucide-react'
import { PREPARATION_COUNT } from '../utils/vehiclePreparation'
import type { PreparationKey, VehiclePreparation } from '../utils/vehiclePreparation'

export const PREPARATION_STYLE = {
  documents: { label: 'Giấy tờ', Icon: FileText, tone: 'bg-sky-100 text-sky-700' },
  input: { label: 'Đầu vào', Icon: ClipboardCheck, tone: 'bg-emerald-100 text-emerald-700' },
  engineWash: { label: 'Rửa máy', Icon: Droplets, tone: 'bg-teal-100 text-teal-700' },
  polish: { label: 'Đánh bóng', Icon: Sparkles, tone: 'bg-amber-100 text-amber-700' },
  songNung: { label: 'Song Nưng', Icon: FileCheck2, tone: 'bg-rose-100 text-rose-700' },
  photos: { label: 'Chụp ảnh', Icon: Camera, tone: 'bg-violet-100 text-violet-700' },
} satisfies Record<PreparationKey, { label: string; Icon: typeof Camera; tone: string }>

export function PreparationSteps({ preparation, compact = false, onComplete, busyKey, canComplete }: {
  preparation: VehiclePreparation
  compact?: boolean
  onComplete?: (key: PreparationKey) => void
  busyKey?: PreparationKey | null
  canComplete?: (key: PreparationKey) => boolean
}) {
  return (
    <div className={compact ? 'flex flex-wrap items-center justify-between gap-1' : 'w-full'}>
      <div className={compact ? 'flex min-w-0 flex-wrap items-center gap-1' : 'grid grid-cols-3 sm:grid-cols-6 gap-1.5'}>
        {preparation.steps.map(step => {
          const { label, Icon, tone } = PREPARATION_STYLE[step.key]
          const done = step.status !== 'pending'
          const title = label + ': ' + step.detail
          const interactive = !!onComplete && !done && (canComplete?.(step.key) ?? true)
          const busy = busyKey === step.key
          const className = `relative flex min-w-0 items-center justify-center rounded-lg ${done ? tone : 'bg-slate-100 text-slate-400'} ${compact ? 'h-6 w-6 shrink-0' : 'flex-col gap-1 px-1 py-2 text-center'}`
          const contents = <>
            {busy ? <Loader2 size={compact ? 14 : 18} className="animate-spin" aria-hidden="true" /> : <Icon size={compact ? 14 : 18} strokeWidth={1.8} aria-hidden="true" />}
            {!compact && <span className="text-[10px] leading-tight font-medium sm:text-xs">{label}</span>}
            {done ? <Check aria-hidden="true" size={compact ? 8 : 11} strokeWidth={2.5} className="absolute right-0.5 top-0.5" /> : interactive && !busy ? <Square aria-hidden="true" size={12} className="absolute right-1 top-1" /> : null}
          </>
          return interactive ? (
            <button key={step.key} type="button" disabled={!!busyKey} title={title + (step.key === 'input' ? ' — Mở phiếu kiểm tra' : ' — Bấm để hoàn thành')} aria-label={label + (step.key === 'input' ? ': Mở phiếu kiểm tra' : ': Đánh dấu hoàn thành')}
              className={className + ' cursor-pointer border border-transparent hover:border-slate-300 hover:bg-slate-200 hover:text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-wait'} onClick={() => onComplete?.(step.key)}>
              {contents}
            </button>
          ) : (
            <div key={step.key} title={title} aria-label={title} role="img" className={className}>{contents}</div>
          )
        })}
      </div>
      {compact && <span className="shrink-0 text-[10px] font-medium text-slate-500" title="Số công đoạn đã hoàn thành">{preparation.completed}/{PREPARATION_COUNT}</span>}
    </div>
  )
}
