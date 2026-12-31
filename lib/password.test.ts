import { expect, test } from "vitest";
import { hashPassword, verifyPassword } from "./password";

test("accepts the right password and refuses a wrong one", async () => {
  const stored = await hashPassword("correct horse battery");

  expect(await verifyPassword("correct horse battery", stored)).toBe(true);
  expect(await verifyPassword("correct horse batterz", stored)).toBe(false);
});

test("salts each hash", async () => {
  expect(await hashPassword("same password")).not.toBe(await hashPassword("same password"));
});
