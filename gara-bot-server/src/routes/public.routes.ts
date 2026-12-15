import { Router } from 'express';
import {
  getPublicVehicles,
  getPublicVehicleById,
  getAllPublicImages,
  getPublicVehicleImages,
  getPublicSettings,
  getPublicOptionDefs,
} from '../controllers/public.controller.js';
import { postPublicVehicleRequest } from '../controllers/publicVehicleRequests.controller.js';
import {
  publicBranding,
  requirePublicSite,
  rejectPreviewCredentials,
  resolveVehicleRequestSite,
  signSiteAttributionToken,
} from '../middleware/white-label.middleware.js';

const router = Router();

// Các endpoint công khai phục vụ Public Web (không yêu cầu JWT token)
router.get('/vehicles', getPublicVehicles);
router.get('/vehicles/:id', getPublicVehicleById);
router.get('/images', getAllPublicImages);
router.get('/vehicles/:id/images', getPublicVehicleImages);
router.get('/settings', getPublicSettings);
router.get('/options', getPublicOptionDefs);
router.get('/branding', requirePublicSite, (req, res) => {
  const site = req.whiteLabelSite!;
  return res.json({
    ok: true,
    data: {
      id: site.id,
      brand_key: site.brand_key,
      origin: site.origin,
      name: site.name,
      enabled: site.enabled,
      branding: publicBranding(site.branding),
      carRequestEnabled: true,
      siteAttributionToken: signSiteAttributionToken(site),
    },
  });
});
router.post('/vehicle-requests', rejectPreviewCredentials, resolveVehicleRequestSite, postPublicVehicleRequest);

export default router;
