// Single place where the server reads environment variables (.env in local dev).
// Getters read process.env on access, so tests can change a value at runtime.
import "dotenv/config";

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
};

export default env;
