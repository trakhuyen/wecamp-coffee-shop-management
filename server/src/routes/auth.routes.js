import { Router } from "express";
import validate from "../middlewares/validate.js";
import requireAuth from "../middlewares/requireAuth.js";
import { login, me } from "../controllers/auth.controller.js";
import { loginBodySchema } from "../validations/auth.validation.js";

const router = Router();

router.post("/login", validate({ body: loginBodySchema }), login);
router.get("/me", requireAuth, me);

export default router;
