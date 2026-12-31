import { ALL_SIZES, CATEGORIES, COLOURS, isDate } from "./items";

export const SORTS = {
  brand: "Brand",
  newest: "Bought last",
  oldest: "Bought first",
  added: "Added last",
  colour: "Colour",
  size: "Size",
} as const;

export type Sort = keyof typeof SORTS;

/** An empty value does not filter. `from` and `to` are the dates an item was bought between, both included. */
export type Filters = { category: string; colour: string; size: string; from: string; to: string; sort: Sort };

export const NO_FILTERS: Filters = { category: "", colour: "", size: "", from: "", to: "", sort: "brand" };

/** The values the user's items have, which are the ones worth filtering by. */
export type FilterOptions = { categories: string[]; colours: string[]; sizes: string[] };

/** Reads the filters from the URL. A value that can't be right is left out. */
export function readFilters(params: Pick<URLSearchParams, "get">): Filters {
  // A null character can't be sent to the database.
  const text = (name: string) => (params.get(name) ?? "").replaceAll("\0", "").slice(0, 200);
  const date = (name: string) => (isDate(text(name)) ? text(name) : "");
  const sort = text("sort");
  return {
    category: text("category"),
    colour: text("colour"),
    size: text("size"),
    from: date("from"),
    to: date("to"),
    sort: Object.hasOwn(SORTS, sort) ? (sort as Sort) : NO_FILTERS.sort,
  };
}

const NAMES = Object.keys(NO_FILTERS) as (keyof Filters)[];

/** Only the filters that are set, for the URL. */
export const filterParams = (filters: Filters) =>
  new URLSearchParams(NAMES.filter((name) => filters[name] !== NO_FILTERS[name]).map((name) => [name, filters[name]]));

/** How many filters hide items. Sorting hides none. */
export const countFilters = (filters: Filters) =>
  NAMES.filter((name) => name !== "sort" && filters[name] !== "").length;

/** Puts values in the order of a list, and the ones it doesn't have after them. */
function inOrder(values: string[], list: readonly string[], key = (value: string) => value) {
  const place = (value: string) => {
    const at = list.indexOf(key(value));
    return at < 0 ? list.length : at;
  };
  return values.filter(Boolean).sort((a, b) => place(a) - place(b) || a.localeCompare(b, "en", { numeric: true }));
}

export const sortOptions = ({ categories, colours, sizes }: FilterOptions): FilterOptions => ({
  categories: inOrder(categories, CATEGORIES),
  colours: inOrder(colours, COLOURS),
  // "W32 L34" goes with "W32".
  sizes: inOrder(sizes, ALL_SIZES, (size) => size.split(" L")[0]),
});
