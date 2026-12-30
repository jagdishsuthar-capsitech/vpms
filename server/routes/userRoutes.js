import { Router } from "express";
import { listUsers, createUser, changeRole, changeEmail, toggleActive, } from "../controllers/userController.js";
import { protect } from "../middleware/auth.js";
import { allow } from "../middleware/role.js";

const router = Router();

router.use(protect);
router.use(allow("admin"));

router.get("/", listUsers);
router.post("/", createUser);

router.patch("/:id/role", changeRole);
router.patch("/:id/email", changeEmail);
router.patch("/:id/active", toggleActive);

export default router;
