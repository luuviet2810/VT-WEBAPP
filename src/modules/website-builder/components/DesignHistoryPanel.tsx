import { Clock, History } from 'lucide-react'
import type { BuilderSnapshot } from '../stores/useBuilderStore'
import type { DesignActivityLogEntry } from '../services/builderApi'

interface DesignHistoryPanelProps {
  sessionHistory: BuilderSnapshot[]
  historyIndex: number
  savedLogs: DesignActivityLogEntry[]
}

export default function DesignHistoryPanel({
  sessionHistory,
  historyIndex,
  savedLogs,
}: DesignHistoryPanelProps) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
          <History size={14} className="text-blue-600" />
          <span>Thao tác trong phiên hiện tại</span>
        </div>
        <div className="mt-2.5 max-h-60 space-y-1.5 overflow-y-auto">
          {sessionHistory.map((snap, i) => (
            <div
              key={`${snap.label}-${i}`}
              className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                i === historyIndex
                  ? 'bg-blue-50 font-semibold text-blue-700 ring-1 ring-blue-200'
                  : i < historyIndex
                    ? 'bg-slate-50 text-slate-700'
                    : 'text-slate-400'
              }`}
            >
              <span className="truncate">{snap.label}</span>
              <span className="text-[10px]">#{i + 1}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
          <Clock size={14} className="text-slate-600" />
          <span>Nhật ký lưu giao diện</span>
        </div>
        {savedLogs.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">Chưa có lịch sử lưu nào được ghi nhận trên thiết bị này.</p>
        ) : (
          <div className="mt-2.5 max-h-72 space-y-2 overflow-y-auto">
            {savedLogs.map((log) => (
              <div key={log.id} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">{log.siteName}</span>
                  <span className="text-[10px] text-slate-400">
                    {new Date(log.timestamp).toLocaleString('vi-VN')}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600">{log.summary}</div>
                <div className="mt-0.5 text-[10px] text-slate-400">Bởi: {log.actor}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
