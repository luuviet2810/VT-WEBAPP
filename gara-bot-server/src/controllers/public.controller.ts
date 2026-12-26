import { Request, Response } from 'express';
import { query } from '../database/index.js';
import { generatePresignedDownloadUrl, isR2Configured } from '../storage/r2.service.js';
import { resolveSiteUiVersion } from '../utils/uiVersionRegistry.js';
import { sanitizePublicAboutConfig } from '../utils/aboutConfig.js';

function isThumbnailRow(r: any): boolean {
  const p = String(r.path || r.url || '');
  return p.includes('_thumb_') || p.includes('/thumb_') || p.startsWith('thumb_');
}

// Only expose a normalized model and the last four plate digits, never the plate itself.
export function buildPublicVehicleSlugIndex(rows: { id: string; model: string | null; plate_suffix: string | null }[]) {
  const groups = new Map<string, { id: string; slug: string }[]>();
  for (const row of rows) {
    const model = String(row.model ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/g, '');
    const suffix = String(row.plate_suffix ?? '');
    if (!model || !/^\d{4}$/.test(suffix)) continue;
    const slug = `${model}.${suffix}`;
    const key = slug.toLowerCase();
    const group = groups.get(key) ?? [];
    group.push({ id: row.id, slug });
    groups.set(key, group);
  }
  const byId = new Map<string, string>();
  const bySlug = new Map<string, string>();
  for (const [key, group] of groups) {
    if (group.length !== 1) continue; // No ambiguous short URL, even if the other car is sold.
    byId.set(group[0].id, group[0].slug);
    bySlug.set(key, group[0].id);
  }
  return { byId, bySlug };
}

const PUBLIC_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PUBLIC_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.\d{4}$/i;

