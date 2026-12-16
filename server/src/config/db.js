// PostgreSQL Pool configuration
import pg from "pg"
pg.types.setTypeParser(1700, parseFloat) //NUMERIC -> number
export default new pg.Pool({ connectionString: process.env.DATABASE_URL})