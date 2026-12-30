import { Link } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import type { VehiclePreparation } from '../utils/vehiclePreparation'
import { PreparationSteps } from './PreparationSteps'

export function PreparationVehicleCard({ preparation, positionName }: { preparation: VehiclePreparation; positionName?: string }) {
  const { vehicle, missing, pendingTasks } = preparation
  return (
    <Link to={`/xe/${vehicle.id}`} className="block min-w-0 rounded-xl border border-slate-100 bg-white p-3 transition-colors hover:border-slate-300">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-slate-700">{vehicle.model} — {vehicle.plate}</div>
          <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
            <MapPin size={12} className="shrink-0" /> <span className="truncate">{positionName || 'Chưa có vị trí'}</span>
          </div>
        </div>
        <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-medium ${missing ? 'bg-slate-100 text-slate-600' : 'bg-emerald-100 text-emerald-700'}`}>
          {missing ? `Thiếu ${missing}/5` : '5/5 hoàn thành'}
        </span>
      </div>
      <PreparationSteps preparation={preparation} />
      {pendingTasks.length > 0 && <div className="mt-2 truncate text-xs text-slate-500" title={pendingTasks.map(t => t.title).join(', ')}>{pendingTasks.length} nhiệm vụ: {pendingTasks[0].title}</div>}
    </Link>
  )
}
