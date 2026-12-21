import { useEffect, useState, type CSSProperties } from 'react'
import { Menu, Phone, X } from 'lucide-react'
import { PUBLIC_FINANCING_ENABLED } from '../contactConfig'
import { useBranding, useSiteSettings } from '../SiteSettingsContext'
import { useBuilderElementStyle } from '../BuilderBridge'
import { trackPublicEvent } from '../analytics'

export function PublicLogo({ className = 'h-10 w-auto', style }: { className?: string; style?: CSSProperties }) {
  const { name, tagline, slogan, logoUrl, logoHeight } = useBranding()
  const subtitle = tagline || slogan
  if (logoUrl) {
    const resolvedHeight = style?.height || (logoHeight ? `${logoHeight}px` : undefined)
    return (
      <img
        src={logoUrl}
        alt={subtitle ? `${name} — ${subtitle}` : name}
        style={{
          height: resolvedHeight,
          maxHeight: style?.maxHeight,
          width: style?.width,
          objectFit: style?.objectFit,
          objectPosition: style?.objectPosition,
        }}
        className={`${className} max-w-full object-contain`}
      />
    )
  }
  return (
    <div className="min-w-0 text-center">
      <div
        style={{
          color: style?.color,
          fontSize: style?.fontSize,
          fontWeight: style?.fontWeight,
          fontFamily: style?.fontFamily,
        }}
        className={`truncate ${style?.maxHeight ? 'text-base sm:text-xl' : 'text-xl'} font-bold leading-tight ${style?.color ? '' : 'text-[var(--public-secondary,#14243e)]'}`}
      >
        {name}
      </div>
      {subtitle && <div className="truncate text-[10px] text-slate-500 sm:text-xs">{subtitle}</div>}
    </div>
  )
}

interface Props {
  onOpenCarRequest?: () => void
}

