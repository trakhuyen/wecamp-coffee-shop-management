import 'dotenv/config';
import pg from 'pg';

// Parse PostgreSQL NUMERIC/DECIMAL (OID 1700) into JS number instead of string
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// Without a listener, an idle-client error (e.g. Postgres restarts) crashes the process.
pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

export const query = (text, params) => pool.query(text, params);

export default pool;
