import { Request, Response } from 'express';
import { z } from 'zod';
import { query } from '../database/index.js';
import { isSafeBannerImageUrl, MAX_BANNER_IMAGES } from '../middleware/white-label.middleware.js';
import { computeUiVersionUpdate, resolveSiteUiVersion } from '../utils/uiVersionRegistry.js';
import { aboutPageConfigSchema } from '../utils/aboutConfig.js';

const uiVersionBodySchema = z
  .object({
    uiVersion: z.string().trim().min(1).max(49).optional(),
    uiCode: z.string().trim().min(2).max(80).optional(),
    autoUpdateUi: z.boolean().optional(),
    rollback: z.boolean().optional(),
  })
  .strict();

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

      const row = result.rows[0];
      return res.status(200).json({
        ok: true,
        data: {
          ...row,
          site_code: row.site_code || 'vtauto',
          ui_version: resolveSiteUiVersion(
            row.ui_version,
            row.site_code || 'vtauto',
            true,
            Boolean(row.auto_update_ui),
          ).id,
          auto_update_ui: Boolean(row.auto_update_ui),
        },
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

  async function updateWebsiteUiVersion(req: Request, res: Response) {
    const parsed = uiVersionBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: 'invalid_ui_version_payload',
        message: 'Dữ liệu cập nhật phiên bản giao diện không hợp lệ.',
      });
    }

    try {
      const currentRes = await dbQuery<{
        site_code?: string | null;
        ui_version?: string | null;
        previous_ui_version?: string | null;
        auto_update_ui?: boolean | null;
      }>(`SELECT site_code, ui_version, previous_ui_version, auto_update_ui FROM website_settings WHERE id = 1 LIMIT 1`);

      const current = currentRes.rows[0] || {};
      const siteCode = typeof current.site_code === 'string' && current.site_code.trim() ? current.site_code.trim().toLowerCase() : 'vtauto';
      const computed = computeUiVersionUpdate({
        currentVersion: current.ui_version,
        previousVersion: current.previous_ui_version,
        currentAutoUpdate: Boolean(current.auto_update_ui),
        siteCode,
        isPrimaryVtAuto: true,
        input: parsed.data,
      });

      if (!computed.ok) {
        return res.status(400).json({
          ok: false,
          error: computed.error,
          message: computed.message,
        });
      }

      const updated = await dbQuery(
        `UPDATE website_settings
         SET ui_version = $1,
             previous_ui_version = $2,
             auto_update_ui = $3,
             updated_at = now()
         WHERE id = 1
         RETURNING *`,
        [computed.nextUiVersion, computed.nextPreviousUiVersion, computed.nextAutoUpdateUi],
      );

      return res.status(200).json({
        ok: true,
        data: updated.rows[0] || null,
      });
    } catch (err: any) {
      console.error('[WebsiteSettings Controller] updateWebsiteUiVersion error:', err);
      return res.status(500).json({
        ok: false,
        error: 'internal_error',
        message: 'Không thể cập nhật phiên bản giao diện web chính',
      });
    }
  }

  async function updateWebsiteAboutConfig(req: Request, res: Response) {
    const parsed = aboutPageConfigSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: 'invalid_about_config',
        message: parsed.error.issues[0]?.message || 'Nội dung trang giới thiệu không hợp lệ.',
      });
    }

    try {
      const updated = await dbQuery(
        `UPDATE website_settings
         SET about_config = $1::jsonb,
             updated_at = now()
         WHERE id = 1
         RETURNING *`,
        [JSON.stringify(parsed.data)],
      );

      return res.status(200).json({
        ok: true,
        data: updated.rows[0] || null,
      });
    } catch (err: any) {
      console.error('[WebsiteSettings Controller] updateWebsiteAboutConfig error:', err);
      return res.status(500).json({
        ok: false,
        error: 'internal_error',
        message: 'Không thể lưu nội dung trang giới thiệu.',
      });
    }
  }

  return { getWebsiteSettings, updateWebsiteSettings, updateWebsiteUiVersion, updateWebsiteAboutConfig };
}

const defaultHandlers = createWebsiteSettingsHandlers();
export const getWebsiteSettings = defaultHandlers.getWebsiteSettings;
export const updateWebsiteSettings = defaultHandlers.updateWebsiteSettings;
export const updateWebsiteUiVersion = defaultHandlers.updateWebsiteUiVersion;
export const updateWebsiteAboutConfig = defaultHandlers.updateWebsiteAboutConfig;
