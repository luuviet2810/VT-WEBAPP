export type AboutAlbumCategory = 'office' | 'lot' | 'inspection' | 'handover'
export type AboutWhyIcon = 'car' | 'shield-check' | 'wallet' | 'file-check' | 'search' | 'headphones'

export const MAX_ABOUT_ALBUM_PHOTOS = 20

export const ABOUT_ALBUM_CATEGORY_LABELS: Record<AboutAlbumCategory, string> = {
  office: 'Văn phòng làm việc',
  lot: 'Bãi xe',
  inspection: 'Kiểm tra và chuẩn bị xe',
  handover: 'Bàn giao xe cho khách hàng',
}

export interface AboutAlbumPhoto {
  id: string
  url: string
  caption: string
  category: AboutAlbumCategory
}

export interface AboutWhyItem {
  id: string
  icon: AboutWhyIcon
  title: string
  description: string
  enabled: boolean
}

export interface AboutProcessStep {
  id: string
  title: string
  description: string
}

export interface AboutOfficeExtra {
  slotIndex: number
  officeName: string
  imageUrl: string
  hours: string
  mapUrl: string
  enabled: boolean
}

export interface AboutPolicyItem {
  id: string
  title: string
  content: string
  enabled: boolean
}

export interface AboutPageConfig {
  enabled: boolean
  menuLabel: string
  seoTitle: string
  seoDescription: string
  seoImageUrl: string

  heroEnabled: boolean
  heroTitle: string
  heroBody: string
  heroImageUrl: string

  whyEnabled: boolean
  whyTitle: string
  whyItems: AboutWhyItem[]

  albumEnabled: boolean
  albumTitle: string
  albumPhotos: AboutAlbumPhoto[]

  processEnabled: boolean
  processTitle: string
  processSteps: AboutProcessStep[]

  officesEnabled: boolean
  officesTitle: string
  officeExtras: AboutOfficeExtra[]

  policiesEnabled: boolean
  policiesTitle: string
  policies: AboutPolicyItem[]

  ctaEnabled: boolean
  ctaTitle: string
  ctaSubtitle: string
}

