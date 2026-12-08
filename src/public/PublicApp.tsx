import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { SITE_CONFIG } from './contactConfig'
import { createInitialCarRequestState } from './config/carCatalog'
import {
  DEFAULT_WELCOME_POPUP_CONFIG,
  markWelcomePopupDismissed,
  shouldAutoShowWelcomePopup,
  trackCarRequestFunnelEvent,
} from './config/welcomePopupConfig'
import type { CarRequestFormState } from './types/carRequest'
import { SiteSettingsProvider, useSiteSettings } from './SiteSettingsContext'
import PublicHeader from './components/PublicHeader'
import PublicFooter from './components/PublicFooter'
import ContactBubble from './components/ContactBubble'
import WelcomePopup from './components/WelcomePopup'
import CarRequestTriggerButton from './components/CarRequestTriggerButton'
import Home from './pages/Home'
import VehicleDetailPage from './pages/VehicleDetailPage'

const CarRequestModal = lazy(() => import('./components/CarRequestModal'))

function ScrollToTop() {
  const { pathname } = useLocation()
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
      <PublicAppShell />
    </SiteSettingsProvider>
  )
}

function PublicAppShell() {
  const { pathname } = useLocation()
  const { carRequestEnabled } = useSiteSettings()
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
    document.title = `${SITE_CONFIG.name} — ${SITE_CONFIG.tagline}`
  }, [])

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
    const prevPath = prevPathRef.current
    prevPathRef.current = pathname

    if (!carRequestFeatureOn) return

    const isHome = pathname === '/' || pathname === ''
    const returnedFromDetail = Boolean(prevPath && prevPath.startsWith('/xe/'))

    if (!isHome || returnedFromDetail || sessionHandledRef.current) {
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
  }, [pathname, carRequestFeatureOn])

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
    setWelcomeOpen(false)
    setRequestModalOpen(true)
  }, [])

  const handleOpenManualRequest = useCallback(() => {
    sessionHandledRef.current = true
    markWelcomePopupDismissed(DEFAULT_WELCOME_POPUP_CONFIG)
    trackCarRequestFunnelEvent('form_open')
    setWelcomeOpen(false)
    setRequestModalOpen(true)
  }, [])

  const handleResetForm = useCallback(() => {
    setFormState(createInitialCarRequestState())
  }, [])

  const handleCloseRequestModal = useCallback(() => {
    setRequestModalOpen(false)
  }, [])

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <ScrollToTop />
      <Routes>
        <Route
          path="/"
          element={
            <>
              <PublicHeader />
              <Home />
            </>
          }
        />
        <Route path="/xe/:id" element={<VehicleDetailPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <PublicFooter />
      <ContactBubble />

      {/* Nút mở lại thủ công ở góc dưới trái, ẩn khi popup/form đang mở hoặc kill-switch tắt */}
      <CarRequestTriggerButton
        visible={carRequestFeatureOn && !welcomeOpen && !requestModalOpen}
        onClick={handleOpenManualRequest}
      />

      <WelcomePopup
        open={carRequestFeatureOn && welcomeOpen}
        onChooseBrowse={handleBrowseFromWelcome}
        onChooseRequestCar={handleChooseRequestFromWelcome}
        onDismiss={handleDismissWelcome}
      />

      <Suspense fallback={null}>
        {carRequestFeatureOn && requestModalOpen && (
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
