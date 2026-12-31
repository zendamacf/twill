// Runs against a real database: see "Test" in the README.
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, expect, test } from "vitest";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { sessions, users } from "@/lib/schema";

const email = `${randomUUID()}@example.com`;
// As an operator runs it, which also checks that Node can load the files it imports.
const reset = (address: string) => spawnSync("node", ["scripts/reset-password.ts", address], { encoding: "utf8" });

afterAll(async () => {
  await db.delete(users).where(eq(users.email, email));
  await db.$client.end();
});

test("sets the password it prints, and logs the user out everywhere", async () => {
  const [{ id }] = await db.insert(users).values({ email, passwordHash: "old" }).returning({ id: users.id });
  await db.insert(sessions).values({ tokenHash: randomUUID(), userId: id, expiresAt: new Date("2100-01-01") });

  const { stdout, status } = reset(email.toUpperCase());

  expect(status).toBe(0);
  const [{ passwordHash }] = await db.select().from(users).where(eq(users.id, id));
  expect(await verifyPassword(stdout.trim().split(": ")[1], passwordHash)).toBe(true);
  expect(await db.select().from(sessions).where(eq(sessions.userId, id))).toEqual([]);
});

test("fails for an email that nobody has", () => {
  expect(reset(`${randomUUID()}@example.com`)).toMatchObject({ status: 1, stdout: "" });
});
