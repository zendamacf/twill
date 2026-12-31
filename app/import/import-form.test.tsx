// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { MAX_IMPORT_BYTES, TOO_LARGE } from "@/lib/import";
import { checkCsv, importCsv } from "../actions";
import { ImportForm } from "./import-form";

vi.mock("../actions", () => ({ checkCsv: vi.fn(), importCsv: vi.fn() }));

const report = {
  header: ["Brand"],
  ignored: [],
  added: 2,
  skipped: [{ line: 4, cells: [""], reason: "Enter a brand." }],
};
const file = new File(["Brand"], "clothes.csv", { type: "text/csv" });
const choose = (chosen: File) => userEvent.upload(screen.getByLabelText("CSV file"), chosen);
const status = () => screen.getByRole("status").textContent;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(checkCsv).mockResolvedValue(report);
  render(<ImportForm />);
});

test("says what a file would do, and adds the items only when asked", async () => {
  vi.mocked(importCsv).mockResolvedValue(report);
  await choose(file);

  expect(status()).toBe("2 items to add. 1 row to skip.");
  expect(screen.getByText("Row 4: Enter a brand.")).toBeDefined();
  expect(importCsv).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole("button", { name: "Add 2 items" }));
  expect(vi.mocked(importCsv).mock.calls[0][0].get("file")).toBe(file);
  expect(status()).toBe("Added 2 items. Skipped 1 row.");
  // Nothing is left to add twice.
  expect(screen.queryByRole("button", { name: /^Add/ })).toBeNull();
});

test("warns that a broken import may have added some items", async () => {
  vi.mocked(importCsv).mockRejectedValue(new Error("offline"));
  await choose(file);
  await userEvent.click(screen.getByRole("button", { name: "Add 2 items" }));

  expect(screen.getByRole("alert").textContent).toContain("The import may not have finished.");
});

test("refuses a file that is too large without sending it", async () => {
  const large = new File([], "large.csv");
  Object.defineProperty(large, "size", { value: MAX_IMPORT_BYTES + 1 });
  await choose(large);

  expect(screen.getByRole("alert").textContent).toBe(TOO_LARGE);
  expect(checkCsv).not.toHaveBeenCalled();
});
