import { Router } from 'express';
import {
  exportBusinessAnalyticsCsv,
  getBusinessAnalyticsDashboard,
  getMlStatus,
  getQueueWaitAccuracy,
} from '../controllers/analytics.controller';
import { authenticate } from '../middleware/authenticate';
import { authorizeBusinessAccess } from '../middleware/authorizeBusiness';
import { authorizeQueueAccess } from '../middleware/authorizeQueue';
import { authorizeRoles } from '../middleware/authorizeRole';
import { validateRequest } from '../middleware/validate';
import { businessIdParamSchema } from '../validations/business.validation';
import { queueIdParamSchema } from '../validations/queue.validation';

const router = Router();

router.get('/ml-status', authenticate, authorizeRoles('ADMIN', 'STAFF'), getMlStatus);

router.get(
  '/queues/:queueId/wait-accuracy',
  authenticate,
  authorizeRoles('ADMIN'),
  validateRequest({ params: queueIdParamSchema }),
  authorizeQueueAccess({ requireAdmin: true }),
  getQueueWaitAccuracy
);

router.get(
  '/businesses/:businessId/dashboard',
  authenticate,
  authorizeRoles('ADMIN'),
  validateRequest({ params: businessIdParamSchema }),
  authorizeBusinessAccess({ requireOwner: true }),
  getBusinessAnalyticsDashboard
);

router.get(
  '/businesses/:businessId/export.csv',
  authenticate,
  authorizeRoles('ADMIN'),
  validateRequest({ params: businessIdParamSchema }),
  authorizeBusinessAccess({ requireOwner: true }),
  exportBusinessAnalyticsCsv
);

export default router;
