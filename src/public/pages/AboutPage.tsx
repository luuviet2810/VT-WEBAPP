import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import {
  ArrowRight,
  Car,
  CarFront,
  ChevronDown,
  CircleArrowRight,
  ClipboardCheck,
  Clock,
  FileCheck2,
  Headphones,
  KeyRound,
  MapPin,
  Navigation,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
  WalletCards,
} from 'lucide-react'
import {
  ABOUT_ALBUM_CATEGORY_LABELS,
  withPublicPreviewSearch,
  type AboutAlbumCategory,
  type AboutWhyIcon,
} from '../aboutConfig'
import { trackPublicEvent } from '../analytics'
import { isAboutPageActive, useBranding, useSiteSettings } from '../SiteSettingsContext'
import type { PublicVehicleImage } from '../publicApi'
import Lightbox from '../components/Lightbox'
import PublicHeader from '../components/PublicHeader'

interface Props {
  onOpenCarRequest?: () => void
}

function renderWhyIcon(icon: AboutWhyIcon) {
  const cls = 'h-10 w-10 sm:h-11 sm:w-11 text-[var(--public-primary,#13233B)]'
  const strokeWidth = 1.5
  switch (icon) {
    case 'shield-check':
      return <ShieldCheck className={cls} strokeWidth={strokeWidth} />
    case 'wallet':
      return <Wallet className={cls} strokeWidth={strokeWidth} />
    case 'file-check':
      return <FileCheck2 className={cls} strokeWidth={strokeWidth} />
    case 'search':
      return <Search className={cls} strokeWidth={strokeWidth} />
    case 'headphones':
      return <Headphones className={cls} strokeWidth={strokeWidth} />
    case 'car':
    default:
      return <Car className={cls} strokeWidth={strokeWidth} />
  }
}

function renderProcessStepIcon(stepId: string, index: number) {
  const cls = 'h-11 w-11 sm:h-14 sm:w-14 lg:h-[68px] lg:w-[68px] text-[var(--public-primary,#13233B)]'
  const strokeWidth = 1.35
  const key = stepId || `step-${index + 1}`
  if (key === 'step-1' || index === 0) return <CarFront className={cls} strokeWidth={strokeWidth} />
  if (key === 'step-2' || index === 1) return <ClipboardCheck className={cls} strokeWidth={strokeWidth} />
  if (key === 'step-3' || index === 2) return <WalletCards className={cls} strokeWidth={strokeWidth} />
  if (key === 'step-4' || index === 3) return <FileCheck2 className={cls} strokeWidth={strokeWidth} />
  return <KeyRound className={cls} strokeWidth={strokeWidth} />
}

