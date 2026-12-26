import { query } from "../../config/db.js";

export const pingDatabase = () => query("SELECT 1");
