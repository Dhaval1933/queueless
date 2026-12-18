import { Router } from 'express';
import {
  addStaffMember,
  assignStaffQueues,
  createBusiness,
  getBusinessDetails,
  listBusinessStaff,
  listMyBusinesses,
  listPublicBusinesses,
  removeStaffMember,
  updateBusiness,
  updateOperatingHours,
} from '../controllers/business.controller';
import { createQueue, listBusinessQueues } from '../controllers/queue.controller';
import { authenticate } from '../middleware/authenticate';
import { authorizeBusinessAccess } from '../middleware/authorizeBusiness';
import { authorizeRoles } from '../middleware/authorizeRole';
import { validateRequest } from '../middleware/validate';
import {
  addStaffSchema,
  assignStaffQueuesSchema,
  businessIdParamSchema,
  businessStaffParamSchema,
  createBusinessSchema,
  updateBusinessSchema,
  updateOperatingHoursSchema,
} from '../validations/business.validation';
import { createQueueSchema, listQueuesQuerySchema } from '../validations/queue.validation';

const router = Router();

// Public discovery & authenticated user business listing (/mine must precede /:businessId)
router.get('/', listPublicBusinesses);
router.get('/mine', authenticate, authorizeRoles('ADMIN', 'STAFF'), listMyBusinesses);
router.post(
  '/',
  authenticate,
  authorizeRoles('ADMIN'),
  validateRequest({ body: createBusinessSchema }),
  createBusiness
);

router.get(
  '/:businessId',
  validateRequest({ params: businessIdParamSchema }),
  getBusinessDetails
);
router.patch(
  '/:businessId',
  authenticate,
  authorizeRoles('ADMIN'),
  validateRequest({ params: businessIdParamSchema, body: updateBusinessSchema }),
  authorizeBusinessAccess({ requireOwner: true }),
  updateBusiness
);
router.put(
  '/:businessId/operating-hours',
  authenticate,
  authorizeRoles('ADMIN'),
  validateRequest({ params: businessIdParamSchema, body: updateOperatingHoursSchema }),
  authorizeBusinessAccess({ requireOwner: true }),
  updateOperatingHours
);

// Staff membership & queue assignment (owner Admin only)
router.get(
  '/:businessId/staff',
  authenticate,
  authorizeRoles('ADMIN'),
  validateRequest({ params: businessIdParamSchema }),
  authorizeBusinessAccess({ requireOwner: true }),
  listBusinessStaff
);
router.post(
  '/:businessId/staff',
  authenticate,
  authorizeRoles('ADMIN'),
  validateRequest({ params: businessIdParamSchema, body: addStaffSchema }),
  authorizeBusinessAccess({ requireOwner: true }),
  addStaffMember
);
router.patch(
  '/:businessId/staff/:staffId/queues',
  authenticate,
  authorizeRoles('ADMIN'),
  validateRequest({ params: businessStaffParamSchema, body: assignStaffQueuesSchema }),
  authorizeBusinessAccess({ requireOwner: true }),
  assignStaffQueues
);
router.delete(
  '/:businessId/staff/:staffId',
  authenticate,
  authorizeRoles('ADMIN'),
  validateRequest({ params: businessStaffParamSchema }),
  authorizeBusinessAccess({ requireOwner: true }),
  removeStaffMember
);

// Business-scoped queue listing & creation
router.get(
  '/:businessId/queues',
  validateRequest({ params: businessIdParamSchema, query: listQueuesQuerySchema }),
  listBusinessQueues
);
router.post(
  '/:businessId/queues',
  authenticate,
  authorizeRoles('ADMIN'),
  validateRequest({ params: businessIdParamSchema, body: createQueueSchema }),
  authorizeBusinessAccess({ requireOwner: true }),
  createQueue
);

export default router;
