import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { clearAttempts, MAX_KEYS, tooManyAttempts } from "./rate-limit";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

// The counts live in the module, so each test uses its own key.
function attempt(key: string, times: number, max?: number) {
  return Array.from({ length: times }, () => tooManyAttempts(key, max)).at(-1);
}

test("allows ten attempts, then refuses", () => {
  expect(attempt("default", 10)).toBe(false);
  expect(tooManyAttempts("default")).toBe(true);
});

test("takes another maximum", () => {
  expect(attempt("custom", 2, 2)).toBe(false);
  expect(tooManyAttempts("custom", 2)).toBe(true);
});

test("starts again after 15 minutes", () => {
  attempt("window", 11);
  vi.advanceTimersByTime(15 * 60 * 1000);
  expect(tooManyAttempts("window")).toBe(true);
  vi.advanceTimersByTime(1);
  expect(tooManyAttempts("window")).toBe(false);
});

test("forgets a key when cleared", () => {
  attempt("cleared", 11);
  clearAttempts("cleared");
  expect(tooManyAttempts("cleared")).toBe(false);
});

test("forgets the oldest key when full", () => {
  attempt("oldest", 11);
  for (let index = 0; index < MAX_KEYS; index++) tooManyAttempts(`flood-${index}`);
  expect(tooManyAttempts("oldest")).toBe(false);
});
