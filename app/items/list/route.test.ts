import { beforeEach, expect, test, vi } from "vitest";
import { PAGE_SIZE } from "@/lib/catalog";
import { NO_FILTERS } from "@/lib/filters";
import { listCatalog } from "@/lib/queries";
import { MAX_ITEMS } from "@/lib/quota";
import { getUser } from "@/lib/session";
import { GET } from "./route";

vi.mock("@/lib/queries", () => ({ listCatalog: vi.fn() }));
vi.mock("@/lib/session", () => ({ getUser: vi.fn() }));

const get = (params: string) => GET(new Request(`http://localhost/items/list?${params}`));

beforeEach(() => {
  vi.mocked(getUser).mockResolvedValue({ id: "user-1", email: "a@example.com" });
  vi.mocked(listCatalog).mockResolvedValue({ items: [], found: 0, total: 0 });
});

test("lists the user's own items", async () => {
  const response = await get("view=brand&q=navy&size=M&offset=60&limit=30");

  expect(await response.json()).toEqual([]);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(listCatalog).toHaveBeenCalledWith(
    "user-1",
    { view: "brand", search: "navy", filters: { ...NO_FILTERS, size: "M" } },
    60,
    30,
  );
});

test.each([
  ["", 0, PAGE_SIZE],
  ["offset=-1&limit=x", 0, PAGE_SIZE],
  ["limit=999999", 0, MAX_ITEMS],
])("keeps the range for %j in bounds", async (params, offset, limit) => {
  await get(params);

  expect(listCatalog).toHaveBeenCalledWith("user-1", expect.anything(), offset, limit);
});

test("refuses a visitor who is not logged in", async () => {
  vi.mocked(getUser).mockResolvedValue(null);

  expect((await get("")).status).toBe(401);
  expect(listCatalog).not.toHaveBeenCalled();
});
