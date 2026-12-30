import { Router } from "express";
import { sendOtp, verifyOtp } from "../controllers/otpController.js";
import { otpSendLimiter, otpVerifyLimiter } from "../middleware/rateLimit.js";

const router = Router();

router.post("/send", otpSendLimiter, sendOtp);
router.post("/verify", otpVerifyLimiter, verifyOtp);

export default router;