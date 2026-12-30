import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import { allow } from '../middleware/role.js';
import { uploadVisitorFiles } from '../middleware/upload.js';
import { requireVerifiedEmail } from '../controllers/otpController.js';
import { preRegister, createAppointment, listAppointments, getAppointment, approveAppointment, rejectAppointment, revertAppointment, resubmitAppointment, rescheduleAppointment, } from '../controllers/appointmentController.js';

const router = Router();

// PUBLIC
router.post('/pre-register', uploadVisitorFiles, requireVerifiedEmail, preRegister);
router.put('/:id/resubmit', uploadVisitorFiles, resubmitAppointment);

// AUTH
router.use(protect);

// Visitor
router.get('/', allow('visitor', 'admin', 'security', 'employee'), listAppointments);
router.get('/:id', allow('visitor', 'admin', 'security', 'employee'), getAppointment);

// Staff-only mutations
router.post('/', allow('admin', 'employee'), createAppointment);
router.patch('/:id/approve', allow('admin', 'employee'), approveAppointment);
router.patch('/:id/reject', allow('admin', 'employee'), rejectAppointment);
router.patch('/:id/revert', allow('admin', 'employee'), revertAppointment);
router.patch('/:id/reschedule', allow('admin', 'employee'), rescheduleAppointment);

export default router;