// Sets a random password for one user and ends that user's sessions.
// Usage: node scripts/reset-password.ts <email>
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { hashPassword } from "../lib/password.ts";
import { sessions, users } from "../lib/schema.ts";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: node scripts/reset-password.mjs <email>");
  process.exit(1);
}

const password = randomBytes(12).toString("base64url");
const client = new pg.Client();
await client.connect();

const db = drizzle({ client });

try {
  const rows = await db
    .update(users)
    .set({ passwordHash: await hashPassword(password) })
    .where(eq(users.email, email))
    .returning({ id: users.id });
  if (rows.length === 0) {
    console.error(`No user has the email ${email}`);
    process.exitCode = 1;
  } else {
    await db.delete(sessions).where(eq(sessions.userId, rows[0].id));
    console.log(`New password for ${email}: ${password}`);
  }
} finally {
  await client.end();
}
