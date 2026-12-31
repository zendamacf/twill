import { expect, test } from "vitest";
import { BusyError, limiter } from "./limit";

test("runs one task at a time, then refuses when the line is full", async () => {
  const limit = limiter(1, 1);
  let release = () => {};
  const first = limit(() => new Promise<void>((resolve) => (release = resolve)));
  const second = limit(async () => "second");

  await expect(limit(async () => "third")).rejects.toBeInstanceOf(BusyError);

  release();
  await first;
  expect(await second).toBe("second");
  expect(await limit(async () => "fourth")).toBe("fourth");
});

test("frees the place of a task that fails", async () => {
  const limit = limiter(1, 0);

  await expect(limit(() => Promise.reject(new Error("broken")))).rejects.toThrow("broken");
  expect(await limit(async () => "next")).toBe("next");
});