export const DEFAULT_VT_ABOUT_CONFIG: AboutPageConfig = {
  enabled: true,
  menuLabel: 'Về DXEHAN',
  seoTitle: 'Về DXEHAN — Xe cũ tại Hàn Quốc',
  seoDescription:
    'DXEHAN chuyên cung cấp xe ô tô đã qua sử dụng tại Hàn Quốc, hỗ trợ cộng đồng người Việt từ tư vấn chọn xe, kiểm tra xe, trả góp đến thủ tục sang tên.',
  seoImageUrl: '',

  heroEnabled: true,
  heroTitle: 'DXEHAN – Đồng hành cùng bạn trên mọi hành trình.',
  heroBody: [
    'DXEHAN chuyên cung cấp xe ô tô đã qua sử dụng tại Hàn Quốc, hướng đến cộng đồng người Việt Nam và người nước ngoài đang sinh sống, học tập và làm việc tại Hàn Quốc.',
    'Chúng tôi mong muốn giúp khách hàng lựa chọn được chiếc xe phù hợp với nhu cầu, ngân sách và điều kiện tài chính thông qua quy trình mua bán rõ ràng, thuận tiện và minh bạch.',
    'Từ tư vấn lựa chọn xe, kiểm tra tình trạng xe, hỗ trợ trả góp đến hoàn thiện thủ tục sang tên, DXEHAN luôn hướng đến việc mang lại trải nghiệm mua xe thuận tiện nhất cho khách hàng.',
  ].join('\n\n'),
  heroImageUrl: '',

  whyEnabled: true,
  whyTitle: 'Tại sao lựa chọn DXEHAN?',
  whyItems: [
    {
      id: 'why-1',
      icon: 'car',
      title: 'Nguồn xe đa dạng',
      description: 'Nhiều dòng xe, phân khúc và mức giá phù hợp với từng nhu cầu.',
      enabled: true,
    },
    {
      id: 'why-2',
      icon: 'shield-check',
      title: 'Kiểm tra tình trạng xe',
      description: 'Kiểm tra các chức năng và cung cấp thông tin tình trạng xe trước khi mua.',
      enabled: true,
    },
    {
      id: 'why-3',
      icon: 'wallet',
      title: 'Hỗ trợ mua xe trả góp',
      description: 'Tư vấn phương án tài chính phù hợp với hồ sơ khách hàng.',
      enabled: true,
    },
    {
      id: 'why-4',
      icon: 'file-check',
      title: 'Hỗ trợ thủ tục',
      description: 'Hướng dẫn bảo hiểm, đăng ký và sang tên xe tại Hàn Quốc.',
      enabled: true,
    },
    {
      id: 'why-5',
      icon: 'search',
      title: 'Tìm xe theo yêu cầu',
      description: 'Hỗ trợ tìm kiếm xe theo ngân sách, thương hiệu và nhu cầu sử dụng.',
      enabled: true,
    },
    {
      id: 'why-6',
      icon: 'headphones',
      title: 'Hỗ trợ sau mua xe',
      description: 'Tư vấn các vấn đề phát sinh trong phạm vi chính sách hỗ trợ và bảo hành.',
      enabled: true,
    },
  ],

  albumEnabled: true,
  albumTitle: 'Hình ảnh thực tế tại DXEHAN',
  albumPhotos: [],

  processEnabled: true,
  processTitle: 'Quy trình mua xe',
  processSteps: [
    {
      id: 'step-1',
      title: 'Lựa chọn xe',
      description: 'Xem danh sách xe đang có hoặc gửi yêu cầu tìm xe theo ngân sách và nhu cầu sử dụng.',
    },
    {
      id: 'step-2',
      title: 'Tư vấn và kiểm tra tình trạng xe',
      description: 'Xem ảnh thực tế, thông số kỹ thuật và kiểm tra các chức năng của xe trước khi quyết định.',
    },
    {
      id: 'step-3',
      title: 'Thanh toán hoặc đăng ký trả góp',
      description: 'Lựa chọn thanh toán trực tiếp hoặc được tư vấn hồ sơ trả góp phù hợp tại Hàn Quốc.',
    },
    {
      id: 'step-4',
      title: 'Hoàn thiện bảo hiểm và giấy tờ',
      description: 'Hướng dẫn thủ tục bảo hiểm, đăng ký và hoàn thiện sang tên chính chủ rõ ràng.',
    },
    {
      id: 'step-5',
      title: 'Bàn giao xe',
      description: 'Kiểm tra tổng thể lần cuối và bàn giao xe cùng đầy đủ giấy tờ liên quan.',
    },
  ],

  officesEnabled: true,
  officesTitle: 'Hệ thống văn phòng',
  officeExtras: [
    {
      slotIndex: 0,
      officeName: 'DXEHAN – Daejeon',
      imageUrl: '',
      hours: '',
      mapUrl: '',
      enabled: true,
    },
    {
      slotIndex: 1,
      officeName: 'DXEHAN – Suwon',
      imageUrl: '',
      hours: '',
      mapUrl: '',
      enabled: true,
    },
  ],

  policiesEnabled: true,
  policiesTitle: 'Chính sách mua bán và bảo hành',
  policies: [
    { id: 'pol-deposit', title: 'Chính sách đặt cọc', content: '', enabled: false },
    { id: 'pol-warranty', title: 'Chính sách bảo hành', content: '', enabled: false },
    { id: 'pol-after-sales', title: 'Phạm vi hỗ trợ sau bán hàng', content: '', enabled: false },
    { id: 'pol-exclusions', title: 'Các hạng mục không thuộc phạm vi bảo hành', content: '', enabled: false },
    { id: 'pol-installment', title: 'Điều kiện mua xe trả góp', content: '', enabled: false },
  ],

  ctaEnabled: true,
  ctaTitle: 'Bạn đang tìm một chiếc xe phù hợp tại Hàn Quốc?',
  ctaSubtitle: 'Xem các xe đang có sẵn tại bãi hoặc để lại nhu cầu để DXEHAN hỗ trợ tìm xe phù hợp cho bạn.',
}

