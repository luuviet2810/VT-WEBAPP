import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'

/**
 * App mode switch — cùng một repository, hai giao diện:
 *
 *   VITE_APP_MODE=public  → Public Web (src/public/PublicApp) — cho khách hàng
 *   (mặc định / giá trị khác) → Admin (src/App) — giữ nguyên như trước
 *
 * Cả hai nhánh đều được dynamic-import → Vite tách chunk riêng:
 * bundle Public KHÔNG tải code Admin và ngược lại.
 *
 * Vercel: tạo project thứ hai trỏ vào cùng repo, thêm env
 * VITE_APP_MODE=public (hoặc build command `npm run build:public`).
 */
async function bootstrap() {
  // Consume the bearer before loading any application code or external resources.
  const bootParams = new URLSearchParams(window.location.search)
  const isPrimaryPreview = bootParams.get('mode') === 'public' && bootParams.get('primary') === '1'
  if (bootParams.get('mode') === 'public' && !isPrimaryPreview) {
    const fragment = new URLSearchParams(window.location.hash.slice(1))
    const previewScope = bootParams.get('previewScope') || ''
    const storageKey = previewScope ? `whiteLabelPreviewToken:${previewScope}` : 'whiteLabelPreviewToken'
    let preview = fragment.has('preview')
    try {
      preview ||= Boolean((window as unknown as { __vtPreviewToken?: string }).__vtPreviewToken) || sessionStorage.getItem(storageKey) !== null
    } catch { /* no stored preview */ }
    if (preview) {
      const robots = document.createElement('meta')
      robots.name = 'robots'
      robots.content = 'noindex, nofollow, noarchive'
      document.head.appendChild(robots)
    }
    if (fragment.has('preview')) {
      const token = fragment.get('preview') || ''
      history.replaceState(history.state, '', window.location.pathname + window.location.search)
      ;(window as unknown as { __vtPreviewToken?: string }).__vtPreviewToken = token
      try { sessionStorage.setItem(storageKey, token) } catch {
        // In-memory __vtPreviewToken still works for this iframe instance
      }
    }
  }
  const searchMode = new URLSearchParams(window.location.search).get('mode')
  const isAdminPathOnPublicHost =
    import.meta.env.VITE_APP_MODE === 'public' &&
    searchMode !== 'public' &&
    (window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/'))
  const isPublicMode =
    !isAdminPathOnPublicHost &&
    (import.meta.env.VITE_APP_MODE === 'public' || searchMode === 'public')
  const Root = isAdminPathOnPublicHost
    ? (await import('./partner-admin/PartnerDomainApp')).default
    : isPublicMode
      ? (await import('./public/PublicApp')).default
      : (await import('./App')).default

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <BrowserRouter>
        <Root />
      </BrowserRouter>
    </React.StrictMode>
  )
}

bootstrap()
