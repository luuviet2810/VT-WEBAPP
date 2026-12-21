import { Router } from 'express';
import {
  getPublicVehicles,
  getPublicUpcomingVehicles,
  getPublicVehicleById,
  getAllPublicImages,
  getPublicVehicleImages,
  getPublicSettings,
  getPublicOptionDefs,
} from '../controllers/public.controller.js';
import { postPublicVehicleRequest } from '../controllers/publicVehicleRequests.controller.js';
import { postPublicAnalyticsEvent } from '../controllers/analytics.controller.js';
import {
  canonicalOrigin,
  publicBranding,
  requirePublicSite,
  rejectPreviewCredentials,
  resolveVehicleRequestSite,
  signSiteAttributionToken,
} from '../middleware/white-label.middleware.js';
import { resolveSiteUiVersion } from '../utils/uiVersionRegistry.js';

const router = Router();

// Các endpoint công khai phục vụ Public Web (không yêu cầu JWT token)
router.get('/vehicles', getPublicVehicles);
router.get('/upcoming-vehicles', getPublicUpcomingVehicles);
router.get('/vehicles/:id', getPublicVehicleById);
router.get('/images', getAllPublicImages);
router.get('/vehicles/:id/images', getPublicVehicleImages);
router.get('/settings', getPublicSettings);
router.get('/options', getPublicOptionDefs);
router.get('/branding', requirePublicSite, (req, res) => {
  const site = req.whiteLabelSite!;
  const requestOrigin = canonicalOrigin(req.get('Origin') ?? req.query?.origin) || site.origin;
  const resolvedUi = resolveSiteUiVersion(site.ui_version, site.brand_key, false, Boolean(site.auto_update_ui));
  return res.json({
    ok: true,
    data: {
      id: site.id,
      brand_key: site.brand_key,
      origin: requestOrigin,
      name: site.name,
      enabled: site.enabled,
      uiVersion: resolvedUi.id,
      uiFamily: resolvedUi.family,
      autoUpdateUi: Boolean(site.auto_update_ui),
      branding: publicBranding(site.branding),
      carRequestEnabled: true,
      siteAttributionToken: signSiteAttributionToken({ ...site, origin: requestOrigin }),
    },
  });
});
router.post('/vehicle-requests', rejectPreviewCredentials, resolveVehicleRequestSite, postPublicVehicleRequest);
router.post('/analytics/event', rejectPreviewCredentials, postPublicAnalyticsEvent);

export default router;
