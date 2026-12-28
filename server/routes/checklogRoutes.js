import { Router } from 'express';
import { scanQr, getCheckLogs } from '../controllers/checklogController.js';
import { protect } from '../middleware/auth.js';
import { allow } from '../middleware/role.js';
import { scanLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.use(protect);

router.post('/scan', allow('security'), scanLimiter, scanQr);
router.get('/', allow('admin', 'security'), getCheckLogs);

export default router;