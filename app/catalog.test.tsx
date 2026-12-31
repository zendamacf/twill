// @vitest-environment jsdom
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { CardItem, CatalogPage, CatalogQuery } from "@/lib/catalog";
import { NO_FILTERS } from "@/lib/filters";
import { Catalog } from "./catalog";
import { forgetScroll } from "./items/history";

const router = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("./actions", () => ({ logOut: vi.fn() }));

const card = (number: number): CardItem => ({
  id: `item-${number}`,
  brand: "Acme",
  style: `Item ${number}`,
  category: "Tops",
  size: "",
  cover: null,
});
const cards = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => card(from + index));
const page = (items: CardItem[], found = items.length, total = found): CatalogPage => ({ items, found, total });
const everything: CatalogQuery = { view: "category", search: "", filters: NO_FILTERS };

const catalog = (shown: CatalogPage, query: Partial<CatalogQuery> = {}) => (
  <Catalog
    page={shown}
    query={{ ...everything, ...query }}
    options={{ categories: ["Tops"], colours: ["Navy"], sizes: ["M"] }}
    email="a@example.com"
  />
);

const shownItems = () => screen.queryAllByText(/^Item \d+$/).map((item) => item.textContent);
const more = () => userEvent.click(screen.getByRole("button", { name: "Show more" }));
const answer = (items: CardItem[]) => new Response(JSON.stringify(items));
const fetched = vi.fn<(url: string, options: { signal: AbortSignal }) => Promise<Response>>();
let reachEnd = () => {};

beforeEach(() => {
  router.replace.mockClear();
  fetched.mockReset();
  forgetScroll();
  vi.stubGlobal("fetch", fetched);
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        // Returns nothing, because `act` waits for a returned promise.
        reachEnd = () => {
          callback([{ isIntersecting: true }]);
        };
      }
      observe() {}
      disconnect() {}
    },
  );
});

describe("loading more", () => {
  test("continues the same search from the last item, and shows a repeated item once", async () => {
    // An item that was added meanwhile has moved item 2 onto the next page.
    fetched.mockResolvedValue(answer(cards(2, 4)));
    render(catalog(page(cards(1, 2), 4), { search: "navy" }));
    act(reachEnd);

    await waitFor(() => expect(shownItems()).toEqual(["Item 1", "Item 2", "Item 3", "Item 4"]));
    expect(fetched.mock.calls.map(([url]) => url)).toEqual(["/items/list?q=navy&offset=2&limit=60"]);
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  test("stops when the server has nothing new, although the count said more", async () => {
    fetched.mockResolvedValue(answer([]));
    render(catalog(page(cards(1, 2), 3)));
    await more();

    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  test("says when it fails, and tries again only when asked", async () => {
    fetched.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(answer([card(3)]));
    render(catalog(page(cards(1, 2), 3)));
    await more();

    expect(screen.getByRole("alert").textContent).toContain("Couldn’t load more clothes");
    expect(fetched).toHaveBeenCalledOnce();

    await more();
    expect(shownItems()).toHaveLength(3);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("drops an answer to the search before", async () => {
    let finish = (_: Response) => {};
    fetched.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { rerender } = render(catalog(page(cards(1, 2), 3)));
    await more();
    rerender(catalog(page([card(8)], 2), { search: "new" }));
    await act(async () => finish(answer([card(3)])));

    expect(fetched.mock.calls[0][1].signal.aborted).toBe(true);
    expect(shownItems()).toEqual(["Item 8"]);
  });

  test("goes to the login page when the session has ended", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    fetched.mockResolvedValue(new Response("", { status: 401 }));
    render(catalog(page(cards(1, 2), 3)));
    await more();
    vi.unstubAllGlobals();

    expect(assign).toHaveBeenCalledWith("/login");
  });

  test("loads as many items as before on coming back, then scrolls to the same place", async () => {
    fetched.mockImplementation(async () => answer(cards(3, 5)));
    const { unmount } = render(catalog(page(cards(1, 2), 9)));
    await more();
    vi.stubGlobal("scrollY", 1234);
    await userEvent.click(screen.getByRole("link", { name: /Item 5/ }));
    unmount();
    fetched.mockClear();
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);

    render(catalog(page(cards(1, 2), 9)));

    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith(0, 1234));
    expect(fetched.mock.calls.map(([url]) => url)).toEqual(["/items/list?offset=2&limit=3"]);
    expect(shownItems()).toHaveLength(5);
  });
});

describe("search, filters and grouping", () => {
  const openSearch = () => userEvent.click(screen.getByRole("button", { name: "Search" }));
  const wentTo = () => router.replace.mock.calls.map(([url]) => url);

  test("searches once for a word, not for each letter", async () => {
    render(catalog(page([card(1)])));
    await openSearch();
    await userEvent.keyboard(" navy ");

    await waitFor(() => expect(wentTo()).toEqual(["/?q=navy"]));
  });

  test("keeps the other choices when one changes", async () => {
    render(catalog(page([card(1)]), { view: "brand", search: "navy", filters: { ...NO_FILTERS, sort: "newest" } }));
    await userEvent.click(screen.getByRole("button", { name: "Filter and sort" }));
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Size" }), "M");
    await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await userEvent.click(screen.getByRole("radio", { name: "All" }));

    expect(wentTo()).toEqual([
      "/?size=M&sort=newest&view=brand&q=navy",
      "/?sort=newest&view=brand&q=navy",
      "/?sort=newest&view=all&q=navy",
    ]);
  });

  test("closing the search clears it, so that no items stay hidden", async () => {
    render(catalog(page([card(1)], 1, 2), { search: "navy" }));
    await userEvent.type(screen.getByRole("searchbox"), "{Escape}");

    expect(wentTo()).toEqual(["/"]);
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  test("groups by brand in any case, and names each card by its style", () => {
    const items = [card(1), { ...card(2), brand: "ACME" }, { ...card(3), brand: "Zed", style: "" }];
    render(catalog(page(items), { view: "brand" }));

    expect(screen.getAllByRole("heading", { level: 2 }).map((title) => title.textContent)).toEqual(["Acme", "Zed"]);
    // An item with no style goes by its category.
    expect(screen.getAllByRole("link", { name: /No photo|Item|Tops/ }).at(-1)?.textContent).toContain("Tops");
  });

  test.each<[string, CatalogPage, Partial<CatalogQuery>, string, string | null]>([
    ["a new account", page([]), {}, "Add the first piece of clothing you own.", "/import"],
    ["a search", page([], 0, 5), { search: "a&b" }, "Nothing matches “a&b”.", "/items/new?brand=a%26b"],
    ["filters", page([], 0, 5), { filters: { ...NO_FILTERS, size: "M" } }, "Nothing matches your filters.", null],
  ])("says what to do when nothing is found for %s", (_, shown, query, message, link) => {
    const { container } = render(catalog(shown, query));
    const empty = container.querySelector(".empty");

    expect(empty?.querySelector("p")?.textContent).toBe(message);
    expect(empty?.querySelector("a")?.getAttribute("href") ?? null).toBe(link);
  });
});
