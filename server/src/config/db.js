// PostgreSQL Pool configuration
import pg from "pg"
pg.types.setTypeParser(1700, parseFloat) //NUMERIC -> number
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

// Without a listener, an idle-client error (e.g. Postgres restarts) crashes the process.
pool.on("error", (err) => console.error("Unexpected PostgreSQL pool error", err));

export default pool;