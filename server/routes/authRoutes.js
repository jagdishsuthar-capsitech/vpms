import { Router } from "express";
import { register, login, refresh, logout, logoutAll, me, hosts, } from "../controllers/authController.js";
import { protect } from "../middleware/auth.js";
import { authLimiter, refreshLimiter } from "../middleware/rateLimit.js";

const router = Router();

router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.post("/refresh", refreshLimiter, refresh); // reads HttpOnly cookie
router.post("/logout", logout); // reads HttpOnly cookie
router.get("/hosts", hosts);

router.get("/me", protect, me);
router.post("/logout-all", protect, logoutAll);

export default router;
