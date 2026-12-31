import { type Filters, filterParams, readFilters } from "./filters";
import type { Item } from "./items";

export const VIEWS = { category: "Category", brand: "Brand", all: "All" } as const;

export type View = keyof typeof VIEWS;

/** What the catalog shows. It is kept in the URL, so that coming back from an item shows the catalog as it was. */
export type CatalogQuery = { view: View; search: string; filters: Filters };

/** What a card in the catalog needs. */
export type CardItem = Pick<Item, "id" | "brand" | "style" | "category" | "size"> & { cover: string | null };

/** `found` counts the items that match the search and filters, and `total` all the items the user has. */
export type CatalogPage = { items: CardItem[]; found: number; total: number };

/** How many items to load at once. */
export const PAGE_SIZE = 60;

const MAX_SEARCH = 200;

export function readQuery(params: Pick<URLSearchParams, "get">): CatalogQuery {
  const view = params.get("view") ?? "";
  return {
    view: Object.hasOwn(VIEWS, view) ? (view as View) : "category",
    // A null character can't be sent to the database.
    search: (params.get("q") ?? "").replaceAll("\0", "").trim().slice(0, MAX_SEARCH),
    filters: readFilters(params),
  };
}

export function queryParams({ view, search, filters }: CatalogQuery) {
  const params = filterParams(filters);
  if (view !== "category") params.set("view", view);
  if (search) params.set("q", search);
  return params;
}
