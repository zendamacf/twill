import { expect, test } from "vitest";
import { type CatalogQuery, queryParams, readQuery } from "./catalog";
import { NO_FILTERS } from "./filters";

test.each<CatalogQuery>([
  { view: "category", search: "", filters: NO_FILTERS },
  { view: "brand", search: "navy & white", filters: NO_FILTERS },
  { view: "all", search: "", filters: { ...NO_FILTERS, colour: "Navy", sort: "newest" } },
])("reads back %j from the URL", (query) => {
  expect(readQuery(queryParams(query))).toEqual(query);
});

test("leaves the defaults out of the URL", () => {
  expect(queryParams({ view: "category", search: "", filters: NO_FILTERS }).size).toBe(0);
});

test.each(["", "view=shelf", "view=constructor", "q=%20", "q=%00"])("uses the defaults for %j", (params) => {
  expect(readQuery(new URLSearchParams(params))).toEqual({ view: "category", search: "", filters: NO_FILTERS });
});
