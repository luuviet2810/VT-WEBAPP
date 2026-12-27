import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { createInitialCarRequestState } from './config/carCatalog'
import {
  DEFAULT_WELCOME_POPUP_CONFIG,
  markWelcomePopupDismissed,
  shouldAutoShowWelcomePopup,
  trackCarRequestFunnelEvent,
} from './config/welcomePopupConfig'
import type { CarRequestFormState } from './types/carRequest'
import { SiteSettingsProvider, isAboutPageActive, isInstallmentPageActive, useBranding, useSiteSettings } from './SiteSettingsContext'
import { BuilderPreviewProvider, useBuilderElementStyle } from './BuilderBridge'
import { resetAllScrollLocks } from './utils/scrollLock'
import PublicFooter from './components/PublicFooter'
import ContactBubble from './components/ContactBubble'
import WelcomePopup from './components/WelcomePopup'
import { trackPublicEvent } from './analytics'
import CarRequestTriggerButton from './components/CarRequestTriggerButton'
import Home from './pages/Home'
import VehicleDetailPage from './pages/VehicleDetailPage'
import { isPublicVehiclePath } from './publicApi'
import { withPublicPreviewSearch } from './aboutConfig'
import PublicHeader from './components/PublicHeader'
import AboutPage from './pages/AboutPage'
import InstallmentCalculatorPage from './pages/InstallmentCalculatorPage'

const CarRequestModal = lazy(() => import('./components/CarRequestModal'))

