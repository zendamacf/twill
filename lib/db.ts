import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// The pool reads PGHOST, PGUSER, PGPASSWORD and PGDATABASE from the environment.
// The global keeps one pool when the dev server reloads this file.
const store = globalThis as unknown as { pool?: Pool };

function createPool() {
  // Without timeouts, a stuck database leaves every request waiting with no end.
  const pool = new Pool({
    max: 10,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 15_000,
    idle_in_transaction_session_timeout: 15_000,
  });
  // An idle connection fails when the database restarts. The pool replaces it.
  pool.on("error", (error) => console.error("Idle database connection failed", error));
  return pool;
}

store.pool ??= createPool();

export const db = drizzle({ client: store.pool });
