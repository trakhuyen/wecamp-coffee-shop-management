// Requires "Authorization: Bearer <JWT>" and sets req.user = { id, role }.
import ApiError from "../utils/apiError.js";
import { verifyToken } from "../modules/auth/auth.service.js";

export default function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization ?? "").split(" ");
  if (scheme !== "Bearer" || !token) throw new ApiError(401, "UNAUTHORIZED", "Missing bearer token");

  const payload = verifyToken(token);
  req.user = { id: payload.sub, role: payload.role };
  next();
}
