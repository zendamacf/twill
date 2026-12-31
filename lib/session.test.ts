import { afterEach, expect, test, vi } from "vitest";
import { createSession, endSession } from "./session";

const jar = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));

vi.mock("next/headers", () => ({ cookies: async () => jar }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("./db", () => ({
  db: { delete: () => ({ where: async () => {} }), insert: () => ({ values: async () => {} }) },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  jar.set.mockClear();
});

test.each([
  ["production", "true", "__Host-session", true],
  ["production", "false", "session", false],
  ["development", "true", "session", false],
])("in %s with COOKIE_SECURE=%s, sets and clears %s", async (env, cookieSecure, name, secure) => {
  vi.stubEnv("NODE_ENV", env);
  vi.stubEnv("COOKIE_SECURE", cookieSecure);

  await createSession("user-1");
  await endSession();

  const options = expect.objectContaining({ secure, path: "/", httpOnly: true });
  expect(jar.set).toHaveBeenNthCalledWith(1, name, expect.any(String), options);
  expect(jar.set).toHaveBeenNthCalledWith(2, name, "", expect.objectContaining({ secure, path: "/", maxAge: 0 }));
});
