// Single place where the server reads environment variables (.env in local dev).
// Getters read process.env on access, so tests can change a value at runtime.
import "dotenv/config";

const REQUIRED_VARS = ["DATABASE_URL", "JWT_SECRET"];

const env = {
  get port() {
    return Number(process.env.PORT) || 5000;
  },
  get databaseUrl() {
    return process.env.DATABASE_URL;
  },
  get jwtSecret() {
    return process.env.JWT_SECRET;
  },
  get jwtExpiresIn() {
    return process.env.JWT_EXPIRES_IN || "8h";
  },
  get openOwnerSignup() {
    return process.env.OPEN_OWNER_SIGNUP === "true";
  },
};

// Called once by server.js before listening, so a missing variable stops startup with a
// clear message instead of failing on the first request. Not run on import, because tests
// load the app with their own values.
export function assertRequiredEnv() {
  const missing = REQUIRED_VARS.filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}. ` +
        "Copy server/.env.example to server/.env and fill them in."
    );
  }
}

export default env;
