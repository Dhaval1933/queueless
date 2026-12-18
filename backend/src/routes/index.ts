import { Router } from 'express';
import authRoutes from './auth.routes';
import businessRoutes from './business.routes';
import healthRoutes from './health.routes';
import queueRoutes from './queue.routes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/businesses', businessRoutes);
router.use('/queues', queueRoutes);

export default router;
