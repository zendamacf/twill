// Applies new database migrations. Run it as the database owner.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const client = new pg.Client();
await client.connect();

try {
  await migrate(drizzle({ client }), { migrationsFolder: "db/migrations" });
} finally {
  await client.end();
}
