import { Router } from "express";
import validate from "../../middlewares/validate.js";
import requireAuth from "../../middlewares/requireAuth.js";
import { login, me } from "./auth.controller.js";
import { loginBodySchema } from "./auth.schemas.js";

const router = Router();

router.post("/login", validate({ body: loginBodySchema }), login);
router.get("/me", requireAuth, me);

export default router;
