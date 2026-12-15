import { VTLogo } from '../../components/VTLogo'
import { Phone } from 'lucide-react'
import { SITE_CONFIG } from '../contactConfig'
import { useSiteSettings } from '../SiteSettingsContext'

export default function PublicHeader() {
  const s = useSiteSettings()
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 text-[#14243e] backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 px-4 pt-2 sm:flex-nowrap sm:px-6 sm:py-3">
        <a href="#top" aria-label="VT AUTO — Trang chủ" className="shrink-0">
          <VTLogo size="lg" priority alt={`${SITE_CONFIG.name} — ${SITE_CONFIG.tagline}`} />
        </a>
        {s.phoneRaw && s.phoneDisplay && (
          <a href={`tel:${s.phoneRaw}`} className="inline-flex items-center gap-1.5 rounded-lg bg-[#14243e] px-2.5 py-2 text-xs font-semibold text-white sm:order-last sm:px-4 sm:text-sm">
            <Phone size={15} /> {s.phoneDisplay}
          </a>
        )}
        <nav aria-label="Điều hướng chính" className="order-last flex w-full items-center justify-center gap-5 text-xs font-semibold sm:order-none sm:w-auto sm:gap-8 sm:text-sm">
          <a href="#available-vehicles" className="border-b-2 border-[#14243e] py-3">Danh sách xe</a>
          <span aria-disabled="true" className="flex items-center gap-1.5 py-3 text-slate-500">Kiểm tra trả góp <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium">Sắp ra mắt</span></span>
        </nav>
      </div>
    </header>
  )
}
