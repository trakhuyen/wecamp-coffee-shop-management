// Requires "Authorization: Bearer <JWT>" and sets req.user = { id, role }.
import ApiError from "../utils/apiError.js";
import { verifyToken } from "../modules/auth/auth.service.js";

function parseBearerToken(header) {
  const [scheme, token] = (header ?? "").split(" ");
  if (scheme !== "Bearer" || !token) throw new ApiError(401, "UNAUTHORIZED", "Missing bearer token");
  return token;
}

export default function requireAuth(req, res, next) {
  const payload = verifyToken(parseBearerToken(req.headers.authorization));
  req.user = { id: payload.sub, role: payload.role };
  next();
}

// Attaches req.user when a Bearer token is present, but allows unauthenticated requests through.
export function optionalAuth(req, res, next) {
  if (!req.headers.authorization) return next();

  const payload = verifyToken(parseBearerToken(req.headers.authorization));
  req.user = { id: payload.sub, role: payload.role };
  next();
}
