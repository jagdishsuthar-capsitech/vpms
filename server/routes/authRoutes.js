import { Router } from 'express';
import { register, login, me, hosts } from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.get('/hosts', hosts); 
router.get('/me', protect, me);

export default router;