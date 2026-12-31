import { expect, test } from "vitest";
import { countFilters, type Filters, filterParams, NO_FILTERS, readFilters, sortOptions } from "./filters";

const all: Filters = {
  category: "Tops",
  colour: "Navy",
  size: "W32 L34",
  from: "2024-01-01",
  to: "2024-12-31",
  sort: "newest",
};

test.each([NO_FILTERS, all])("reads back %j from the URL", (filters) => {
  expect(readFilters(filterParams(filters))).toEqual(filters);
});

test("leaves filters that are not set out of the URL", () => {
  expect(filterParams(NO_FILTERS).size).toBe(0);
});

test.each(["from=yesterday", "to=2024-02-30", "sort=price", "sort=constructor", "colour=%00"])(
  "ignores %j",
  (params) => {
    expect(readFilters(new URLSearchParams(params))).toEqual(NO_FILTERS);
  },
);

test("counts the filters that hide items, and not the order", () => {
  expect(countFilters(NO_FILTERS)).toBe(0);
  expect(countFilters({ ...NO_FILTERS, sort: "size" })).toBe(0);
  expect(countFilters(all)).toBe(5);
});

test("offers values in the order of the lists, and other values last", () => {
  expect(
    sortOptions({
      categories: ["Shoes", "Tops"],
      colours: ["Teal", "", "Navy", "Black"],
      sizes: ["Tall", "W32 L34", "L", "10", "W32", "S", "8"],
    }),
  ).toEqual({
    categories: ["Tops", "Shoes"],
    colours: ["Black", "Navy", "Teal"],
    sizes: ["S", "L", "8", "10", "W32", "W32 L34", "Tall"],
  });
});
