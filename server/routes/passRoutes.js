import { Router } from 'express';
import { issuePass, getPassByCode, getPassPdf, revokePass, myPasses } from '../controllers/passController.js';
import { protect } from '../middleware/auth.js';
import { allow } from '../middleware/role.js';

const router = Router();

// Visitor's own passes
router.get('/my', protect, allow('visitor'), myPasses);

// PUBLIC — pass lookup (secret-stripped) + PDF download
router.get('/:code', getPassByCode);
router.get('/:code/pdf', getPassPdf);

// ADMIN / SECURITY
router.use(protect);
router.post('/issue', allow('admin', 'security'), issuePass);
router.patch('/:id/revoke', allow('admin', 'security'), revokePass);

export default router;