import { expect, test, vi } from "vitest";
import type { Item } from "@/lib/items";
import { listItems } from "@/lib/queries";
import { GET } from "./route";

vi.mock("@/lib/queries", () => ({ listItems: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireUser: async () => ({ id: "user-1", email: "a@example.com" }) }));

const item: Item = {
  id: "1",
  brand: "Acme, Inc",
  style: 'The "good" one',
  category: "Tops",
  colour: "",
  size: "M",
  fit: "large",
  notes: "line one\nline two",
  bought_on: null,
  tags: ["work", "linen"],
  photos: [],
};

test("exports the user's items as quoted CSV", async () => {
  vi.mocked(listItems).mockResolvedValue([item]);

  const response = await GET();

  expect(listItems).toHaveBeenCalledWith("user-1");
  expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  // Decoding by hand keeps the byte order mark, which response.text() would drop.
  expect(Buffer.from(await response.arrayBuffer()).toString("utf8")).toBe(
    "\uFEFFBrand,Style,Category,Colour,Size,Fit,Notes,Bought on,Tags\r\n" +
      '"Acme, Inc","The ""good"" one",Tops,,M,Runs large,"line one\nline two",,"work, linen"\r\n',
  );
});

test.each(["=1+1", "+1", "-1", "@SUM(A1)", "\t=1", "\r=1"])("keeps %j from running as a formula", async (brand) => {
  vi.mocked(listItems).mockResolvedValue([{ ...item, brand }]);

  const csv = await (await GET()).text();

  expect(csv.split("\r\n")[1].replace(/^"/, "")).toMatch(/^'/);
});
