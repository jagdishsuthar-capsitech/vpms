import { Router } from 'express';
import { register, verifyEmail, login, refresh, logout, logoutAll, forgotPassword, resetPassword, changePassword, me, hosts, } from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import { authLimiter, refreshLimiter, otpSendLimiter, otpVerifyLimiter } from '../middleware/rateLimit.js';

const router = Router();

// PUBLIC
router.post('/register', authLimiter, register);
router.post('/verify-email', otpVerifyLimiter, verifyEmail);
router.post('/login', authLimiter, login);
router.post('/refresh', refreshLimiter, refresh);
router.post('/logout', logout);
router.post('/forgot-password', otpSendLimiter, forgotPassword);
router.post('/reset-password', otpVerifyLimiter, resetPassword);
router.get('/hosts', hosts);

// AUTH REQUIRED
router.get('/me', protect, me);
router.post('/logout-all', protect, logoutAll);
router.post('/change-password', protect, changePassword);

export default router;