import { Request, Response } from 'express';
import { query } from '../database/index.js';
import { isSafeBannerImageUrl, MAX_BANNER_IMAGES } from '../middleware/white-label.middleware.js';

export function createWebsiteSettingsHandlers(dbQuery: typeof query = query) {
  async function getWebsiteSettings(_req: Request, res: Response) {
    try {
      const result = await dbQuery(
        `SELECT * FROM website_settings WHERE id = 1 LIMIT 1`
      );

      if (result.rows.length === 0) {
        return res.status(200).json({
          ok: true,
          data: null,
        });
      }

      return res.status(200).json({
        ok: true,
        data: result.rows[0],
      });
    } catch (err: any) {
      console.error('[WebsiteSettings Controller] getWebsiteSettings error:', err);
      return res.status(500).json({
        ok: false,
        error: 'internal_error',
        message: 'Không thể tải cấu hình website',
      });
    }
  }

  async function updateWebsiteSettings(req: Request, res: Response) {
    try {
      const patch = req.body;
      const allowedKeys = [
        'site_name',
        'slogan',
        'logo_url',
        'logo_height',
        'office_address_1',
        'office_address_2',
        'phone_display',
        'phone_raw',
        'kakao_url',
        'zalo_url',
        'tiktok_url',
        'tiktok_display',
        'facebook_url',
        'messenger_url',
        'social_title',
        'social_description',
        'social_image_url',
        'favicon_url',
        'banner_enabled',
        'banner_images',
      ];

      const fields: string[] = [];
      const values: any[] = [];

      for (const key of allowedKeys) {
        if (patch[key] !== undefined) {
          if (key === 'banner_enabled') {
            if (typeof patch[key] !== 'boolean') {
              return res.status(400).json({
                ok: false,
                error: 'invalid_banner_enabled',
                message: 'Trạng thái bật/tắt banner không hợp lệ.',
              });
            }
            values.push(patch[key]);
            fields.push(`${key} = $${values.length}`);
            continue;
          }
          if (key === 'banner_images') {
            if (!Array.isArray(patch[key])) {
              return res.status(400).json({
                ok: false,
                error: 'invalid_banner_images',
                message: 'Danh sách ảnh banner phải là mảng hợp lệ.',
              });
            }
            if (patch[key].length > MAX_BANNER_IMAGES) {
              return res.status(400).json({
                ok: false,
                error: 'banner_limit_exceeded',
                message: `Tối đa ${MAX_BANNER_IMAGES} ảnh banner trang chủ.`,
              });
            }
            const sanitized: string[] = [];
            for (const item of patch[key]) {
              if (!isSafeBannerImageUrl(item)) {
                return res.status(400).json({
                  ok: false,
                  error: 'invalid_banner_images',
                  message: 'Đường dẫn ảnh banner không hợp lệ.',
                });
              }
              sanitized.push(item.trim());
            }
            values.push(JSON.stringify(sanitized));
            fields.push(`${key} = $${values.length}::jsonb`);
            continue;
          }
          values.push(patch[key]);
          fields.push(`${key} = $${values.length}`);
        }
      }

      if (fields.length === 0) {
        return res.status(400).json({
          ok: false,
          error: 'bad_request',
          message: 'Không có dữ liệu cập nhật',
        });
      }

      fields.push('updated_at = now()');

      const result = await dbQuery(
        `UPDATE website_settings SET ${fields.join(', ')} WHERE id = 1 RETURNING *`,
        values
      );

      return res.status(200).json({
        ok: true,
        data: result.rows[0] || null,
      });
    } catch (err: any) {
      console.error('[WebsiteSettings Controller] updateWebsiteSettings error:', err);
      return res.status(500).json({
        ok: false,
        error: 'internal_error',
        message: 'Không thể cập nhật cấu hình website',
      });
    }
  }

  return { getWebsiteSettings, updateWebsiteSettings };
}

const defaultHandlers = createWebsiteSettingsHandlers();
export const getWebsiteSettings = defaultHandlers.getWebsiteSettings;
export const updateWebsiteSettings = defaultHandlers.updateWebsiteSettings;
