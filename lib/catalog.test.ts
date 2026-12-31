import { expect, test } from "vitest";
import { type CatalogQuery, queryParams, readQuery } from "./catalog";

test.each<CatalogQuery>([
  { view: "category", search: "" },
  { view: "brand", search: "navy & white" },
])("reads back %j from the URL", (query) => {
  expect(readQuery(queryParams(query))).toEqual(query);
});

test("leaves the defaults out of the URL", () => {
  expect(queryParams({ view: "category", search: "" }).size).toBe(0);
});

test.each(["", "view=shelf", "view=constructor", "q=%20", "q=%00"])("uses the defaults for %j", (params) => {
  expect(readQuery(new URLSearchParams(params))).toEqual({ view: "category", search: "" });
});
