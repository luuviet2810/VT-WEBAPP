import { VTLogo } from '../../components/VTLogo'
import { Phone } from 'lucide-react'
import { SITE_CONFIG } from '../contactConfig'
import { useSiteSettings } from '../SiteSettingsContext'

export default function PublicHeader() {
  const s = useSiteSettings()
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 text-[#14243e] backdrop-blur">
      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 px-3 pt-2 md:flex md:justify-between md:gap-x-4 md:px-6 md:py-3">
        <a href="#top" aria-label="VT AUTO — Trang chủ" className="min-w-0 justify-self-start md:shrink-0">
          <VTLogo size="custom" align="left" className="h-9 w-auto md:h-14" priority alt={`${SITE_CONFIG.name} — ${SITE_CONFIG.tagline}`} />
        </a>
        {s.phoneRaw && s.phoneDisplay && (
          <a href={`tel:${s.phoneRaw}`} className="inline-flex min-h-11 max-w-[48vw] items-center gap-1.5 rounded-lg bg-[#14243e] px-2.5 py-2 text-[11px] font-semibold text-white md:order-last md:max-w-none md:px-4 md:text-sm">
            <Phone size={15} className="shrink-0" /> <span className="truncate">{s.phoneDisplay}</span>
          </a>
        )}
        <nav aria-label="Điều hướng chính" className="col-span-2 flex min-w-0 items-center justify-center gap-4 text-xs font-semibold md:order-none md:w-auto md:gap-8 md:text-sm">
          <a href="#available-vehicles" className="flex min-h-11 items-center whitespace-nowrap border-b-2 border-[#14243e] py-2">Danh sách xe</a>
          <span aria-disabled="true" className="flex min-h-11 items-center gap-1.5 whitespace-nowrap py-2 text-slate-500">Kiểm tra trả góp <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium">Sắp ra mắt</span></span>
        </nav>
      </div>
    </header>
  )
}
