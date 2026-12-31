import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// The pool reads PGHOST, PGUSER, PGPASSWORD and PGDATABASE from the environment.
// The global keeps one pool when the dev server reloads this file.
const store = globalThis as unknown as { pool?: Pool };

store.pool ??= new Pool();

export const db = drizzle({ client: store.pool });