export function createPublicVehicleHandlers(dbQuery: typeof query = query) {
  async function loadSlugIndex() {
    // Include historical/hidden vehicles in collision checks, but never return their data.
    const result = await dbQuery(
      `SELECT id, model, RIGHT(TRIM(plate), 4) AS plate_suffix FROM vehicles`
    );
    return buildPublicVehicleSlugIndex(result.rows);
  }

  /**
   * GET /api/public/vehicles
   * Lấy danh sách xe hiển thị trên Public Web từ view an toàn `public_vehicles`.
   * Thứ tự: public_sort_order ASC NULLS LAST, updated_at DESC.
   */
  async function getPublicVehicles(req: Request, res: Response) {
    try {
      const result = await dbQuery(
        `SELECT id, model, brand, year, fuel_type, mileage, color, sell_price, options, public_sort_order, is_coming_soon, updated_at 
         FROM public_vehicles 
         ORDER BY public_sort_order ASC NULLS LAST, updated_at DESC`
      );

      const { byId } = await loadSlugIndex();
      const data = result.rows.map((r) => ({
        id: r.id,
        publicSlug: byId.get(r.id) ?? null,
        model: r.model || '',
        brand: r.brand ?? null,
        year: r.year ? Number(r.year) : null,
        fuelType: r.fuel_type ?? null,
        mileage: r.mileage ?? null,
        color: r.color ?? null,
        // BẢO MẬT: Xe Sắp về (is_coming_soon = true) TUYỆT ĐỐI không trả giá nội bộ
        sellPrice: !r.is_coming_soon && r.sell_price != null && Number(r.sell_price) > 0 ? Number(r.sell_price) : null,
        options: r.options ?? null,
        publicSortOrder: r.public_sort_order != null ? Number(r.public_sort_order) : null,
        isPublic: true,
        isComingSoon: Boolean(r.is_coming_soon),
        updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : '',
      }));

      return res.status(200).json({
        ok: true,
        data,
      });
    } catch (err: any) {
      console.error('[Public Controller] getPublicVehicles error:', err);
      return res.status(500).json({
        ok: false,
        error: 'internal_error',
        message: 'Không thể tải danh sách xe công khai',
      });
    }
  }

  /**
   * GET /api/public/upcoming-vehicles
   * Lấy danh sách xe sắp về (status = 'available' AND is_public = false),
   * chỉ trả về các trường công khai đã làm sạch + ảnh đại diện nhóm 'website' (nếu có).
   */
  async function getPublicUpcomingVehicles(req: Request, res: Response) {
    try {
      const result = await dbQuery(
        `SELECT id, model, brand, year, fuel_type, mileage, color, options, public_sort_order, updated_at
         FROM vehicles
         WHERE status = 'available'
           AND COALESCE(is_public, false) = false
         ORDER BY public_sort_order ASC NULLS LAST, updated_at DESC`
      );

      const coverByVehicle = new Map<string, Awaited<ReturnType<typeof signPublicImage>>>();
      if (result.rows.length > 0) {
        const vehicleIds = result.rows.map((r) => r.id);
        const imgResult = await dbQuery(
          `SELECT id, vehicle_id, url, thumbnail, sort_order
           FROM vehicle_images
           WHERE vehicle_id = ANY($1)
             AND category = 'website'
           ORDER BY vehicle_id, sort_order ASC, id ASC`,
          [vehicleIds]
        );
        const firstRowByVehicle = new Map<string, any>();
        for (const imgRow of imgResult.rows) {
          if (isThumbnailRow(imgRow)) continue;
          if (!firstRowByVehicle.has(imgRow.vehicle_id)) {
            firstRowByVehicle.set(imgRow.vehicle_id, imgRow);
          }
        }
        const signedCovers = await Promise.all(
          Array.from(firstRowByVehicle.entries()).map(async ([vid, row]) => [vid, await signPublicImage(row)] as const)
        );
        for (const [vid, signed] of signedCovers) {
          coverByVehicle.set(vid, signed);
        }
      }

      const data = result.rows.map((r) => ({
        id: r.id,
        model: r.model || '',
        brand: r.brand ?? null,
        year: r.year ? Number(r.year) : null,
        fuelType: r.fuel_type ?? null,
        mileage: r.mileage ?? null,
        color: r.color ?? null,
        // BẢO MẬT: Xe sắp về chưa bật Public (is_public = false) KHÔNG BAO GIỜ trả giá bán thực tế
        sellPrice: null,
        options: r.options ?? null,
        publicSortOrder: r.public_sort_order != null ? Number(r.public_sort_order) : null,
        isPublic: false,
        isComingSoon: true,
        cover: coverByVehicle.get(r.id) ?? null,
        updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : '',
      }));

      return res.status(200).json({
        ok: true,
        data,
      });
    } catch (err: any) {
      console.error('[Public Controller] getPublicUpcomingVehicles error:', err);
      return res.status(500).json({
        ok: false,
        error: 'internal_error',
        message: 'Không thể tải danh sách xe sắp về',
      });
    }
  }

  /**
   * GET /api/public/vehicles/:id
   * Lấy thông tin 1 xe công khai theo UUID hoặc slug không trùng.
   */
  async function getPublicVehicleById(req: Request, res: Response) {
    try {
      const reference = String(req.params.id ?? '');
      const { byId, bySlug } = await loadSlugIndex();
      const id = PUBLIC_UUID_RE.test(reference)
        ? reference
        : PUBLIC_SLUG_RE.test(reference) && reference.length <= 85
          ? bySlug.get(reference.toLowerCase())
          : undefined;
      if (!id) {
        return res.status(404).json({ ok: false, error: 'not_found', message: 'Không tìm thấy xe công khai' });
      }
      const result = await dbQuery(
        `SELECT id, model, brand, year, fuel_type, mileage, color, sell_price, options, public_sort_order, is_coming_soon, updated_at 
         FROM public_vehicles 
         WHERE id = $1`,
        [id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          ok: false,
          error: 'not_found',
          message: 'Không tìm thấy xe công khai',
        });
      }

      const r = result.rows[0];
      const data = {
        id: r.id,
        publicSlug: byId.get(r.id) ?? null,
        model: r.model || '',
        brand: r.brand ?? null,
        year: r.year ? Number(r.year) : null,
        fuelType: r.fuel_type ?? null,
        mileage: r.mileage ?? null,
        color: r.color ?? null,
        // BẢO MẬT: Xe Sắp về (is_coming_soon = true) TUYỆT ĐỐI không trả giá nội bộ
        sellPrice: !r.is_coming_soon && r.sell_price != null && Number(r.sell_price) > 0 ? Number(r.sell_price) : null,
        options: r.options ?? null,
        publicSortOrder: r.public_sort_order != null ? Number(r.public_sort_order) : null,
        isPublic: true,
        isComingSoon: Boolean(r.is_coming_soon),
        updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : '',
      };

      return res.status(200).json({
        ok: true,
        data,
      });
    } catch (err: any) {
      console.error('[Public Controller] getPublicVehicleById error:', err);
      return res.status(500).json({
        ok: false,
        error: 'internal_error',
        message: 'Không thể tải thông tin xe',
      });
    }
  }

  return { getPublicVehicles, getPublicUpcomingVehicles, getPublicVehicleById };
}

const defaultVehicleHandlers = createPublicVehicleHandlers();
export const getPublicVehicles = defaultVehicleHandlers.getPublicVehicles;
export const getPublicUpcomingVehicles = defaultVehicleHandlers.getPublicUpcomingVehicles;
export const getPublicVehicleById = defaultVehicleHandlers.getPublicVehicleById;

