import { Router } from 'express';
import { authenticateJwt } from '../middleware/auth.middleware.js';
import { requireAdmin } from '../middleware/rbac.middleware.js';
import { getStorageUsageReport } from '../controllers/storageUsage.controller.js';

const router = Router();

router.use(authenticateJwt, requireAdmin);
router.get('/', getStorageUsageReport);

export default router;
