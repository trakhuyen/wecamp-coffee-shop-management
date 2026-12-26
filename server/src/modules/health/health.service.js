import { pingDatabase } from "./health.repository.js";

export const checkDb = () => pingDatabase();
