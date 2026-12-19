import { Router } from 'express';
import {
  adminAccessCheck,
  businessAccessCheck,
  getCurrentUser,
  googleAuth,
  login,
  logout,
  refresh,
  register,
} from '../controllers/auth.controller';
import { authenticate } from '../middleware/authenticate';
import { authorizeBusinessAccess } from '../middleware/authorizeBusiness';
import { authorizeRoles } from '../middleware/authorizeRole';
import { authRateLimiter, refreshRateLimiter } from '../middleware/rateLimiter';
import { validateRequest } from '../middleware/validate';
import { googleAuthSchema, loginSchema, registerSchema } from '../validations/auth.validation';

const router = Router();

router.post('/register', authRateLimiter, validateRequest({ body: registerSchema }), register);
router.post('/login', authRateLimiter, validateRequest({ body: loginSchema }), login);
router.post('/google', authRateLimiter, validateRequest({ body: googleAuthSchema }), googleAuth);
router.post('/refresh', refreshRateLimiter, refresh);
router.post('/logout', logout);
router.get('/me', authenticate, getCurrentUser);

// Authorization verification endpoints (RBAC & cross-business scope)
router.get('/admin-only', authenticate, authorizeRoles('ADMIN'), adminAccessCheck);
router.get(
  '/businesses/:businessId/access',
  authenticate,
  authorizeRoles('ADMIN', 'STAFF'),
  authorizeBusinessAccess(),
  businessAccessCheck
);

export default router;