async function signPublicImage(r: any) {
  let downloadUrl = r.url;
  const isLegacySupabase = typeof r.url === 'string' && r.url.includes('.supabase.co');
  const isHttpUrl = typeof r.url === 'string' && (r.url.startsWith('http://') || r.url.startsWith('https://'));

  // Nếu là ảnh R2 (dạng Object Key vehicles/...), tạo Presigned GET URL
  if (isR2Configured() && !isLegacySupabase && !isHttpUrl && r.url) {
    try {
      const presigned = await generatePresignedDownloadUrl('images', r.url);
      downloadUrl = presigned.url;
    } catch (err: any) {
      console.warn('[Public Controller] Failed to sign downloadUrl:', err.message);
    }
  }

  // Xử lý Thumbnail
  let thumbnailUrl = r.thumbnail;
  if (thumbnailUrl && isR2Configured()) {
    const isThumbHttp = thumbnailUrl.startsWith('http://') || thumbnailUrl.startsWith('https://');
    if (!isThumbHttp) {
      try {
        const presignedThumb = await generatePresignedDownloadUrl('images', thumbnailUrl);
        thumbnailUrl = presignedThumb.url;
      } catch (err: any) {
        console.warn('[Public Controller] Failed to sign thumbnailUrl:', err.message);
        thumbnailUrl = null;
      }
    }
  }

  const finalThumbnail = thumbnailUrl || downloadUrl;

  return {
    id: r.id,
    vehicleId: r.vehicle_id,
    url: downloadUrl,
    thumbnail: finalThumbnail,
    sortOrder: Number(r.sort_order ?? 0),
  };
}

/**
 * GET /api/public/images
 * Lấy toàn bộ ảnh category 'website' của mọi xe public.
 */
export async function getAllPublicImages(req: Request, res: Response) {
  try {
    const result = await query(
      `SELECT id, vehicle_id, url, thumbnail, sort_order 
       FROM public_vehicle_images 
       ORDER BY sort_order ASC, id ASC`
    );

    // Lọc bỏ record thumbnail riêng biệt (nếu có)
    const validRows = result.rows.filter((r) => !isThumbnailRow(r));

    const data = await Promise.all(validRows.map(signPublicImage));

    return res.status(200).json({
      ok: true,
      data,
    });
  } catch (err: any) {
    console.error('[Public Controller] getAllPublicImages error:', err);
    return res.status(500).json({
      ok: false,
      error: 'internal_error',
      message: 'Không thể tải ảnh công khai',
    });
  }
}

/**
 * GET /api/public/vehicles/:id/images
 * Lấy danh sách ảnh công khai của 1 xe cụ thể.
 */
export async function getPublicVehicleImages(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const result = await query(
      `SELECT id, vehicle_id, url, thumbnail, sort_order 
       FROM public_vehicle_images 
       WHERE vehicle_id = $1 
       ORDER BY sort_order ASC, id ASC`,
      [id]
    );

    const validRows = result.rows.filter((r) => !isThumbnailRow(r));
    const data = await Promise.all(validRows.map(signPublicImage));

    return res.status(200).json({
      ok: true,
      data,
    });
  } catch (err: any) {
    console.error('[Public Controller] getPublicVehicleImages error:', err);
    return res.status(500).json({
      ok: false,
      error: 'internal_error',
      message: 'Không thể tải ảnh của xe',
    });
  }
}

/**
 * GET /api/public/settings
 * Lấy cấu hình liên hệ website công khai (không yêu cầu JWT token).
 */
export async function getPublicSettings(req: Request, res: Response) {
  try {
    const result = await query(`SELECT * FROM website_settings LIMIT 1`);
    const r = result.rows[0] || {};
    const carRequestEnabled = process.env.ENABLE_PUBLIC_CAR_REQUEST !== 'false';
    const siteCode = typeof r.site_code === 'string' && r.site_code.trim() ? r.site_code.trim().toLowerCase() : 'vtauto';
    const resolvedUi = resolveSiteUiVersion(r.ui_version, siteCode, true, Boolean(r.auto_update_ui));

    return res.status(200).json({
      ok: true,
      data: {
        ...r,
        site_code: siteCode,
        ui_version: resolvedUi.id,
        ui_family: resolvedUi.family,
        auto_update_ui: Boolean(r.auto_update_ui),
        about_config: sanitizePublicAboutConfig(r.about_config),
        carRequestEnabled,
      },
    });
  } catch (err: any) {
    console.error('[Public Controller] getPublicSettings error:', err);
    return res.status(500).json({
      ok: false,
      error: 'internal_error',
      message: 'Không thể tải cấu hình website',
    });
  }
}

/**
 * GET /api/public/options
 * Lấy danh mục tùy chọn xe công khai (không yêu cầu JWT token).
 */
export async function getPublicOptionDefs(req: Request, res: Response) {
  try {
    const result = await query(`SELECT * FROM vehicle_option_defs ORDER BY sort_order ASC, id ASC`);
    const data = result.rows.map((r) => ({
      id: r.id,
      groupKey: r.group_key,
      groupLabel: r.group_label,
      key: r.key,
      label: r.label,
      sortOrder: Number(r.sort_order ?? 0),
    }));

    return res.status(200).json({
      ok: true,
      data,
    });
  } catch (err: any) {
    console.error('[Public Controller] getPublicOptionDefs error:', err);
    return res.status(500).json({
      ok: false,
      error: 'internal_error',
      message: 'Không thể tải danh mục tùy chọn xe',
    });
  }
}