export default function AboutPage({ onOpenCarRequest }: Props) {
  const branding = useBranding()
  const s = useSiteSettings()
  const { search } = useLocation()
  const homeTo = withPublicPreviewSearch('/', search)
  const { about, name, siteCode, isPreview, siteAttributionToken } = branding
  const [albumCategory, setAlbumCategory] = useState<'all' | AboutAlbumCategory>('all')
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [openPolicyIds, setOpenPolicyIds] = useState<Record<string, boolean>>({})

  const active = isAboutPageActive(branding)

  const enabledWhyItems = useMemo(
    () => about.whyItems.filter((item) => item.enabled && item.title.trim()),
    [about.whyItems],
  )

  const albumPhotos = useMemo(
    () => about.albumPhotos.filter((p) => p.url.trim()),
    [about.albumPhotos],
  )

  const availableCategories = useMemo(() => {
    const present = new Set(albumPhotos.map((p) => p.category))
    return (Object.keys(ABOUT_ALBUM_CATEGORY_LABELS) as AboutAlbumCategory[]).filter((cat) =>
      present.has(cat),
    )
  }, [albumPhotos])

  const filteredAlbumPhotos = useMemo(
    () =>
      albumCategory === 'all'
        ? albumPhotos
        : albumPhotos.filter((p) => p.category === albumCategory),
    [albumCategory, albumPhotos],
  )

  useEffect(() => {
    if (albumCategory !== 'all' && !availableCategories.includes(albumCategory)) {
      setAlbumCategory('all')
    }
  }, [albumCategory, availableCategories])

  const lightboxImages: PublicVehicleImage[] = useMemo(
    () =>
      filteredAlbumPhotos.map((p, idx) => ({
        id: p.id,
        vehicleId: `${siteCode || 'site'}-about`,
        url: p.url,
        thumbnail: p.url,
        sortOrder: idx,
      })),
    [filteredAlbumPhotos],
  )

  const publishedPolicies = useMemo(
    () => about.policies.filter((p) => p.enabled && p.title.trim() && p.content.trim()),
    [about.policies],
  )

  const officeCards = useMemo(() => {
    const sharedAddresses = [s.address1, s.address2]
    return about.officeExtras
      .filter((o) => o.enabled)
      .map((o, idx) => {
        const slot = Number.isInteger(o.slotIndex) ? o.slotIndex : idx
        const address = (sharedAddresses[slot] || '').trim()
        return {
          ...o,
          slot,
          address,
        }
      })
      .filter((o) => Boolean(o.address || o.imageUrl.trim() || o.hours.trim() || o.mapUrl.trim()))
  }, [about.officeExtras, s.address1, s.address2])

  if (!active) {
    return <Navigate to="/" replace />
  }

  const heroParagraphs = about.heroBody
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)

  const hasHeroImage = Boolean(about.heroImageUrl.trim())
  const showOffices = about.officesEnabled && officeCards.length > 0
  const consultHref = showOffices
    ? '#about-offices'
    : s.phoneRaw
      ? `tel:${s.phoneRaw}`
      : '#vt-footer'

  function togglePolicy(id: string) {
    setOpenPolicyIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <div id="top" className="flex min-h-screen flex-col bg-[var(--public-page-bg,#F2F6F9)] text-[var(--public-primary,#13233B)]">
      <PublicHeader onOpenCarRequest={onOpenCarRequest} />

      <main className="public-theme-main flex-1 pb-14 pt-4 sm:pb-20 sm:pt-7">
        <div className="mx-auto max-w-7xl space-y-8 px-3 sm:space-y-10 sm:px-6">
          {/* A. Giới thiệu doanh nghiệp */}
          {about.heroEnabled && (
            <section
              aria-labelledby="about-hero-heading"
              className="overflow-hidden rounded-2xl border border-[var(--public-border,#E0E5EA)] bg-white p-5 sm:p-8 lg:p-10"
            >
              <div
                className={
                  hasHeroImage
                    ? 'grid items-center gap-6 lg:grid-cols-12 lg:gap-10'
                    : 'mx-auto max-w-4xl'
                }
              >
                <div className={hasHeroImage ? 'lg:col-span-7' : ''}>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--public-border,#E0E5EA)] bg-[var(--public-page-bg,#F2F6F9)] px-3 py-1 text-xs font-semibold text-[var(--public-primary,#13233B)]">
                    <Sparkles className="h-3.5 w-3.5" />
                    {about.menuLabel.trim() || `Về ${name}`}
                  </span>
                  <h1
                    id="about-hero-heading"
                    className="mt-3 text-2xl font-bold leading-tight tracking-tight text-[var(--public-primary,#13233B)] sm:text-3xl lg:text-4xl"
                  >
                    {about.heroTitle}
                  </h1>
                  <div className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--public-secondary-text,#697786)] sm:text-base sm:leading-7">
                    {heroParagraphs.map((para, idx) => (
                      <p key={idx} className="whitespace-pre-line">
                        {para}
                      </p>
                    ))}
                  </div>
                  <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                    <Link
                      to={homeTo}
                      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--public-primary,#13233B)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--public-primary-hover,#1b3152)] active:bg-[var(--public-primary-hover,#0e1b2e)]"
                    >
                      Xem danh sách xe
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <a
                      href={consultHref}
                      onClick={() => {
                        if (!showOffices && s.phoneRaw) {
                          trackPublicEvent('contact_hotline', { isPreview, siteAttributionToken })
                        }
                      }}
                      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[var(--public-border-strong,#C9D7E1)] bg-white px-5 py-3 text-sm font-semibold text-[var(--public-primary,#13233B)] transition-colors hover:border-[var(--public-primary,#13233B)] hover:bg-[var(--public-page-bg,#F2F6F9)]"
                    >
                      <Phone className="h-4 w-4" />
                      Liên hệ tư vấn
                    </a>
                  </div>
                </div>

                {hasHeroImage && (
                  <div className="lg:col-span-5">
                    <div className="overflow-hidden rounded-2xl border border-[var(--public-border,#E0E5EA)] bg-[var(--public-soft-surface,#E9EDF3)]">
                      <img
                        src={about.heroImageUrl}
                        alt={about.heroTitle}
                        loading="eager"
                        decoding="async"
                        className="aspect-[16/10] w-full object-cover sm:aspect-[4/3]"
                      />
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* B. Tại sao lựa chọn VT AUTO? */}
          {about.whyEnabled && enabledWhyItems.length > 0 && (
            <section aria-labelledby="about-why-heading" className="space-y-5 sm:space-y-6">
              <h2
                id="about-why-heading"
                className="text-center text-xl font-bold tracking-tight text-[var(--public-primary,#13233B)] sm:text-2xl"
              >
                {about.whyTitle}
              </h2>
              <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
                {enabledWhyItems.map((item) => (
                  <article
                    key={item.id}
                    className="flex h-full flex-col items-center rounded-2xl border border-[var(--public-border,#E0E5EA)]/80 bg-white px-3.5 py-5 text-center sm:px-6 sm:py-7"
                  >
                    <div className="flex items-center justify-center">
                      {renderWhyIcon(item.icon)}
                    </div>
                    <h3 className="mt-3.5 text-sm font-bold leading-snug text-[var(--public-primary,#13233B)] sm:text-base">
                      {item.title}
                    </h3>
                    {item.description.trim() && (
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--public-secondary-text,#697786)] sm:text-sm">
                        {item.description}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* C. Hình ảnh thực tế tại VT AUTO — Ẩn hoàn toàn nếu chưa có ảnh */}
          {about.albumEnabled && albumPhotos.length > 0 && (
            <section
              aria-labelledby="about-album-heading"
              className="rounded-2xl border border-[var(--public-border,#E0E5EA)] bg-white p-5 sm:p-7"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2
                  id="about-album-heading"
                  className="text-xl font-bold tracking-tight text-[var(--public-primary,#13233B)] sm:text-2xl"
                >
                  {about.albumTitle}
                </h2>
                {availableCategories.length > 1 && (
                  <div
                    role="tablist"
                    aria-label="Phân loại hình ảnh"
                    className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:pb-0"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={albumCategory === 'all'}
                      onClick={() => setAlbumCategory('all')}
                      className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        albumCategory === 'all'
                          ? 'border-[var(--public-primary,#13233B)] bg-[var(--public-primary,#13233B)] text-white'
                          : 'border-[var(--public-border,#E0E5EA)] bg-white text-[var(--public-primary,#13233B)] hover:bg-[var(--public-page-bg,#F2F6F9)]'
                      }`}
                    >
                      Tất cả ({albumPhotos.length})
                    </button>
                    {availableCategories.map((cat) => {
                      const activeTab = albumCategory === cat
                      return (
                        <button
                          key={cat}
                          type="button"
                          role="tab"
                          aria-selected={activeTab}
                          onClick={() => setAlbumCategory(cat)}
                          className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            activeTab
                              ? 'border-[var(--public-primary,#13233B)] bg-[var(--public-primary,#13233B)] text-white'
                              : 'border-[var(--public-border,#E0E5EA)] bg-white text-[var(--public-primary,#13233B)] hover:bg-[var(--public-page-bg,#F2F6F9)]'
                          }`}
                        >
                          {ABOUT_ALBUM_CATEGORY_LABELS[cat]}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="mt-4 flex touch-pan-x snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:pb-0 lg:grid-cols-4">
                {filteredAlbumPhotos.map((photo, index) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setLightboxIndex(index)}
                    aria-label={photo.caption.trim() || `${ABOUT_ALBUM_CATEGORY_LABELS[photo.category]} — Xem ảnh lớn`}
                    className="group w-[72vw] max-w-[280px] shrink-0 snap-start overflow-hidden rounded-2xl border border-[var(--public-border,#E0E5EA)] bg-[var(--public-page-bg,#F2F6F9)] text-left transition-colors hover:border-[var(--public-primary,#13233B)] sm:w-auto sm:max-w-none"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--public-soft-surface,#E9EDF3)]">
                      <img
                        src={photo.url}
                        alt={photo.caption.trim() || ABOUT_ALBUM_CATEGORY_LABELS[photo.category]}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    </div>
                    <div className="bg-white p-3">
                      <div className="text-[11px] font-semibold text-[var(--public-primary,#13233B)]">
                        {ABOUT_ALBUM_CATEGORY_LABELS[photo.category]}
                      </div>
                      {photo.caption.trim() && (
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--public-secondary-text,#697786)] sm:text-sm">
                          {photo.caption}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* D. Quy trình mua xe */}
          {about.processEnabled && about.processSteps.length > 0 && (
            <section aria-labelledby="about-process-heading" className="space-y-6 sm:space-y-7">
              <h2
                id="about-process-heading"
                className="text-center text-xl font-bold tracking-tight text-[var(--public-primary,#13233B)] sm:text-2xl"
              >
                {about.processTitle}
              </h2>
              <ol
                data-testid="about-process-steps"
                className="grid grid-cols-2 gap-x-4 gap-y-6 lg:flex lg:items-start lg:justify-between lg:gap-1"
              >
                {about.processSteps.map((step, index) => {
                  const isLastOddMobile =
                    about.processSteps.length % 2 === 1 && index === about.processSteps.length - 1
                  return (
                    <Fragment key={step.id}>
                      <li
                        data-testid={`about-process-step-${index + 1}`}
                        className={`flex min-w-0 flex-col items-center text-center lg:flex-1 lg:px-1.5 ${
                          isLastOddMobile
                            ? 'col-span-2 mx-auto w-full max-w-[56%] sm:max-w-[46%] lg:col-span-1 lg:mx-0 lg:max-w-none'
                            : ''
                        }`}
                      >
                        <div className="flex items-center justify-center">
                          {renderProcessStepIcon(step.id, index)}
                        </div>
                        <h3 className="mt-3 text-sm font-bold leading-snug text-[var(--public-primary,#13233B)] sm:mt-4 sm:text-base">
                          {step.title}
                        </h3>
                        {step.description.trim() && (
                          <p className="mt-1.5 text-xs leading-relaxed text-[var(--public-secondary-text,#697786)] sm:text-sm">
                            {step.description}
                          </p>
                        )}
                      </li>
                      {index < about.processSteps.length - 1 && (
                        <li
                          aria-hidden="true"
                          className="hidden shrink-0 items-center justify-center pt-[24px] lg:flex"
                        >
                          <CircleArrowRight
                            data-testid="about-process-arrow"
                            className="h-5 w-5 text-[var(--public-primary,#13233B)]/75"
                            strokeWidth={1.6}
                          />
                        </li>
                      )}
                    </Fragment>
                  )
                })}
              </ol>
            </section>
          )}

          {/* E. Hệ thống văn phòng */}
          {showOffices && (
            <section
              id="about-offices"
              aria-labelledby="about-offices-heading"
              className="space-y-5 sm:space-y-6"
            >
              <h2
                id="about-offices-heading"
                className="text-center text-xl font-bold tracking-tight text-[var(--public-primary,#13233B)] sm:text-2xl"
              >
                {about.officesTitle}
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {officeCards.map((office) => (
                  <article
                    key={office.slot}
                    className="flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--public-border,#E0E5EA)] bg-white"
                  >
                    {office.imageUrl.trim() && (
                      <div className="aspect-[16/9] w-full overflow-hidden bg-[var(--public-soft-surface,#E9EDF3)]">
                        <img
                          src={office.imageUrl}
                          alt={office.officeName}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <div className="flex flex-1 flex-col p-5">
                      <h3 className="text-lg font-bold text-[var(--public-primary,#13233B)]">{office.officeName}</h3>

                      <div className="mt-3 space-y-2 text-sm text-[var(--public-secondary-text,#697786)]">
                        {office.address && (
                          <div className="flex items-start gap-2">
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--public-primary,#13233B)]" />
                            <span>{office.address}</span>
                          </div>
                        )}
                        {office.hours.trim() && (
                          <div className="flex items-start gap-2">
                            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--public-primary,#13233B)]" />
                            <span>{office.hours}</span>
                          </div>
                        )}
                      </div>

                      <div className="mt-5 flex flex-wrap gap-2.5 pt-1">
                        {s.phoneRaw && (
                          <a
                            href={`tel:${s.phoneRaw}`}
                            onClick={() =>
                              trackPublicEvent('contact_hotline', { isPreview, siteAttributionToken })
                            }
                            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--public-primary,#13233B)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--public-primary-hover,#1b3152)]"
                          >
                            <Phone className="h-4 w-4" />
                            {s.phoneDisplay || 'Gọi ngay'}
                          </a>
                        )}
                        {office.mapUrl.trim() && (
                          <a
                            href={office.mapUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--public-border-strong,#C9D7E1)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--public-primary,#13233B)] transition-colors hover:border-[var(--public-primary,#13233B)] hover:bg-[var(--public-page-bg,#F2F6F9)]"
                          >
                            <Navigation className="h-4 w-4" />
                            Chỉ đường
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* F. Chính sách mua bán và bảo hành — Chỉ hiển thị các mục đã nhập nội dung và bật công khai */}
          {about.policiesEnabled && publishedPolicies.length > 0 && (
            <section
              aria-labelledby="about-policies-heading"
              className="rounded-2xl border border-[var(--public-border,#E0E5EA)] bg-white p-5 sm:p-7"
            >
              <h2
                id="about-policies-heading"
                className="text-center text-xl font-bold tracking-tight text-[var(--public-primary,#13233B)] sm:text-2xl"
              >
                {about.policiesTitle}
              </h2>
              <div className="mt-4 divide-y divide-[var(--public-border,#E0E5EA)] rounded-2xl border border-[var(--public-border,#E0E5EA)]">
                {publishedPolicies.map((policy) => {
                  const isOpen = Boolean(openPolicyIds[policy.id])
                  return (
                    <div key={policy.id}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={`about-policy-panel-${policy.id}`}
                        onClick={() => togglePolicy(policy.id)}
                        className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-sm font-semibold text-[var(--public-primary,#13233B)] transition-colors hover:bg-[var(--public-page-bg,#F2F6F9)] sm:px-5 sm:text-base"
                      >
                        <span>{policy.title}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[var(--public-secondary-text,#697786)] transition-transform duration-200 ${
                            isOpen ? 'rotate-180 text-[var(--public-primary,#13233B)]' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div
                          id={`about-policy-panel-${policy.id}`}
                          className="border-t border-[var(--public-border,#E0E5EA)] bg-[var(--public-page-bg,#F2F6F9)]/60 px-4 py-3.5 text-sm leading-relaxed text-[var(--public-secondary-text,#697786)] whitespace-pre-line sm:px-5"
                        >
                          {policy.content}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* G. Kêu gọi hành động cuối trang */}
          {about.ctaEnabled && (
            <section
              aria-labelledby="about-cta-heading"
              className="rounded-2xl bg-[var(--public-primary,#13233B)] px-5 py-7 text-center text-white sm:px-8 sm:py-10"
            >
              <h2 id="about-cta-heading" className="text-xl font-bold sm:text-2xl">
                {about.ctaTitle}
              </h2>
              {about.ctaSubtitle.trim() && (
                <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-200 sm:text-base">
                  {about.ctaSubtitle}
                </p>
              )}
              <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row sm:gap-3">
                <Link
                  to={homeTo}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[var(--public-primary,#13233B)] transition-colors hover:bg-[var(--public-page-bg,#F2F6F9)]"
                >
                  Xem danh sách xe
                  <ArrowRight className="h-4 w-4" />
                </Link>
                {onOpenCarRequest && (
                  <button
                    type="button"
                    onClick={onOpenCarRequest}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/20"
                  >
                    <Search className="h-4 w-4" />
                    Tìm xe theo yêu cầu
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      </main>

      {lightboxIndex !== null && lightboxImages.length > 0 && (
        <Lightbox
          images={lightboxImages}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onIndexChange={setLightboxIndex}
        />
      )}
    </div>
  )
}
