import { Router } from 'express';
import { scanQr, getCheckLogs } from '../controllers/checklogController.js';
import { protect } from '../middleware/auth.js';
import { allow } from '../middleware/role.js';

const router = Router();

router.use(protect);

router.post('/scan', allow('security'), scanQr);
router.get('/', allow('admin', 'security'), getCheckLogs);

export default router;