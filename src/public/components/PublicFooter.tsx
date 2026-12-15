import { useState } from 'react'
import { PublicLogo } from './PublicHeader'
import { Facebook, MapPin, MessageCircle, MessageSquare, Music2, Phone } from 'lucide-react'
import { PUBLIC_FINANCING_ENABLED } from '../contactConfig'
import { useBranding, useSiteSettings } from '../SiteSettingsContext'

const tabs = ['Thông tin liên hệ', 'Câu hỏi thường gặp', 'Quy định chung']

export default function PublicFooter() {
  const s = useSiteSettings()
  const { name, tagline, slogan } = useBranding()
  const subtitle = tagline || slogan
  const [active, setActive] = useState(0)
  const addresses = [s.address1, s.address2].filter(Boolean)
  const links = [
    { key: 'phone', icon: <Phone size={18} />, label: s.phoneDisplay, href: s.phoneRaw ? `tel:${s.phoneRaw}` : '' },
    { key: 'kakao', icon: <MessageSquare size={18} />, label: 'KakaoTalk', href: s.kakaoUrl },
    {
      key: 'tiktok',
      icon: <Music2 size={18} />,
      label: s.tiktokDisplay ? `TikTok ${s.tiktokDisplay}` : 'TikTok',
      href: s.tiktokUrl,
    },
    { key: 'facebook', icon: <Facebook size={18} />, label: 'Facebook', href: s.facebookUrl },
    { key: 'messenger', icon: <MessageCircle size={18} />, label: 'Messenger', href: s.messengerUrl },
    { key: 'zalo', icon: <MessageCircle size={18} />, label: 'Zalo', href: s.zaloUrl || '' },
  ].filter((l) => !!l.href && !!l.label)

  return (
    <footer
      id="vt-footer"
      className="mt-auto scroll-mt-36 bg-white pb-[calc(5rem+env(safe-area-inset-bottom))] md:scroll-mt-24 md:bg-[#14243e] md:px-6 md:pt-5"
    >
      <div className="mx-auto max-w-7xl">
        <div className="mx-auto grid max-w-4xl grid-cols-3 bg-[#14243e]" aria-label="Thông tin hỗ trợ">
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
                active === i ? 'border-white bg-white text-[#14243e]' : 'text-white hover:bg-white/10'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
        <div id="vt-footer-panel" className="bg-white px-5 pt-6 text-[#14243e] md:rounded-xl md:px-10 md:pt-10">
          <div className="min-h-[160px]">
            {active === 0 && (
              <div className="grid gap-5 text-center md:grid-cols-3 md:gap-8 md:text-left">
                <div className="flex flex-col items-center justify-center md:items-start">
                  <PublicLogo className="h-14 w-auto md:mx-0 md:h-16" />
                  {subtitle && (
                    <p className="mt-2 text-center text-xs font-semibold tracking-wide text-slate-600 md:text-left">
                      {subtitle}
                    </p>
                  )}
                </div>
                {addresses.length > 0 && (
                  <div className="space-y-3 border-t border-slate-200 pt-4 md:border-l md:border-t-0 md:pl-8 md:pt-0">
                    <h3 className="flex items-center justify-center gap-2 text-sm font-bold md:justify-start">
                      <MapPin size={18} /> Địa chỉ văn phòng
                    </h3>
                    {addresses.map((a) => (
                      <p key={a} className="break-words text-sm leading-relaxed text-slate-600">
                        {a}
                      </p>
                    ))}
                  </div>
                )}
                {links.length > 0 && (
                  <div className="space-y-3 border-t border-slate-200 pt-4 md:border-l md:border-t-0 md:pl-8 md:pt-0">
                    <h3 className="text-sm font-bold">Kết nối với {name}</h3>
                    <div className="flex flex-wrap justify-center gap-3 md:justify-start">
                      {links.map((l) => (
                        <a
                          key={l.key}
                          href={l.href}
                          target={l.href.startsWith('tel:') ? undefined : '_blank'}
                          rel="noreferrer"
                          aria-label={l.label}
                          title={l.label}
                          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#14243e] text-white transition-opacity hover:opacity-80"
                        >
                          {l.icon}
                        </a>
                      ))}
                    </div>
                    {links
                      .filter((l) => l.key === 'phone' || l.key === 'tiktok')
                      .map((l) => (
                        <a
                          key={l.key}
                          href={l.href}
                          target={l.key === 'phone' ? undefined : '_blank'}
                          rel="noreferrer"
                          className="block text-sm font-medium hover:underline"
                        >
                          {l.label}
                        </a>
                      ))}
                  </div>
                )}
              </div>
            )}
            {active === 1 && (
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
            {active === 2 && (
              <div className="mx-auto max-w-2xl text-center">
                <h3 className="mb-3 text-base font-bold">Quy định chung</h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  Nội dung đang được cập nhật. Vui lòng liên hệ {name} để biết thêm thông tin.
                </p>
              </div>
            )}
          </div>
          <div className="mt-5 border-t border-slate-200 py-4 text-center text-xs text-slate-500">
            © {new Date().getFullYear()} {name}. All rights reserved.
          </div>
        </div>
      </div>
    </footer>
  )
}
