// Requires "Authorization: Bearer <JWT>" and sets req.user = { id, role }.
import ApiError from "../utils/apiError.js";
import { verifyToken } from "../services/auth.service.js";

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

// Requires authentication and restricts access to the given role(s); throws 403 FORBIDDEN otherwise.
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    requireAuth(req, res, () => {
      if (!req.user || !allowedRoles.includes(req.user.role)) {
        throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
      }
      next();
    });
  };
}
