import { NextRequest } from "next/server";
import { afterEach, expect, test, vi } from "vitest";
import { proxy } from "./proxy";

afterEach(() => {
  vi.unstubAllEnvs();
});

const policyOf = (response = proxy(new NextRequest("http://localhost/"))) =>
  response.headers.get("Content-Security-Policy") ?? "";
const nonceOf = (policy: string) => policy.match(/'nonce-([^']+)'/)?.[1];

test("gives each page its own nonce, and tells the page the same one", () => {
  const response = proxy(new NextRequest("http://localhost/"));
  const nonce = nonceOf(policyOf(response));

  expect(nonce).toBeTruthy();
  // This is how Next.js hands changed request headers on to the page.
  expect(response.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
  expect(nonceOf(policyOf())).not.toBe(nonce);
});

test("allows eval only in development", () => {
  vi.stubEnv("NODE_ENV", "production");
  expect(policyOf()).not.toContain("unsafe-eval");

  vi.stubEnv("NODE_ENV", "development");
  expect(policyOf()).toContain("'unsafe-eval'");
});

test("lets the page reach Umami only when it is set up", () => {
  expect(policyOf()).toContain("connect-src 'self';");

  vi.stubEnv("UMAMI_WEBSITE_ID", "abc");
  vi.stubEnv("UMAMI_HOST_URL", "https://stats.example.com/umami");
  expect(policyOf()).toContain("connect-src 'self' https://stats.example.com;");
});
