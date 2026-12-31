import { pingDatabase } from "../repositories/health.repository.js";

export const checkDb = () => pingDatabase();
