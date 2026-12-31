import { Router } from "express";
import validate from "../../middlewares/validate.js";
import requireAuth, { requireOwner } from "../../middlewares/requireAuth.js";
import {
  createStaff,
  listStaff,
  login,
  me,
  register,
  signupStatus,
  updateStaff,
} from "./auth.controller.js";
import {
  createAccountBodySchema,
  createStaffBodySchema,
  loginBodySchema,
  staffIdParamsSchema,
  updateStaffBodySchema,
} from "./auth.schemas.js";

const router = Router();

router.post("/login", validate({ body: loginBodySchema }), login);
router.get("/me", requireAuth, me);

router.get("/signup-status", signupStatus);
router.post("/register", validate({ body: createAccountBodySchema }), register);

// Staff accounts are managed by the owner.
router.get("/staff", requireAuth, requireOwner, listStaff);
router.post("/staff", requireAuth, requireOwner, validate({ body: createStaffBodySchema }), createStaff);
router.patch(
  "/staff/:id",
  requireAuth,
  requireOwner,
  validate({ params: staffIdParamsSchema, body: updateStaffBodySchema }),
  updateStaff
);

export default router;
