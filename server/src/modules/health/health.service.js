import pool from "../../config/db.js";

export const checkDb = () => pool.query("SELECT 1");