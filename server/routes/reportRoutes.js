import { Router } from 'express';
import { summary, exportCsv } from '../controllers/reportController.js';
import { protect } from '../middleware/auth.js';
import { allow } from '../middleware/role.js';

const router = Router();

router.use(protect);
router.get('/summary', allow('admin', 'security'), summary);
router.get('/export', allow('admin', 'security'), exportCsv);

export default router;