function asObj(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function str(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val.trim() : fallback
}

function safeImageUrl(val: unknown, resolveAsset?: (raw: string) => string): string {
  const s = typeof val === 'string' ? val.trim() : ''
  if (!s) return ''
  if (/^\/api\/branding-assets\//.test(s)) {
    return resolveAsset ? resolveAsset(s) : s
  }
  try {
    const parsed = new URL(s)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : ''
  } catch {
    return ''
  }
}

function safeMapUrl(val: unknown): string {
  const s = typeof val === 'string' ? val.trim() : ''
  if (!s) return ''
  try {
    const parsed = new URL(s)
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password
      ? parsed.href
      : ''
  } catch {
    return ''
  }
}

export function normalizeAboutConfig(
  raw: unknown,
  resolveAsset?: (url: string) => string,
  defaultTemplate: AboutPageConfig = DEFAULT_VT_ABOUT_CONFIG,
): AboutPageConfig {
  const src = asObj(raw)
  const d = defaultTemplate

  const whyItems = Array.isArray(src.whyItems)
    ? src.whyItems
        .map((item, idx) => {
          const o = asObj(item)
          const title = str(o.title)
          if (!title) return null
          const iconRaw = str(o.icon) as AboutWhyIcon
          const icon: AboutWhyIcon = ['car', 'shield-check', 'wallet', 'file-check', 'search', 'headphones'].includes(iconRaw)
            ? iconRaw
            : 'car'
          return {
            id: str(o.id) || `why-${idx + 1}`,
            icon,
            title,
            description: str(o.description),
            enabled: o.enabled !== false,
          }
        })
        .filter((x): x is AboutWhyItem => Boolean(x))
    : d.whyItems

  const albumPhotos = Array.isArray(src.albumPhotos)
    ? src.albumPhotos
        .map((item, idx) => {
          const o = asObj(item)
          const url = safeImageUrl(o.url, resolveAsset)
          if (!url) return null
          const catRaw = str(o.category) as AboutAlbumCategory
          const category: AboutAlbumCategory = ['office', 'lot', 'inspection', 'handover'].includes(catRaw)
            ? catRaw
            : 'office'
          return {
            id: str(o.id) || `album-${idx + 1}`,
            url,
            caption: str(o.caption),
            category,
          }
        })
        .filter((x): x is AboutAlbumPhoto => Boolean(x))
        .slice(0, MAX_ABOUT_ALBUM_PHOTOS)
    : d.albumPhotos

  const processSteps = Array.isArray(src.processSteps)
    ? src.processSteps
        .map((item, idx) => {
          const o = asObj(item)
          const title = str(o.title)
          if (!title) return null
          return {
            id: str(o.id) || `step-${idx + 1}`,
            title,
            description: str(o.description),
          }
        })
        .filter((x): x is AboutProcessStep => Boolean(x))
    : d.processSteps

  const officeExtras = Array.isArray(src.officeExtras)
    ? src.officeExtras
        .map((item, idx) => {
          const o = asObj(item)
          const officeName = str(o.officeName)
          if (!officeName) return null
          return {
            slotIndex: typeof o.slotIndex === 'number' ? o.slotIndex : idx,
            officeName,
            imageUrl: safeImageUrl(o.imageUrl, resolveAsset),
            hours: str(o.hours),
            mapUrl: safeMapUrl(o.mapUrl),
            enabled: o.enabled !== false,
          }
        })
        .filter((x): x is AboutOfficeExtra => Boolean(x))
    : d.officeExtras

  const policies = Array.isArray(src.policies)
    ? src.policies
        .map((item, idx) => {
          const o = asObj(item)
          const title = str(o.title)
          if (!title) return null
          return {
            id: str(o.id) || `pol-${idx + 1}`,
            title,
            content: typeof o.content === 'string' ? o.content.trim() : '',
            enabled: o.enabled === true,
          }
        })
        .filter((x): x is AboutPolicyItem => Boolean(x))
    : d.policies

  return {
    enabled: src.enabled !== false,
    menuLabel: str(src.menuLabel) || d.menuLabel,
    seoTitle: str(src.seoTitle) || d.seoTitle,
    seoDescription: str(src.seoDescription) || d.seoDescription,
    seoImageUrl: safeImageUrl(src.seoImageUrl, resolveAsset),

    heroEnabled: src.heroEnabled !== false,
    heroTitle: str(src.heroTitle) || d.heroTitle,
    heroBody: typeof src.heroBody === 'string' && src.heroBody.trim() ? src.heroBody.trim() : d.heroBody,
    heroImageUrl: safeImageUrl(src.heroImageUrl, resolveAsset),

    whyEnabled: src.whyEnabled !== false,
    whyTitle: str(src.whyTitle) || d.whyTitle,
    whyItems,

    albumEnabled: src.albumEnabled !== false,
    albumTitle: str(src.albumTitle) || d.albumTitle,
    albumPhotos,

    processEnabled: src.processEnabled !== false,
    processTitle: str(src.processTitle) || d.processTitle,
    processSteps,

    officesEnabled: src.officesEnabled !== false,
    officesTitle: str(src.officesTitle) || d.officesTitle,
    officeExtras,

    policiesEnabled: src.policiesEnabled !== false,
    policiesTitle: str(src.policiesTitle) || d.policiesTitle,
    policies,

    ctaEnabled: src.ctaEnabled !== false,
    ctaTitle: str(src.ctaTitle) || d.ctaTitle,
    ctaSubtitle: typeof src.ctaSubtitle === 'string' && src.ctaSubtitle.trim() ? src.ctaSubtitle.trim() : d.ctaSubtitle,
  }
}

/** Primary-site fallback follows its configured brand while preserving the two office defaults. */
export function buildPrimaryDefaultAboutConfig(brandName: string): AboutPageConfig {
  const name = brandName.trim() || 'DXEHAN'
  const d = DEFAULT_VT_ABOUT_CONFIG
  const rename = (value: string) => value.replace(/DXEHAN/g, () => name)
  return {
    ...d,
    menuLabel: rename(d.menuLabel),
    seoTitle: rename(d.seoTitle),
    seoDescription: rename(d.seoDescription),
    heroTitle: rename(d.heroTitle),
    heroBody: rename(d.heroBody),
    whyTitle: rename(d.whyTitle),
    albumTitle: rename(d.albumTitle),
    officeExtras: d.officeExtras.map(office => ({ ...office, officeName: rename(office.officeName) })),
    ctaSubtitle: rename(d.ctaSubtitle),
  }
}

export function buildPartnerDefaultAboutConfig(brandName: string): AboutPageConfig {
  const name = brandName.trim() || 'Showroom'
  return {
    ...DEFAULT_VT_ABOUT_CONFIG,
    enabled: true,
    menuLabel: `Về ${name}`,
    seoTitle: `Về ${name} — Xe cũ tại Hàn Quốc`,
    seoDescription: `${name} chuyên cung cấp xe ô tô đã qua sử dụng tại Hàn Quốc, hỗ trợ tư vấn chọn xe, kiểm tra xe, trả góp đến thủ tục sang tên.`,
    heroTitle: `${name} – Đồng hành cùng bạn trên mọi hành trình.`,
    heroBody: [
      `${name} chuyên cung cấp xe ô tô đã qua sử dụng tại Hàn Quốc, hướng đến cộng đồng người Việt Nam và khách hàng đang sinh sống, học tập và làm việc tại Hàn Quốc.`,
      'Chúng tôi mong muốn giúp khách hàng lựa chọn được chiếc xe phù hợp với nhu cầu, ngân sách và điều kiện tài chính thông qua quy trình mua bán rõ ràng, thuận tiện và minh bạch.',
      `Từ tư vấn lựa chọn xe, kiểm tra tình trạng xe, hỗ trợ trả góp đến hoàn thiện thủ tục sang tên, ${name} luôn hướng đến việc mang lại trải nghiệm mua xe thuận tiện nhất cho khách hàng.`,
    ].join('\n\n'),
    whyTitle: `Tại sao lựa chọn ${name}?`,
    albumTitle: `Hình ảnh thực tế tại ${name}`,
    officesEnabled: true,
    officeExtras: [
      {
        slotIndex: 0,
        officeName: `${name} – Văn phòng 1`,
        imageUrl: '',
        hours: '',
        mapUrl: '',
        enabled: true,
      },
      {
        slotIndex: 1,
        officeName: `${name} – Văn phòng 2`,
        imageUrl: '',
        hours: '',
        mapUrl: '',
        enabled: true,
      },
    ],
    ctaSubtitle: `Xem các xe đang có sẵn tại bãi hoặc để lại nhu cầu để ${name} hỗ trợ tìm xe phù hợp cho bạn.`,
  }
}

export function withPublicPreviewSearch(pathname: string, currentSearch: string): string {
  if (!currentSearch) return pathname
  const src = new URLSearchParams(currentSearch)
  const kept = new URLSearchParams()
  for (const key of ['mode', 'primary', 'previewScope']) {
    const val = src.get(key)
    if (val) kept.set(key, val)
  }
  const qs = kept.toString()
  return qs ? `${pathname}?${qs}` : pathname
}
