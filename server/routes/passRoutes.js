import { Router } from 'express';
import { issuePass, getPassByCode, getPassPdf, revokePass } from '../controllers/passController.js';
import { protect } from '../middleware/auth.js';
import { allow } from '../middleware/role.js';

const router = Router();

// PUBLIC
router.get('/:code', getPassByCode);
router.get('/:code/pdf', getPassPdf);

// ADMIN / SECURITY
router.use(protect);
router.post('/issue', allow('admin', 'security'), issuePass);
router.patch('/:id/revoke', allow('admin', 'security'), revokePass);

export default router;