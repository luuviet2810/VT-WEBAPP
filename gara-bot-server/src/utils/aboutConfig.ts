import { z } from 'zod';

const ABOUT_ASSET_PATH_RE =
  /^\/api\/branding-assets\/(?:site-[1-9]\d{0,17}|draft)\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:png|jpg|webp)$/;

function isSafeBannerImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (ABOUT_ASSET_PATH_RE.test(trimmed)) return true;
  try {
    const url = new URL(trimmed);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password;
  } catch {
    return false;
  }
}

export const MAX_ABOUT_ALBUM_PHOTOS = 20;

const safeText = (max: number) =>
  z
    .string()
    .max(max)
    .refine((v) => !/<\s*script\b|javascript:/i.test(v), {
      message: 'Nội dung không được chứa mã thực thi không an toàn.',
    });

const safeImageField = z
  .string()
  .max(2048)
  .refine((v) => v.trim() === '' || isSafeBannerImageUrl(v.trim()), {
    message: 'Đường dẫn ảnh không hợp lệ.',
  });

const safeWebLinkField = z
  .string()
  .max(2048)
  .refine((v) => {
    const trimmed = v.trim();
    if (!trimmed) return true;
    try {
      const url = new URL(trimmed);
      return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password;
    } catch {
      return false;
    }
  }, { message: 'Liên kết URL không hợp lệ.' });

export const aboutPageConfigSchema = z
  .object({
    enabled: z.boolean(),
    menuLabel: safeText(60),
    seoTitle: safeText(160),
    seoDescription: safeText(400),
    seoImageUrl: safeImageField,

    heroEnabled: z.boolean(),
    heroTitle: safeText(180),
    heroBody: safeText(4000),
    heroImageUrl: safeImageField,

    whyEnabled: z.boolean(),
    whyTitle: safeText(120),
    whyItems: z
      .array(
        z
          .object({
            id: safeText(64),
            icon: z.enum(['car', 'shield-check', 'wallet', 'file-check', 'search', 'headphones']),
            title: safeText(120),
            description: safeText(400),
            enabled: z.boolean(),
          })
          .strict(),
      )
      .max(12),

    albumEnabled: z.boolean(),
    albumTitle: safeText(120),
    albumPhotos: z
      .array(
        z
          .object({
            id: safeText(64),
            url: z.string().trim().min(1).max(2048).refine(isSafeBannerImageUrl, { message: 'Đường dẫn ảnh album không hợp lệ.' }),
            caption: safeText(200),
            category: z.enum(['office', 'lot', 'inspection', 'handover']),
          })
          .strict(),
      )
      .max(MAX_ABOUT_ALBUM_PHOTOS),

    processEnabled: z.boolean(),
    processTitle: safeText(120),
    processSteps: z
      .array(
        z
          .object({
            id: safeText(64),
            title: safeText(120),
            description: safeText(400),
          })
          .strict(),
      )
      .max(10),

    officesEnabled: z.boolean(),
    officesTitle: safeText(120),
    officeExtras: z
      .array(
        z
          .object({
            slotIndex: z.number().int().min(0).max(5),
            officeName: safeText(120),
            imageUrl: safeImageField,
            hours: safeText(120),
            mapUrl: safeWebLinkField,
            enabled: z.boolean(),
          })
          .strict(),
      )
      .max(6),

    policiesEnabled: z.boolean(),
    policiesTitle: safeText(120),
    policies: z
      .array(
        z
          .object({
            id: safeText(64),
            title: safeText(160),
            content: safeText(3000),
            enabled: z.boolean(),
          })
          .strict(),
      )
      .max(12),

    ctaEnabled: z.boolean(),
    ctaTitle: safeText(180),
    ctaSubtitle: safeText(400),
  })
  .strict();

export type ServerAboutPageConfig = z.infer<typeof aboutPageConfigSchema>;

/**
 * Strip disabled / unpublished sections and draft policies before serving `/api/public/settings`.
 */
export function sanitizePublicAboutConfig(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const src = raw as Record<string, unknown>;
  if (src.enabled === false) {
    return { enabled: false, menuLabel: typeof src.menuLabel === 'string' ? src.menuLabel : 'Về VT AUTO' };
  }

  const parsed = aboutPageConfigSchema.safeParse(src);
  if (!parsed.success) {
    return {};
  }
  const c = parsed.data;
  return {
    ...c,
    heroImageUrl: c.heroEnabled ? c.heroImageUrl : '',
    heroBody: c.heroEnabled ? c.heroBody : '',
    whyItems: c.whyEnabled ? c.whyItems.filter((item) => item.enabled) : [],
    albumPhotos: c.albumEnabled ? c.albumPhotos : [],
    processSteps: c.processEnabled ? c.processSteps : [],
    officeExtras: c.officesEnabled ? c.officeExtras.filter((item) => item.enabled) : [],
    // Only expose policies explicitly enabled AND having real Admin-authored content
    policies: c.policiesEnabled
      ? c.policies.filter((item) => item.enabled && item.content.trim().length > 0)
      : [],
  };
}
