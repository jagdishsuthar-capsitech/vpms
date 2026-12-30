import { Router } from 'express';
import { createVisitor, getVisitors, getVisitor } from '../controllers/visitorController.js';
import { protect } from '../middleware/auth.js';
import { allow } from '../middleware/role.js';
import { uploadVisitorFiles } from '../middleware/upload.js';

const router = Router();

router.use(protect);
router.post('/', allow('admin', 'security', 'employee'), uploadVisitorFiles, createVisitor);
router.get('/', allow('admin', 'security', 'employee'), getVisitors);
router.get('/:id', allow('admin', 'security', 'employee'), getVisitor);

export default router;
