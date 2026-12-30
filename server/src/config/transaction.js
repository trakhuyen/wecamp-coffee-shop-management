// Runs `work(client)` inside BEGIN/COMMIT on one pooled connection.
// Any error rolls the transaction back and is re-thrown to the caller.
import pool from "./db.js";

export default async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
