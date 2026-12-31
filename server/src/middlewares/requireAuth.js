// Requires "Authorization: Bearer <JWT>" and sets req.user = { id, role }.
import ApiError from "../utils/apiError.js";
import { getCurrentUser, verifyToken } from "../modules/auth/auth.service.js";

function parseBearerToken(header) {
  const [scheme, token] = (header ?? "").split(" ");
  if (scheme !== "Bearer" || !token) throw new ApiError(401, "UNAUTHORIZED", "Missing bearer token");
  return token;
}

// The account is read on every request, so locking a staff account or changing its
// permissions takes effect at once instead of when its token expires.
export default async function requireAuth(req, res, next) {
  const payload = verifyToken(parseBearerToken(req.headers.authorization));
  const user = await getCurrentUser(payload.sub);
  req.user = { id: user.id, role: user.role, canEditInventory: user.canEditInventory };
  next();
}

/** Use after requireAuth. */
export function requireOwner(req, res, next) {
  if (req.user?.role !== "OWNER") throw new ApiError(403, "FORBIDDEN", "Only the owner can do this");
  next();
}

/** Use after requireAuth. The owner, or staff the owner allowed to edit the inventory. */
export function requireInventoryEdit(req, res, next) {
  if (!req.user?.canEditInventory) {
    throw new ApiError(403, "FORBIDDEN", "Ask the owner for permission to edit the inventory");
  }
  next();
}

// Attaches req.user when a Bearer token is present, but allows unauthenticated requests through.
export function optionalAuth(req, res, next) {
  if (!req.headers.authorization) return next();

  const payload = verifyToken(parseBearerToken(req.headers.authorization));
  req.user = { id: payload.sub, role: payload.role };
  next();
}
