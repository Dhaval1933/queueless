import { Router } from 'express';
import {
  activateQueue,
  closeQueue,
  getQueueById,
  listActiveQueues,
  listAssignedQueues,
  pauseQueue,
  resumeQueue,
  updateQueue,
} from '../controllers/queue.controller';
import {
  callNextTicket,
  joinQueue,
  listQueueTickets,
} from '../controllers/ticket.controller';
import { authenticate } from '../middleware/authenticate';
import { authorizeQueueAccess } from '../middleware/authorizeQueue';
import { authorizeRoles } from '../middleware/authorizeRole';
import { validateRequest } from '../middleware/validate';
import {
  listQueuesQuerySchema,
  queueIdParamSchema,
  updateQueueSchema,
} from '../validations/queue.validation';
import { listQueueTicketsQuerySchema } from '../validations/ticket.validation';

const router = Router();

// Static routes must precede /:queueId
router.get('/active', validateRequest({ query: listQueuesQuerySchema }), listActiveQueues);
router.get('/assigned', authenticate, authorizeRoles('STAFF'), listAssignedQueues);

// Public queue details
router.get('/:queueId', validateRequest({ params: queueIdParamSchema }), getQueueById);

// Protected queue management (ADMIN owner or STAFF assigned to this queue)
router.get(
  '/:queueId/manage',
  authenticate,
  authorizeRoles('ADMIN', 'STAFF'),
  validateRequest({ params: queueIdParamSchema }),
  authorizeQueueAccess(),
  getQueueById
);

router.patch(
  '/:queueId',
  authenticate,
  authorizeRoles('ADMIN'),
  validateRequest({ params: queueIdParamSchema, body: updateQueueSchema }),
  authorizeQueueAccess({ requireAdmin: true }),
  updateQueue
);

router.post(
  '/:queueId/activate',
  authenticate,
  authorizeRoles('ADMIN', 'STAFF'),
  validateRequest({ params: queueIdParamSchema }),
  authorizeQueueAccess(),
  activateQueue
);

router.post(
  '/:queueId/pause',
  authenticate,
  authorizeRoles('ADMIN', 'STAFF'),
  validateRequest({ params: queueIdParamSchema }),
  authorizeQueueAccess(),
  pauseQueue
);

router.post(
  '/:queueId/resume',
  authenticate,
  authorizeRoles('ADMIN', 'STAFF'),
  validateRequest({ params: queueIdParamSchema }),
  authorizeQueueAccess(),
  resumeQueue
);

router.post(
  '/:queueId/close',
  authenticate,
  authorizeRoles('ADMIN', 'STAFF'),
  validateRequest({ params: queueIdParamSchema }),
  authorizeQueueAccess(),
  closeQueue
);

// Ticket generation & queue ticket operations
router.post(
  '/:queueId/tickets',
  authenticate,
  authorizeRoles('CUSTOMER'),
  validateRequest({ params: queueIdParamSchema }),
  joinQueue
);

router.get(
  '/:queueId/tickets',
  authenticate,
  authorizeRoles('ADMIN', 'STAFF'),
  validateRequest({ params: queueIdParamSchema, query: listQueueTicketsQuerySchema }),
  authorizeQueueAccess(),
  listQueueTickets
);

router.post(
  '/:queueId/call-next',
  authenticate,
  authorizeRoles('ADMIN', 'STAFF'),
  validateRequest({ params: queueIdParamSchema }),
  authorizeQueueAccess(),
  callNextTicket
);

export default router;