function ScrollToTop() {
  const { pathname } = useLocation()
  useLayoutEffect(() => {
    // React Router links may drop the query; keep preview in public mode on reload.
    try {
      const curParams = new URLSearchParams(window.location.search)
      const scope = curParams.get('previewScope') || ''
      const storageKey = scope ? `whiteLabelPreviewToken:${scope}` : 'whiteLabelPreviewToken'
      const hasToken =
        Boolean((window as unknown as { __vtPreviewToken?: string }).__vtPreviewToken) ||
        sessionStorage.getItem(storageKey) !== null
      if (hasToken || curParams.get('primary') === '1') {
        const url = new URL(window.location.href)
        if (url.searchParams.get('mode') !== 'public') {
          url.searchParams.set('mode', 'public')
          history.replaceState(history.state, '', url.pathname + url.search + url.hash)
        }
      }
    } catch { /* storage unavailable */ }
  }, [pathname])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

/**
 * PUBLIC WEB root — chỉ được bootstrap khi VITE_APP_MODE=public
 * (xem main.tsx). Không auth, không store Admin, READ-ONLY.
 */
export default function PublicApp() {
  return (
    <SiteSettingsProvider>
      <BuilderPreviewProvider>
        <PublicAppShell />
      </BuilderPreviewProvider>
    </SiteSettingsProvider>
  )
}

function PublicAppShell() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const isRequestPage = pathname.replace(/\/+$/, '') === '/tim-xe'
  const { carRequestEnabled } = useSiteSettings()
  const branding = useBranding()
  const { name, tagline, slogan, faviconUrl, primaryColor, theme, siteCode, uiVersion, about, socialTitle, socialDescription, socialImageUrl, siteAttributionToken, isPreview } = branding
  const carRequestFeatureOn =
    carRequestEnabled !== false && import.meta.env.VITE_ENABLE_CAR_REQUEST !== 'false'

  const [welcomeOpen, setWelcomeOpen] = useState(false)
  const [requestModalOpen, setRequestModalOpen] = useState(false)
  const [formState, setFormState] = useState<CarRequestFormState>(() =>
    createInitialCarRequestState(),
  )

  const prevPathRef = useRef<string | null>(null)
  const sessionHandledRef = useRef(false)
  const requestModalOpenRef = useRef(requestModalOpen)
  requestModalOpenRef.current = requestModalOpen

  useEffect(() => {
    const html = document.documentElement
    html.classList.add('public-native-scroll')
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted && !document.querySelector('[role="dialog"]')) {
        resetAllScrollLocks()
      }
    }
    window.addEventListener('pageshow', onPageShow)
    return () => {
      window.removeEventListener('pageshow', onPageShow)
      html.classList.remove('public-native-scroll')
      resetAllScrollLocks()
    }
  }, [])

  useEffect(() => {
    const isAboutSeo = pathname === '/about' && isAboutPageActive(branding)
    const isInstallmentSeo = pathname === '/tinh-tra-gop' && isInstallmentPageActive(branding)
    const defaultTitle = socialTitle || [name, tagline || slogan].filter(Boolean).join(' — ')
    const defaultDescription = socialDescription || slogan
    const effectiveTitle = isAboutSeo
      ? about.seoTitle.trim() || [about.menuLabel.trim() || `Về ${name}`, name].filter(Boolean).join(' — ')
      : isInstallmentSeo
        ? `Tính trả góp — ${name}`
        : isRequestPage ? `Tìm xe theo yêu cầu — ${name}` : defaultTitle
    const effectiveDescription = isAboutSeo
      ? about.seoDescription.trim() || defaultDescription
      : defaultDescription
    const effectiveOgImage = isAboutSeo
      ? about.seoImageUrl.trim() || socialImageUrl
      : socialImageUrl
    document.title = effectiveTitle
    const nodes: HTMLElement[] = []
    if (effectiveDescription) {
      const description = document.createElement('meta')
      description.name = 'description'
      description.content = effectiveDescription
      document.head.appendChild(description)
      nodes.push(description)
    }
    const meta = (property: string, content: string) => {
      if (!content) return
      const node = document.createElement('meta')
      node.setAttribute('property', property)
      node.content = content
      document.head.appendChild(node)
      nodes.push(node)
    }
    meta('og:title', effectiveTitle)
    meta('og:description', effectiveDescription)
    meta('og:image', effectiveOgImage)
    if (faviconUrl) {
      const icon = document.createElement('link')
      icon.rel = 'icon'
      icon.href = faviconUrl
      document.head.appendChild(icon)
      nodes.push(icon)
    }
    if (primaryColor || theme) {
      const style = document.createElement('style')
      style.textContent = `:root { --public-primary: ${theme.primary}; --public-primary-hover: ${theme.primaryHover}; --public-primary-text: ${theme.primaryText}; --public-secondary: ${theme.secondary}; --public-secondary-text: ${theme.secondaryText}; --public-accent: ${theme.accent}; --public-soft-surface: ${theme.softSurface}; --public-page-bg: ${theme.pageBackground}; --public-surface: ${theme.surface}; --public-footer-bg: ${theme.footerBackground}; --public-text: ${theme.text}; --public-border: ${theme.border}; --public-border-strong: ${theme.borderStrong}; --public-muted: ${theme.muted}; --public-focus-ring: ${theme.focusRing}; --public-on-primary: ${theme.onPrimary}; --public-on-accent: ${theme.onAccent}; --public-gradient: ${theme.gradient}; --public-primary-dark: ${theme.primaryDark}; --public-primary-soft: ${theme.primarySoft}; --public-accent-soft: ${theme.accentSoft}; --public-border-tint: ${theme.borderTint}; } .text-brand-600 { color: var(--public-primary) } .bg-brand-600 { background-color: var(--public-primary) } .border-brand-600 { border-color: var(--public-primary) }`

      document.head.appendChild(style)
      nodes.push(style)
    }
    return () => nodes.forEach(node => node.remove())
  }, [name, tagline, slogan, faviconUrl, primaryColor, theme, socialTitle, socialDescription, socialImageUrl, pathname, about, branding, isRequestPage])

  useEffect(() => {
    if (!carRequestFeatureOn) {
      setWelcomeOpen(false)
      setRequestModalOpen(false)
    }
  }, [carRequestFeatureOn])

  // Quy tắc hiển thị Welcome Popup (Section 6):
  // - Chỉ tự mở sau ~2s ở "/" lần đầu nếu chưa đóng trong 24h.
  // - Không tự mở ở /xe/:id, không mở lại khi quay về "/" từ /xe/:id.
  // - Hủy timer ngay khi rời "/", không mở chồng lên modal/Lightbox đang mở.
  useEffect(() => {
    trackPublicEvent('page_view', { isPreview, pagePath: pathname, siteAttributionToken })
    const m = pathname.match(/^\/xe\/([^/?#]+)/)
    if (m?.[1]) {
      trackPublicEvent('vehicle_view', { isPreview, pagePath: pathname, vehicleId: m[1], siteAttributionToken })
    }
  }, [pathname, isPreview, siteAttributionToken])

  useEffect(() => {
    const prevPath = prevPathRef.current
    prevPathRef.current = pathname

    if (isRequestPage) {
      sessionHandledRef.current = true
      setWelcomeOpen(false)
      setRequestModalOpen(false)
      return
    }
    if (!carRequestFeatureOn) return

    const isHome = pathname === '/' || pathname === ''
    const returnedFromDetail = Boolean(prevPath && isPublicVehiclePath(prevPath))

    if (!isHome || returnedFromDetail || sessionHandledRef.current || isPreview || window.self !== window.top) {
      return
    }
    if (!shouldAutoShowWelcomePopup(DEFAULT_WELCOME_POPUP_CONFIG)) {
      return
    }

    const timer = setTimeout(() => {
      if (requestModalOpenRef.current) return
      // Không chồng lên Lightbox hoặc modal khác nếu đang mở
      if (document.querySelector('[role="dialog"]')) return
      sessionHandledRef.current = true
      setWelcomeOpen(true)
      trackCarRequestFunnelEvent('popup_impression')
      // Prefetch nhẹ chunk form để khi khách bấm lựa chọn 2 mở ra tức thì
      void import('./components/CarRequestModal')
    }, DEFAULT_WELCOME_POPUP_CONFIG.delayMs)

    return () => {
      clearTimeout(timer)
    }
  }, [pathname, carRequestFeatureOn, isPreview, isRequestPage])

  const handleBrowseFromWelcome = useCallback(() => {
    sessionHandledRef.current = true
    markWelcomePopupDismissed(DEFAULT_WELCOME_POPUP_CONFIG)
    trackCarRequestFunnelEvent('popup_dismiss_browse')
    setWelcomeOpen(false)
  }, [])

  const handleDismissWelcome = useCallback(() => {
    sessionHandledRef.current = true
    markWelcomePopupDismissed(DEFAULT_WELCOME_POPUP_CONFIG)
    trackCarRequestFunnelEvent('popup_dismiss_close')
    setWelcomeOpen(false)
  }, [])

  const handleChooseRequestFromWelcome = useCallback(() => {
    sessionHandledRef.current = true
    markWelcomePopupDismissed(DEFAULT_WELCOME_POPUP_CONFIG)
    trackCarRequestFunnelEvent('form_open')
    trackPublicEvent('request_form_open', { isPreview, siteAttributionToken })
    setWelcomeOpen(false)
    setRequestModalOpen(true)
  }, [isPreview, siteAttributionToken])

  const handleOpenManualRequest = useCallback(() => {
    if (isRequestPage) return
    sessionHandledRef.current = true
    markWelcomePopupDismissed(DEFAULT_WELCOME_POPUP_CONFIG)
    trackCarRequestFunnelEvent('form_open')
    trackPublicEvent('request_form_open', { isPreview, siteAttributionToken })
    setWelcomeOpen(false)
    setRequestModalOpen(false)
    navigate(withPublicPreviewSearch('/tim-xe', search))
  }, [isPreview, siteAttributionToken, isRequestPage, navigate, search])

  const handleCloseRequestPage = useCallback(() => {
    navigate(withPublicPreviewSearch('/', search))
  }, [navigate, search])

  const handleResetForm = useCallback(() => {
    setFormState(createInitialCarRequestState())
  }, [])

  const handleCloseRequestModal = useCallback(() => {
    setRequestModalOpen(false)
  }, [])

  const desktopBg = theme.bgDesktopUrl
  const mobileBg = theme.bgMobileUrl || theme.bgDesktopUrl
  const hasPageBg = Boolean(desktopBg || mobileBg)
  const bgLayerPositionClass = theme.bgAttachment === 'fixed' ? 'fixed' : 'absolute'
  const pageOverrideStyle = useBuilderElementStyle('page')

  return (
    <div
      data-wb-id="page"
      className={`public-theme-shell public-theme-${theme.preset} ui-${uiVersion.family} relative flex min-h-screen flex-col bg-slate-50 text-slate-900`}
      data-theme-preset={theme.preset}
      data-site-code={siteCode}
      data-ui-version={uiVersion.id}
      data-ui-preset={uiVersion.layoutPreset || uiVersion.id}
      data-ui-family={uiVersion.family}
      style={
        {
          '--public-primary': theme.primary,
          '--public-primary-hover': theme.primaryHover,
          '--public-primary-text': theme.primaryText,
          '--public-primary-dark': theme.primaryDark,
          '--public-primary-soft': theme.primarySoft,
          '--public-secondary': theme.secondary,
          '--public-secondary-text': theme.secondaryText,
          '--public-accent': theme.accent,
          '--public-accent-soft': theme.accentSoft,
          '--public-soft-surface': theme.softSurface,
          '--public-surface': theme.surface,
          '--public-border': theme.border,
          '--public-border-strong': theme.borderStrong,
          '--public-border-tint': theme.borderTint,
          '--public-muted': theme.muted,
          '--public-focus-ring': theme.focusRing,
          '--public-on-primary': theme.onPrimary,
          '--public-on-accent': theme.onAccent,
          '--public-page-bg': theme.pageBackground,
          '--public-footer-bg': theme.footerBackground,
          '--public-text': theme.text,
          '--public-gradient': theme.gradient,
          ...pageOverrideStyle,
        } as React.CSSProperties
      }
    >
      {hasPageBg && (
        <div
          aria-hidden="true"
          className={`pointer-events-none inset-0 z-0 overflow-hidden ${bgLayerPositionClass}`}
        >
          {desktopBg && (
            <div
              className="hidden h-full w-full md:block"
              style={{
                backgroundImage: `url("${desktopBg}")`,
                backgroundSize: theme.bgSize,
                backgroundPosition: theme.bgPosition,
                backgroundRepeat: 'no-repeat',
                opacity: theme.bgOpacity / 100,
                filter: theme.bgBlur > 0 ? `blur(${theme.bgBlur}px)` : undefined,
                transform: theme.bgBlur > 0 ? 'scale(1.04)' : undefined,
              }}
            />
          )}
          {mobileBg && (
            <div
              className="block h-full w-full md:hidden"
              style={{
                backgroundImage: `url("${mobileBg}")`,
                backgroundSize: theme.bgSize,
                backgroundPosition: theme.bgPosition,
                backgroundRepeat: 'no-repeat',
                opacity: theme.bgOpacity / 100,
                filter: theme.bgBlur > 0 ? `blur(${theme.bgBlur}px)` : undefined,
                transform: theme.bgBlur > 0 ? 'scale(1.04)' : undefined,
              }}
            />
          )}
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: theme.bgOverlayColor,
              opacity: theme.bgOverlayOpacity / 100,
            }}
          />
        </div>
      )}
      <div className="relative z-10 flex min-h-screen flex-col">
      <ScrollToTop />
      <Routes>
        <Route
          path="/"
          element={<Home onOpenCarRequest={carRequestFeatureOn ? handleOpenManualRequest : undefined} />}
        />
        <Route
          path="/tim-xe"
          element={carRequestFeatureOn ? (
            <>
              <PublicHeader onOpenCarRequest={handleOpenManualRequest} />
              <main className="public-theme-main flex-1 bg-[var(--public-page-bg,#f5f7f9)]">
                <Suspense fallback={<p role="status" className="p-8 text-center">Đang tải…</p>}>
                  <CarRequestModal
                    open
                    presentation="page"
                    form={formState}
                    onFormChange={setFormState}
                    onClose={handleCloseRequestPage}
                    onResetForm={handleResetForm}
                  />
                </Suspense>
              </main>
            </>
          ) : <Navigate to={withPublicPreviewSearch('/', search)} replace />}
        />
        <Route path="/xe/:id" element={<VehicleDetailPage />} />
        <Route
          path="/about"
          element={<AboutPage onOpenCarRequest={carRequestFeatureOn ? handleOpenManualRequest : undefined} />}
        />
        <Route
          path="/tinh-tra-gop"
          element={<InstallmentCalculatorPage onOpenCarRequest={carRequestFeatureOn ? handleOpenManualRequest : undefined} />}
        />
        <Route path="/:id" element={isPublicVehiclePath(pathname) ? <VehicleDetailPage /> : <Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <PublicFooter />
      </div>
      {!isRequestPage && <ContactBubble />}

      {/* Nút mở lại thủ công ở góc dưới trái, ẩn khi popup/form đang mở hoặc kill-switch tắt */}
      <CarRequestTriggerButton
        visible={carRequestFeatureOn && !isRequestPage && !welcomeOpen && !requestModalOpen}
        onClick={handleOpenManualRequest}
      />

      <WelcomePopup
        open={carRequestFeatureOn && !isRequestPage && welcomeOpen}
        onChooseBrowse={handleBrowseFromWelcome}
        onChooseRequestCar={handleChooseRequestFromWelcome}
        onDismiss={handleDismissWelcome}
      />

      <Suspense fallback={null}>
        {carRequestFeatureOn && !isRequestPage && requestModalOpen && (
          <CarRequestModal
            open={requestModalOpen}
            form={formState}
            onFormChange={setFormState}
            onClose={handleCloseRequestModal}
            onResetForm={handleResetForm}
          />
        )}
      </Suspense>
    </div>
  )
}

