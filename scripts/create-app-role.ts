// Creates the database role the app connects as, which can only read and write rows.
// Run it as the database owner, after the migrations. Running it again is safe.
import pg from "pg";

const ROLE = "twill_app";
const password = process.env.APP_DB_PASSWORD;
// The app must not know the owner's password, or the limits on its role mean nothing.
if (!password || password === process.env.PGPASSWORD) {
  console.error("Set APP_DB_PASSWORD to a password that differs from PGPASSWORD");
  process.exit(1);
}

const client = new pg.Client();
await client.connect();

try {
  const { rowCount } = await client.query("SELECT FROM pg_roles WHERE rolname = $1", [ROLE]);
  if (!rowCount) await client.query(`CREATE ROLE ${ROLE}`);
  // Postgres takes no query parameters here.
  await client.query(
    `ALTER ROLE ${ROLE} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD ${client.escapeLiteral(password)}`,
  );
  await client.query(`GRANT USAGE ON SCHEMA public TO ${ROLE}`);
  await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${ROLE}`);
} finally {
  await client.end();
}
