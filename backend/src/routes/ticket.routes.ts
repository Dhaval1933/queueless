import { Router } from 'express';
import {
  cancelTicket,
  getMyTickets,
  getTicketById,
  markTicketNoShow,
  markTicketServed,
  skipTicket,
  startServingTicket,
} from '../controllers/ticket.controller';
import { authenticate } from '../middleware/authenticate';
import { authorizeRoles } from '../middleware/authorizeRole';
import { authorizeTicketAccess } from '../middleware/authorizeTicket';
import { validateRequest } from '../middleware/validate';
import { ticketIdParamSchema } from '../validations/ticket.validation';

const router = Router();

// Customer's own active & historical tickets (must precede /:ticketId)
router.get('/my', authenticate, authorizeRoles('CUSTOMER'), getMyTickets);

// Individual ticket details & customer cancellation
router.get(
  '/:ticketId',
  authenticate,
  validateRequest({ params: ticketIdParamSchema }),
  authorizeTicketAccess({ allowCustomerOwner: true }),
  getTicketById
);

router.post(
  '/:ticketId/cancel',
  authenticate,
  validateRequest({ params: ticketIdParamSchema }),
  authorizeTicketAccess({ allowCustomerOwner: true }),
  cancelTicket
);

// Staff / Admin lifecycle actions
router.post(
  '/:ticketId/serve',
  authenticate,
  authorizeRoles('ADMIN', 'STAFF'),
  validateRequest({ params: ticketIdParamSchema }),
  authorizeTicketAccess(),
  startServingTicket
);

router.post(
  '/:ticketId/complete',
  authenticate,
  authorizeRoles('ADMIN', 'STAFF'),
  validateRequest({ params: ticketIdParamSchema }),
  authorizeTicketAccess(),
  markTicketServed
);

router.post(
  '/:ticketId/skip',
  authenticate,
  authorizeRoles('ADMIN', 'STAFF'),
  validateRequest({ params: ticketIdParamSchema }),
  authorizeTicketAccess(),
  skipTicket
);

router.post(
  '/:ticketId/no-show',
  authenticate,
  authorizeRoles('ADMIN', 'STAFF'),
  validateRequest({ params: ticketIdParamSchema }),
  authorizeTicketAccess(),
  markTicketNoShow
);

export default router;
