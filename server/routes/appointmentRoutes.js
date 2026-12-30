import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import { allow } from '../middleware/role.js';
import { uploadVisitorFiles } from '../middleware/upload.js';
import { requireVerifiedEmail } from '../controllers/otpController.js';
import {  preRegister, createAppointment, listAppointments,  getAppointment, approveAppointment, rejectAppointment,  revertAppointment, resubmitAppointment, rescheduleAppointment,} from '../controllers/appointmentController.js';

const router = Router();

// PUBLIC — x-verification-token
router.post('/pre-register', uploadVisitorFiles, requireVerifiedEmail, preRegister);
router.put('/:id/resubmit', uploadVisitorFiles, resubmitAppointment);

// EMPLOYEE/ADMIN
router.use(protect);
router.post('/', allow('admin', 'employee'), createAppointment);
router.get('/', allow('admin', 'security', 'employee'), listAppointments);
router.get('/:id', allow('admin', 'security', 'employee'), getAppointment);
router.patch('/:id/approve', allow('admin', 'employee'), approveAppointment);
router.patch('/:id/reject', allow('admin', 'employee'), rejectAppointment);
router.patch('/:id/revert', allow('admin', 'employee'), revertAppointment);
router.patch('/:id/reschedule', allow('admin', 'employee'), rescheduleAppointment);

export default router;