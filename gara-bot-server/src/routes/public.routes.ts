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
import { publicBranding, requirePublicSite, rejectPreviewCredentials, requireLegacyVehicleRequestOrigin } from '../middleware/white-label.middleware.js';

const router = Router();

// Các endpoint công khai phục vụ Public Web (không yêu cầu JWT token)
router.get('/vehicles', getPublicVehicles);
router.get('/vehicles/:id', getPublicVehicleById);
router.get('/images', getAllPublicImages);
router.get('/vehicles/:id/images', getPublicVehicleImages);
router.get('/settings', getPublicSettings);
router.get('/options', getPublicOptionDefs);
router.get('/branding', requirePublicSite, (req, res) => res.json({ ok: true, data: { ...req.whiteLabelSite, branding: publicBranding(req.whiteLabelSite?.branding) } }));
router.post('/vehicle-requests', rejectPreviewCredentials, requireLegacyVehicleRequestOrigin, postPublicVehicleRequest);

export default router;
