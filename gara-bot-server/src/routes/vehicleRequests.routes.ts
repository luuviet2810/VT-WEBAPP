import { Router } from 'express';
import {
  deleteRequests,
  getRequestDetail,
  getRequestMatches,
  getStats,
  getStorageMetrics,
  listRequests,
  patchRequestAssign,
  patchRequestStatus,
  postRequestNote,
} from '../controllers/vehicleRequests.controller.js';
import { authenticateJwt } from '../middleware/auth.middleware.js';
import { requireAdmin } from '../middleware/rbac.middleware.js';

const router = Router();

// Phân quyền Phương án A: CHỈ Admin được phép truy cập CRM Khách hàng tìm xe.
// Staff gọi vào sẽ bị requireAdmin chặn 403 Forbidden; Public gọi sẽ bị authenticateJwt chặn 401.
router.use(authenticateJwt, requireAdmin);

router.post('/delete-batch', deleteRequests);
router.get('/stats', getStats);
router.get('/storage-metrics', getStorageMetrics);
router.get('/', listRequests);
router.get('/:id', getRequestDetail);
router.get('/:id/matches', getRequestMatches);
router.patch('/:id/status', patchRequestStatus);
router.patch('/:id/assign', patchRequestAssign);
router.post('/:id/notes', postRequestNote);

export default router;
