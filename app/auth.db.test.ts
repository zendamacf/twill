// Runs against a real database: see "Test" in the README.
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { db } from "@/lib/db";
import { sessions, users } from "@/lib/schema";
import { getUser } from "@/lib/session";
import { logIn, logOut, signUp } from "./actions";

const cookies = vi.hoisted(() => new Map<string, string>());

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect to ${path}`);
  },
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (name: string) => ({ value: cookies.get(name) }),
    set: (name: string, value: string) => cookies.set(name, value),
  }),
}));

const email = `${randomUUID()}@example.com`;
const password = "a long password";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const user = { id: expect.any(String), email };

beforeAll(async () => {
  vi.stubEnv("ALLOW_SIGNUPS", "true");
  await expect(signUp({}, form({ email, password }))).rejects.toThrow("redirect to /");
  expect(await getUser()).toEqual(user);
});

beforeEach(() => cookies.clear());

afterAll(async () => {
  // Deleting a user deletes their sessions.
  await db.delete(users).where(eq(users.email, email));
  await db.$client.end();
});

test("logs in with the right password only, and the email in any case", async () => {
  expect(await logIn({}, form({ email, password: "a wrong password" }))).toMatchObject({
    error: "Wrong email or password.",
  });
  expect(await getUser()).toBeNull();

  await expect(logIn({}, form({ email: ` ${email.toUpperCase()} `, password }))).rejects.toThrow("redirect to /");
  expect(await getUser()).toEqual(user);
});

test("refuses a second account for an email, and leaves the first as it is", async () => {
  expect(await signUp({}, form({ email: email.toUpperCase(), password: "another password" }))).toMatchObject({
    error: "That email already has an account. Log in instead.",
  });

  await expect(logIn({}, form({ email, password }))).rejects.toThrow("redirect to /");
});

test("a copied cookie stops working after log out", async () => {
  await expect(logIn({}, form({ email, password }))).rejects.toThrow("redirect to /");
  const copy = new Map(cookies);
  await expect(logOut()).rejects.toThrow("redirect to /login");
  for (const [name, value] of copy) cookies.set(name, value);

  expect(await getUser()).toBeNull();
});

test("a session ends when it expires", async () => {
  await expect(logIn({}, form({ email, password }))).rejects.toThrow("redirect to /");
  const [{ id }] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  await db.update(sessions).set({ expiresAt: sql`now() - interval '1 second'` }).where(eq(sessions.userId, id));

  expect(await getUser()).toBeNull();
});
