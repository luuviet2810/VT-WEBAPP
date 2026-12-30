import { useState, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore'
import { useTaskPermissions, useChecksheetPermissions } from '../rbac/usePermissions'
import { MapPin } from 'lucide-react'
import type { VehiclePreparation, PreparationKey } from '../utils/vehiclePreparation'
import { PREPARATION_COUNT } from '../utils/vehiclePreparation'
import { PreparationSteps } from './PreparationSteps'

export function PreparationVehicleCard({ preparation, positionName }: { preparation: VehiclePreparation; positionName?: string }) {
  const { vehicle, missing, pendingTasks } = preparation
  const navigate = useNavigate()
  const completeStep = useStore(s => s.completePreparationStep)
  const taskPerms = useTaskPermissions()
  const sheetPerms = useChecksheetPermissions()
  const [busyKey, setBusyKey] = useState<PreparationKey | null>(null)
  const locked = useRef(false)
  const [error, setError] = useState('')
  const canComplete = (key: PreparationKey) => key === 'input' ? sheetPerms.canRead : taskPerms.canUpdate && taskPerms.canCreate && ((key !== 'engineWash' && key !== 'songNung') || (sheetPerms.canUpdate && sheetPerms.canCreate))
  async function handleComplete(key: PreparationKey) {
    if (locked.current || !canComplete(key)) return
    if (key === 'input') {
      navigate(`/xe/${vehicle.id}?tab=checksheet`)
      return
    }
    locked.current = true
    setBusyKey(key)
    setError('')
    try {
      await completeStep(vehicle.id, key)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể hoàn thành công đoạn. Vui lòng thử lại.')
    } finally {
      locked.current = false
      setBusyKey(null)
    }
  }
  return (
    <div className="block min-w-0 rounded-xl border border-slate-100 bg-white p-3">
      <Link to={`/xe/${vehicle.id}`} className="block hover:opacity-80">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-slate-700">{vehicle.model} — {vehicle.plate}</div>
          <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
            <MapPin size={12} className="shrink-0" /> <span className="truncate">{positionName || 'Chưa có vị trí'}</span>
          </div>
        </div>
        <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-medium ${missing ? 'bg-slate-100 text-slate-600' : 'bg-emerald-100 text-emerald-700'}`}>
          {missing ? `Thiếu ${missing}/${PREPARATION_COUNT}` : `${PREPARATION_COUNT}/${PREPARATION_COUNT} hoàn thành`}
        </span>
      </div>
      </Link>
      <PreparationSteps preparation={preparation} onComplete={handleComplete} busyKey={busyKey} canComplete={canComplete} />
      {error && <p role="alert" className="mt-2 text-xs text-amber-700">{error}</p>}
      {pendingTasks.length > 0 && <div className="mt-2 truncate text-xs text-slate-500" title={pendingTasks.map(t => t.title).join(', ')}>{pendingTasks.length} nhiệm vụ: {pendingTasks[0].title}</div>}
    </div>
  )
}