export default function PublicHeader({ onOpenCarRequest }: Props) {
  const s = useSiteSettings()
  const { name, theme, isPreview, siteAttributionToken } = useBranding()
  const [menuOpen, setMenuOpen] = useState(false)
  const headerStyle = useBuilderElementStyle('header')
  const logoStyle = useBuilderElementStyle('logo')
  const navStyle = useBuilderElementStyle('navigation')
  const headerAlign = theme.designConfig.layout.headerAlignment
  const desktopJustify =
    headerAlign === 'center'
      ? 'justify-center gap-10'
      : headerAlign === 'left'
        ? 'justify-start gap-8'
        : 'justify-between gap-4'

  useEffect(() => {
    if (!menuOpen) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  return (
    <header
      data-wb-id="header"
      style={headerStyle}
      className="public-theme-header relative sticky top-0 z-40 border-b border-slate-200 bg-white text-[var(--public-secondary,#14243e)]"
    >
      {theme.bgHeaderUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
          style={{
            backgroundImage: `url("${theme.bgHeaderUrl}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            opacity: theme.bgHeaderOpacity / 100,
          }}
        />
      )}
      {/* Mobile: header trắng gọn — menu trái, logo giữa, icon gọi phải */}
      <div className="relative z-10 flex min-h-[52px] items-center justify-between gap-2 px-2.5 py-1.5 md:hidden">
        <button
          type="button"
          aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
          aria-expanded={menuOpen}
          aria-controls="vt-mobile-menu"
          onClick={() => setMenuOpen((v) => !v)}
          className="flex h-10 w-10 shrink-0 touch-manipulation items-center justify-center rounded-lg text-[var(--public-secondary,#14243e)] transition-colors hover:bg-slate-100 active:bg-slate-100"
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>

        <a
          data-wb-id="logo"
          style={logoStyle}
          href="#top"
          aria-label={`${name} — Trang chủ`}
          onClick={() => setMenuOpen(false)}
          className="flex min-w-0 flex-1 items-center justify-center px-1"
        >
          <PublicLogo className="h-9 max-h-9 w-auto max-w-[180px]" style={{ ...logoStyle, maxHeight: '36px' }} />
        </a>

        {s.phoneRaw ? (
          <a
            href={`tel:${s.phoneRaw}`}
            aria-label={s.phoneDisplay ? `Gọi ${s.phoneDisplay}` : 'Gọi điện thoại'}
            onClick={() => trackPublicEvent('contact_hotline', { isPreview, siteAttributionToken })}
            className="public-theme-header-phone flex h-10 w-10 shrink-0 touch-manipulation items-center justify-center rounded-lg text-[var(--public-secondary,#14243e)] transition-colors hover:bg-slate-100 active:bg-slate-100"
          >
            <Phone size={20} />
          </a>
        ) : (
          <span className="h-10 w-10 shrink-0" aria-hidden="true" />
        )}

        {menuOpen && (
          <nav
            id="vt-mobile-menu"
            aria-label="Menu mobile"
            className="absolute inset-x-0 top-full z-50 divide-y divide-slate-100 border-b border-slate-200 bg-white px-4 text-sm font-semibold shadow-lg"
          >
            <a href="#available-vehicles" onClick={() => setMenuOpen(false)} className="flex min-h-12 items-center">
              Danh sách xe
            </a>
            {onOpenCarRequest && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onOpenCarRequest()
                }}
                className="flex min-h-12 w-full items-center text-left"
              >
                Tìm xe
              </button>
            )}
            {PUBLIC_FINANCING_ENABLED && (
              <span aria-disabled="true" className="flex min-h-12 items-center justify-between gap-2 text-slate-500">
                Kiểm tra trả góp <span className="text-xs font-normal">Sắp ra mắt</span>
              </span>
            )}
            <a href="#vt-footer" onClick={() => setMenuOpen(false)} className="flex min-h-12 items-center">
              Thông tin liên hệ
            </a>
            {s.phoneRaw && s.phoneDisplay && (
              <a
                href={`tel:${s.phoneRaw}`}
                onClick={() => trackPublicEvent('contact_hotline', { isPreview, siteAttributionToken })}
                className="flex min-h-12 items-center gap-2"
              >
                <Phone size={17} /> {s.phoneDisplay}
              </a>
            )}
          </nav>
        )}
      </div>
      {/* Desktop giữ điều hướng gọn trên nền trắng đồng nhất */}
      <div className={`relative z-10 mx-auto hidden max-w-7xl items-center ${desktopJustify} px-6 py-2.5 md:flex`}>
        <a data-wb-id="logo" style={logoStyle} href="#top" aria-label={`${name} — Trang chủ`} className="shrink-0">
          <PublicLogo className="h-12 w-auto" style={logoStyle} />
        </a>
        <nav data-wb-id="navigation" style={navStyle} aria-label="Điều hướng chính" className="flex min-w-0 items-center justify-center gap-8 text-sm font-semibold">
          <a
            href="#available-vehicles"
            style={{ color: navStyle.color || undefined }}
            className={`public-theme-nav-active flex min-h-11 items-center whitespace-nowrap border-b-2 py-2 ${
              navStyle.color ? 'border-current' : 'border-[var(--public-secondary,#14243e)]'
            }`}
          >
            Danh sách xe
          </a>
          {onOpenCarRequest && (
            <button
              type="button"
              onClick={onOpenCarRequest}
              style={{ color: navStyle.color || undefined }}
              className={`flex min-h-11 items-center whitespace-nowrap py-2 transition-colors ${
                navStyle.color ? 'hover:opacity-80' : 'text-slate-600 hover:text-[var(--public-secondary,#14243e)]'
              }`}
            >
              Tìm xe
            </button>
          )}
          {PUBLIC_FINANCING_ENABLED && (
            <span aria-disabled="true" className="flex min-h-11 items-center gap-1.5 whitespace-nowrap py-2 text-slate-500">
              Kiểm tra trả góp <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium">Sắp ra mắt</span>
            </span>
          )}
        </nav>
        {s.phoneRaw && s.phoneDisplay && (
          <a
            href={`tel:${s.phoneRaw}`}
            onClick={() => trackPublicEvent('contact_hotline', { isPreview, siteAttributionToken })}
            className={`public-theme-hotline inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--public-secondary,#14243e)] px-4 py-2 text-sm font-semibold text-white ${headerAlign === 'left' ? 'ml-auto' : ''}`}
          >
            <Phone size={15} className="shrink-0" /> {s.phoneDisplay}
          </a>
        )}
      </div>
    </header>
  )
}
