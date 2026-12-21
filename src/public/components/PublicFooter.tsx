import { useState } from 'react'
import { PublicLogo } from './PublicHeader'
import { MapPin } from 'lucide-react'
import { PUBLIC_FINANCING_ENABLED } from '../contactConfig'
import { useBranding, useSiteSettings } from '../SiteSettingsContext'
import { useBuilderElementStyle, useDesignCustomText } from '../BuilderBridge'
import { ContactPlatformIcon, type ContactPlatform } from './ContactIcons'
import { contactEventForPlatform, trackPublicEvent } from '../analytics'

const FOOTER_EXTRA_TABS_ENABLED = false
const tabs = ['Thông tin liên hệ', 'Câu hỏi thường gặp', 'Quy định chung']

export function extractContactIdentifier(
  platform: ContactPlatform,
  rawHref: string,
  phoneDisplay = '',
  tiktokDisplay = '',
): string {
  if (platform === 'phone') {
    return phoneDisplay.trim() || rawHref.replace(/^tel:/i, '').trim() || 'Điện thoại'
  }
  if (platform === 'tiktok' && tiktokDisplay.trim()) {
    const clean = tiktokDisplay.trim()
    return clean.startsWith('@') ? clean : `@${clean}`
  }

  let url: URL
  try {
    url = new URL(rawHref.trim())
  } catch {
    return (
      {
        phone: 'Điện thoại',
        facebook: 'Facebook',
        messenger: 'Messenger',
        tiktok: 'TikTok',
        zalo: 'Zalo',
        kakao: 'KakaoTalk',
      }[platform]
    )
  }

  const segments = url.pathname
    .split('/')
    .map((s) => {
      try {
        return decodeURIComponent(s).trim()
      } catch {
        return s.trim()
      }
    })
    .filter(Boolean)

  if (platform === 'tiktok') {
    const handle = segments.find((s) => s.startsWith('@')) || segments[0]
    if (!handle) return 'TikTok'
    return handle.startsWith('@') ? handle : `@${handle}`
  }

  if (platform === 'facebook') {
    if (segments[0] === 'profile.php') {
      const id = url.searchParams.get('id')?.trim()
      return id ? `ID ${id}` : 'Facebook'
    }
    if ((segments[0] === 'pages' || segments[0] === 'people') && segments[1]) {
      return `/${segments[1]}`
    }
    if (segments[0] === 'groups' && segments[1]) {
      return `/${segments[1]}`
    }
    const seg = segments[0]
    if (!seg || ['share', 'sharer.php', 'watch', 'reel'].includes(seg.toLowerCase())) {
      return 'Facebook'
    }
    return /^\d{8,}$/.test(seg) ? `ID ${seg}` : `/${seg}`
  }

  if (platform === 'messenger') {
    if (segments[0] === 'messages' && segments[1] === 't' && segments[2]) {
      return /^\d{8,}$/.test(segments[2]) ? `ID ${segments[2]}` : `/${segments[2]}`
    }
    const seg = segments[0]
    if (!seg) return 'Messenger'
    return /^\d{8,}$/.test(seg) ? `ID ${seg}` : `/${seg}`
  }

  if (platform === 'zalo') {
    const seg = segments[0]
    return seg || 'Zalo'
  }

  if (platform === 'kakao') {
    if ((segments[0] === 'o' || segments[0] === 'me') && segments[1]) {
      return `/${segments[1]}`
    }
    return segments[0] ? `/${segments[0]}` : 'KakaoTalk'
  }

  return rawHref
}

