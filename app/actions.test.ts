import { beforeEach, expect, test, vi } from "vitest";
import { db } from "@/lib/db";
import { tooManyAttempts } from "@/lib/rate-limit";
import { logIn, signUp } from "./actions";

const request = vi.hoisted(() => ({ ip: "" }));

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": request.ip }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// No user is ever found, so every login fails.
vi.mock("@/lib/db", () => ({ db: { select: vi.fn() } }));
vi.mock("@/lib/session", () => ({}));
vi.mock("@/lib/queries", () => ({}));
vi.mock("@/lib/password", () => ({ hashPassword: async () => "hash", verifyPassword: async () => false }));

beforeEach(() => {
  vi.mocked(db.select).mockReturnValue({ from: () => ({ where: async () => [] }) } as never);
  vi.unstubAllEnvs();
});

function form(email: string) {
  const data = new FormData();
  data.set("email", email);
  data.set("password", "a long password");
  return data;
}

const logInFrom = (ip: string, email: string) => {
  request.ip = ip;
  return logIn({}, form(email));
};

const limited = { error: "Too many attempts. Try again in 15 minutes." };

test("refuses an oversized email without looking it up", async () => {
  const state = await logInFrom("10.0.0.1", `${"a".repeat(300)}@example.com`);

  expect(state).toEqual({ error: "Wrong email or password." });
  expect(db.select).not.toHaveBeenCalled();
});

test("locks out the address that guesses, not the owner", async () => {
  for (let index = 0; index < 10; index++) await logInFrom("10.0.0.2", "owner@example.com");

  expect(await logInFrom("10.0.0.2", "owner@example.com")).toMatchObject(limited);
  expect(await logInFrom("10.0.0.3", "owner@example.com")).toMatchObject({ error: "Wrong email or password." });
});

test("limits one address across many emails", async () => {
  for (let index = 0; index < 50; index++) await logInFrom("10.0.0.4", `${index}@example.com`);

  expect(await logInFrom("10.0.0.4", "another@example.com")).toMatchObject(limited);
});

test.each([undefined, "", "false", "True"])("keeps sign-ups closed when ALLOW_SIGNUPS is %j", async (value) => {
  vi.stubEnv("ALLOW_SIGNUPS", value);

  expect(await signUp({}, form("new@example.com"))).toMatchObject({ error: "Sign-ups are closed." });
});

test("limits sign-ups from one address", async () => {
  vi.stubEnv("ALLOW_SIGNUPS", "true");
  request.ip = "10.0.0.5";
  for (let index = 0; index < 10; index++) tooManyAttempts("signup:10.0.0.5", 10);

  expect(await signUp({}, form("new@example.com"))).toMatchObject(limited);
});
