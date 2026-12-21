import { useState } from 'react'
import { MessageCircle, X } from 'lucide-react'
import { useBranding, useSiteSettings } from '../SiteSettingsContext'
import { useBuilderElementStyle } from '../BuilderBridge'
import { contactEventForPlatform, trackPublicEvent } from '../analytics'
import { ContactPlatformIcon, type ContactPlatform } from './ContactIcons'

/**
 * Nút bong bóng liên hệ cố định góc dưới phải — toàn bộ link đọc từ
 * website_settings (useSiteSettings). Kênh trống tự ẩn.
 */
export default function ContactBubble() {
  const [open, setOpen] = useState(false)
  const s = useSiteSettings()
  const { uiVersion, isPreview, siteAttributionToken } = useBranding()
  const isV1 = uiVersion.family === 'v1'
  const contactBtnStyle = useBuilderElementStyle('contact-button')

  const channels = (
    [
      { key: 'phone', label: 'Gọi điện', href: s.phoneRaw ? `tel:${s.phoneRaw}` : '', bg: 'bg-green-500', iconColor: 'text-white' },
      { key: 'kakao', label: 'KakaoTalk', href: s.kakaoUrl, bg: 'bg-[#FEE500]', iconColor: 'text-slate-900' },
      { key: 'tiktok', label: 'TikTok', href: s.tiktokUrl, bg: 'bg-slate-900', iconColor: 'text-white' },
      { key: 'facebook', label: 'Facebook', href: s.facebookUrl, bg: 'bg-[#1877F2]', iconColor: 'text-white' },
      { key: 'messenger', label: 'Messenger', href: s.messengerUrl, bg: 'bg-[#0084FF]', iconColor: 'text-white' },
      { key: 'zalo', label: 'Zalo', href: s.zaloUrl || '', bg: 'bg-blue-600', iconColor: 'text-white' },
    ] satisfies Array<{ key: ContactPlatform; label: string; href: string; bg: string; iconColor: string }>
  ).filter((c) => !!c.href)

  if (channels.length === 0) return null

  return (
    <div
      className={
        isV1
          ? 'fixed bottom-[max(12px,env(safe-area-inset-bottom))] right-3 z-50 flex flex-col items-end gap-2.5 sm:bottom-4 sm:right-4'
          : 'fixed bottom-[max(10px,env(safe-area-inset-bottom,0px))] right-3 z-50 flex flex-col items-end gap-2 sm:bottom-4 sm:right-4'
      }
    >
      {/* Backdrop nhẹ khi mở — bấm ra ngoài để đóng */}
      {open && <div className="fixed inset-0 -z-10" onClick={() => setOpen(false)} />}

      {channels.map((c, i) => (
        <a
          key={c.key}
          href={c.href}
          tabIndex={open ? 0 : -1}
          aria-hidden={!open}
          target={c.href.startsWith('tel:') ? undefined : '_blank'}
          rel="noreferrer"
          onClick={() => {
            const ev = contactEventForPlatform(c.key)
            if (ev) trackPublicEvent(ev, { isPreview, siteAttributionToken })
          }}
          className={`flex items-center gap-2 transition-all duration-200 ease-out ${
            open ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0'
          }`}
          style={{ transitionDelay: open ? `${i * 40}ms` : '0ms' }}
        >
          <span className="rounded-full bg-slate-900/80 px-2.5 py-1 text-xs font-medium text-white shadow">{c.label}</span>
          <span className={`flex h-11 w-11 items-center justify-center rounded-full shadow-lg ${c.bg} ${c.iconColor}`}>
            <ContactPlatformIcon platform={c.key} size={20} />
          </span>
        </a>
      ))}

      <button
        type="button"
        data-wb-id="contact-button"
        style={contactBtnStyle}
        aria-label="Liên hệ"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={
          isV1
            ? 'public-theme-chat-btn flex h-12 w-12 items-center justify-center rounded-full bg-[var(--public-secondary,#14243e)] sm:h-14 sm:w-14 text-white shadow-xl transition-transform hover:scale-105 active:scale-95'
            : 'public-theme-chat-btn flex h-10 w-10 items-center justify-center rounded-full bg-[var(--public-secondary,#14243e)] text-white shadow-md transition-transform hover:scale-105 active:scale-95 sm:h-12 sm:w-12'
        }
      >
        {open ? <X size={isV1 ? 24 : 20} /> : <MessageCircle size={isV1 ? 24 : 20} />}
      </button>
    </div>
  )
}