export default function PublicFooter() {
  const s = useSiteSettings()
  const { name, tagline, slogan, theme, siteCode, uiVersion, isPreview, siteAttributionToken } = useBranding()
  const isV1 = uiVersion.family === 'v1'
  const isVtAutoV2 = siteCode === 'vtauto' && uiVersion.id === 'vtauto-v2'
  const subtitle = tagline || slogan
  const [active, setActive] = useState(0)
  const footerStyle = useBuilderElementStyle('footer')
  const contactStyle = useBuilderElementStyle('footer-contact')
  const addressStyle = useBuilderElementStyle('footer-addresses')
  const socialStyle = useBuilderElementStyle('footer-social')
  const copyrightStyle = useBuilderElementStyle('footer-copyright')
  const customText = useDesignCustomText()
  const colOrder = theme.designConfig.layout.footerColumnOrder
  const colOrderIndex = (key: 'brand-contact' | 'addresses' | 'social') => {
    const idx = colOrder.indexOf(key)
    return idx === -1 ? 0 : idx + 1
  }
  const addresses = [s.address1, s.address2].filter(Boolean)
  const links = (
    [
      { key: 'phone', label: 'Điện thoại', ariaLabel: s.phoneDisplay || 'Điện thoại', href: s.phoneRaw ? `tel:${s.phoneRaw}` : '' },
      { key: 'kakao', label: 'KakaoTalk', ariaLabel: 'KakaoTalk', href: s.kakaoUrl },
      { key: 'tiktok', label: 'TikTok', ariaLabel: s.tiktokDisplay ? `TikTok ${s.tiktokDisplay}` : 'TikTok', href: s.tiktokUrl },
      { key: 'facebook', label: 'Facebook', ariaLabel: 'Facebook', href: s.facebookUrl },
      { key: 'messenger', label: 'Messenger', ariaLabel: 'Messenger', href: s.messengerUrl },
      { key: 'zalo', label: 'Zalo', ariaLabel: 'Zalo', href: s.zaloUrl || '' },
    ] satisfies Array<{ key: ContactPlatform; label: string; ariaLabel: string; href: string }>
  )
    .filter((l) => !!l.href && (l.key !== 'phone' || !!s.phoneDisplay))
    .map((l) => ({
      ...l,
      shortText: extractContactIdentifier(l.key, l.href, s.phoneDisplay, s.tiktokDisplay),
    }))

  return (
    <footer
      id="vt-footer"
      data-wb-id="footer"
      style={footerStyle}
      className={`public-theme-footer relative mt-auto overflow-hidden border-t border-slate-200 bg-white md:scroll-mt-24 md:border-t-0 md:bg-[var(--public-footer-bg,#14243e)] ${
        isV1
          ? 'scroll-mt-36 pb-[calc(5rem+env(safe-area-inset-bottom))] md:px-6 md:py-5'
          : isVtAutoV2
            ? 'scroll-mt-24 pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] md:px-6 md:pt-4 md:pb-14'
            : 'scroll-mt-24 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:px-6 md:pt-5 md:pb-16'
      }`}
    >
      {theme.bgFooterUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
          style={{
            backgroundImage: `url("${theme.bgFooterUrl}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            opacity: theme.bgFooterOpacity / 100,
          }}
        />
      )}
      <div className="relative z-10 mx-auto max-w-7xl">
        {FOOTER_EXTRA_TABS_ENABLED && (
          <div className="mx-auto grid max-w-4xl grid-cols-3 bg-[var(--public-secondary,#14243e)]" aria-label="Thông tin hỗ trợ">
            {tabs.map((tab, i) => (
              <button
                key={tab}
                type="button"
                aria-pressed={active === i}
                aria-controls="vt-footer-panel"
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onClick={() => setActive(i)}
                className={`min-h-14 min-w-0 touch-manipulation border-b-2 border-transparent px-1 py-3 text-center text-[11px] font-bold uppercase leading-snug transition-colors sm:px-5 sm:py-5 sm:text-sm md:rounded-t-lg ${
                  active === i ? 'border-white bg-white text-[var(--public-secondary,#14243e)]' : 'text-white hover:bg-white/10'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        )}
        <div
          id="vt-footer-panel"
          style={{
            backgroundColor: footerStyle.backgroundColor,
            color: footerStyle.color,
            textAlign: footerStyle.textAlign,
            fontFamily: footerStyle.fontFamily,
          }}
          className={`public-theme-footer-panel ${
            isVtAutoV2
              ? 'px-4 pt-3.5 md:rounded-xl md:px-8 md:pt-5'
              : 'px-5 pt-5 md:rounded-xl md:px-10 md:pt-7'
          } ${
            footerStyle.backgroundColor ? '' : 'bg-white'
          } ${footerStyle.color ? '' : 'text-[var(--public-secondary,#14243e)]'}`}
        >
          <div className={FOOTER_EXTRA_TABS_ENABLED ? 'min-h-[160px]' : ''}>
            {(!FOOTER_EXTRA_TABS_ENABLED || active === 0) && (
              <div className={`grid text-center md:grid-cols-3 md:text-left ${isVtAutoV2 ? 'gap-3.5 md:gap-6' : 'gap-5 md:gap-8'}`}>
                <div
                  data-wb-id="footer-contact"
                  style={{ ...contactStyle, order: colOrderIndex('brand-contact') }}
                  className={
                    isVtAutoV2
                      ? 'flex flex-col items-center gap-2.5 md:items-start md:gap-3'
                      : 'flex flex-col items-center gap-4 md:flex-row md:items-start md:justify-between md:gap-5'
                  }
                >
                  {isVtAutoV2 ? (
                    <div
                      data-testid="vtauto-v2-footer-brand"
                      className="flex min-w-0 max-w-full items-center justify-center gap-3 self-center"
                    >
                      <div className="public-theme-footer-logo vtauto-v2-footer-logo shrink-0">
                        <PublicLogo className="h-[30px] w-auto md:h-9" />
                      </div>
                      {subtitle && (
                        <p
                          data-testid="vtauto-v2-footer-slogan"
                          className={`min-w-0 text-[12.5px] font-semibold leading-tight tracking-wide ${
                            contactStyle.color || footerStyle.color ? '' : 'text-slate-700'
                          }`}
                        >
                          {subtitle}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="flex shrink-0 flex-col items-center md:items-start">
                      <div className="public-theme-footer-logo">
                        <PublicLogo className="h-14 w-auto md:mx-0 md:h-16" />
                      </div>
                      {subtitle && (
                        <p className={`mt-2 text-center text-xs font-semibold tracking-wide md:text-left ${contactStyle.color || footerStyle.color ? '' : 'text-slate-600'}`}>
                          {subtitle}
                        </p>
                      )}
                    </div>
                  )}
                  {links.length > 0 && (
                    <ul
                      className={`grid w-full max-w-xs min-w-0 text-left md:w-auto md:max-w-none ${
                        isVtAutoV2
                          ? 'gap-x-4 gap-y-1.5 md:grid-cols-2 md:gap-x-5 md:gap-y-1.5'
                          : 'gap-x-4 gap-y-2 md:block md:space-y-1.5'
                      } ${
                        links.length === 1 ? 'grid-cols-1 justify-items-center' : 'grid-cols-2'
                      }`}
                      aria-label="Thông tin liên hệ nhanh"
                    >
                      {links.map((l, idx) => {
                        const isOddLast = links.length > 1 && links.length % 2 === 1 && idx === links.length - 1
                        return (
                          <li
                            key={l.key}
                            className={`min-w-0 ${
                              isOddLast ? 'col-span-2 justify-self-center md:col-span-1 md:justify-self-auto' : ''
                            }`}
                          >
                            <a
                              href={l.href}
                              target={l.href.startsWith('tel:') ? undefined : '_blank'}
                              rel="noreferrer"
                              onClick={() => {
                                const ev = contactEventForPlatform(l.key)
                                if (ev) trackPublicEvent(ev, { isPreview, siteAttributionToken })
                              }}
                              aria-label={`${l.label}: ${l.shortText}`}
                              title={l.href}
                              className={`group inline-flex max-w-full items-center gap-2 text-[12.5px] leading-tight transition-colors ${contactStyle.color || footerStyle.color ? 'hover:opacity-80' : 'text-slate-600 hover:text-[var(--public-secondary,#14243e)]'}`}
                            >
                              <ContactPlatformIcon
                                platform={l.key}
                                size={15}
                                className={contactStyle.color || footerStyle.color ? 'shrink-0' : 'shrink-0 text-[var(--public-secondary,#14243e)]'}
                              />
                              <span className="truncate font-medium">{l.shortText}</span>
                            </a>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
                {addresses.length > 0 && (
                  <div
                    data-wb-id="footer-addresses"
                    style={{ ...addressStyle, order: colOrderIndex('addresses') }}
                    className={
                      isVtAutoV2
                        ? 'space-y-1.5 border-t border-slate-200 pt-3 md:border-l md:border-t-0 md:pl-6 md:pt-0'
                        : 'space-y-3 border-t border-slate-200 pt-4 md:border-l md:border-t-0 md:pl-8 md:pt-0'
                    }
                  >
                    <h3 className={`flex items-center justify-center gap-2 text-sm font-bold ${
                      addressStyle.textAlign === 'center' ? 'md:justify-center' : addressStyle.textAlign === 'right' ? 'md:justify-end' : 'md:justify-start'
                    }`}>
                      <MapPin size={18} /> {customText.footerAddressHeading?.trim() || 'Địa chỉ văn phòng'}
                    </h3>
                    {addresses.map((a) => (
                      <p key={a} className={`break-words text-sm leading-relaxed ${addressStyle.color || footerStyle.color ? '' : 'text-slate-600'}`}>
                        {a}
                      </p>
                    ))}
                  </div>
                )}
                {links.length > 0 && (
                  <div
                    data-wb-id="footer-social"
                    style={{ ...socialStyle, order: colOrderIndex('social') }}
                    className={
                      isVtAutoV2
                        ? 'space-y-2 border-t border-slate-200 pt-3 md:border-l md:border-t-0 md:pl-6 md:pt-0'
                        : 'space-y-3 border-t border-slate-200 pt-4 md:border-l md:border-t-0 md:pl-8 md:pt-0'
                    }
                  >
                    <h3 className="text-sm font-bold">{customText.footerSocialHeading?.trim() || `Kết nối với ${name}`}</h3>
                    <div className={`flex flex-wrap justify-center md:justify-start ${isVtAutoV2 ? 'gap-3' : 'gap-4'}`}>
                      {links.map((l) => (
                        <a
                          key={l.key}
                          href={l.href}
                          target={l.href.startsWith('tel:') ? undefined : '_blank'}
                          rel="noreferrer"
                          onClick={() => {
                            const ev = contactEventForPlatform(l.key)
                            if (ev) trackPublicEvent(ev, { isPreview, siteAttributionToken })
                          }}
                          aria-label={l.ariaLabel}
                          title={l.ariaLabel}
                          className={`group flex flex-col items-center gap-1 text-center transition-opacity hover:opacity-80 ${
                            isVtAutoV2 ? 'min-w-[48px]' : 'min-w-[54px] gap-1.5'
                          }`}
                        >
                          <span
                            className={`public-theme-social-icon flex items-center justify-center rounded-full bg-[var(--public-secondary,#14243e)] text-white shadow-sm ${
                              isVtAutoV2 ? 'h-10 w-10' : 'h-11 w-11'
                            }`}
                          >
                            <ContactPlatformIcon platform={l.key} size={isVtAutoV2 ? 18 : 20} />
                          </span>
                          <span className={`text-[11px] font-medium leading-tight ${socialStyle.color || footerStyle.color ? '' : 'text-slate-700'}`}>
                            {l.label}
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {FOOTER_EXTRA_TABS_ENABLED && active === 1 && (
              <div className={`grid gap-6 md:gap-8 ${PUBLIC_FINANCING_ENABLED ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
                <div>
                  <h3 className="mb-2 text-sm font-bold">Xem thông tin xe ở đâu?</h3>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Chọn một xe trong danh sách để xem ảnh và thông tin chi tiết.
                  </p>
                </div>
                <div>
                  <h3 className="mb-2 text-sm font-bold">Xe chưa có giá thì sao?</h3>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Vui lòng liên hệ {name} để được tư vấn về chiếc xe bạn quan tâm.
                  </p>
                </div>
                {PUBLIC_FINANCING_ENABLED && (
                  <div>
                    <h3 className="mb-2 text-sm font-bold">Kiểm tra trả góp như thế nào?</h3>
                    <p className="text-sm leading-relaxed text-slate-600">Tính năng kiểm tra trả góp đang được chuẩn bị.</p>
                  </div>
                )}
              </div>
            )}
            {FOOTER_EXTRA_TABS_ENABLED && active === 2 && (
              <div className="mx-auto max-w-2xl text-center">
                <h3 className="mb-3 text-base font-bold">Quy định chung</h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  Nội dung đang được cập nhật. Vui lòng liên hệ {name} để biết thêm thông tin.
                </p>
              </div>
            )}
          </div>
          <div
            data-wb-id="footer-copyright"
            style={copyrightStyle}
            className={`border-t border-slate-200 text-center text-xs text-slate-500 ${
              isVtAutoV2 ? 'mt-3 py-2.5' : 'mt-4 py-3.5'
            }`}
          >
            © {new Date().getFullYear()} {name}. All rights reserved.
          </div>
        </div>
      </div>
    </footer>
  )
}
