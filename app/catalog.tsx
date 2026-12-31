"use client";

import { Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  type CardItem,
  type CatalogPage,
  type CatalogQuery,
  PAGE_SIZE,
  queryParams,
  VIEWS,
  type View,
} from "@/lib/catalog";
import { countFilters, type FilterOptions, type Filters, NO_FILTERS } from "@/lib/filters";
import { AccountMenu } from "./account-menu";
import { FilterPanel } from "./filter-panel";
import { HomeLink } from "./home-link";
import { rememberedItems, rememberScroll, restoreScroll } from "./items/history";

// Defined outside the component, so that it runs only when the field first appears.
const focus = (input: HTMLInputElement | null) => input?.focus();

// Items arrive with each group together, in the order to show the groups.
function sections(items: CardItem[], view: View) {
  if (view === "all") return items.length > 0 ? [{ key: "all", title: "", items }] : [];
  const groups = Map.groupBy(items, (item) => (view === "brand" ? item.brand.toLowerCase() : item.category));
  return [...groups].map(([key, group]) => ({ key, title: group[0][view], items: group }));
}

/** The first page of items, and the ones loaded since. */
function useItems(page: CatalogPage, query: CatalogQuery) {
  // Kept with the page they follow, so that a new search starts again.
  const [more, setMore] = useState<{ page: CatalogPage; items: CardItem[]; ended: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const request = useRef<AbortController | null>(null);

  const current = more?.page === page ? more : { page, items: [], ended: false };
  const items = [...page.items, ...current.items];
  const hasMore = !current.ended && items.length < page.found;

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new page makes the running request useless.
  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
      setFailed(false);
    },
    [page],
  );

  async function load(limit = PAGE_SIZE) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setFailed(false);
    try {
      const params = queryParams(query);
      params.set("offset", String(items.length));
      params.set("limit", String(limit));
      const response = await fetch(`/items/list?${params}`, { signal: controller.signal });
      if (response.status === 401) return window.location.assign("/login");
      if (!response.ok) throw new Error(`Loading items failed with ${response.status}`);
      const loaded: CardItem[] = await response.json();
      // Adding or deleting an item elsewhere moves the others, so one can arrive twice.
      const known = new Set(items.map((item) => item.id));
      const added = loaded.filter((item) => !known.has(item.id));
      if (!controller.signal.aborted) {
        setMore({ page, items: [...current.items, ...added], ended: added.length === 0 });
      }
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  return { items, hasMore, failed, load };
}

export function Catalog({
  page,
  query,
  options,
  email,
}: {
  page: CatalogPage;
  query: CatalogQuery;
  options: FilterOptions;
  email: string;
}) {
  const router = useRouter();
  const { items, hasMore, failed, load } = useItems(page, query);
  // What the controls say, which the items follow once the server answers.
  const [text, setText] = useState(query.search);
  const [view, setView] = useState(query.view);
  const [filters, setFilters] = useState(query.filters);
  const [filtering, setFiltering] = useState(() => countFilters(query.filters) > 0);
  const [searching, setSearching] = useState(query.search !== "");
  // Only the button moves focus to the field, so that coming back doesn't raise a phone's keyboard.
  const [focusSearch, setFocusSearch] = useState(false);
  const searchButton = useRef<HTMLButtonElement>(null);
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const end = useRef<HTMLButtonElement>(null);

  useEffect(() => () => clearTimeout(typing.current), []);

  // Coming back needs as many items as before, to scroll as far as before.
  const restoring = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `load` changes on each render, but not what it does.
  useLayoutEffect(() => {
    if (!restoring.current) return;
    const missing = Math.min(rememberedItems(), page.found) - items.length;
    if (missing > 0 && hasMore && !failed) {
      load(missing);
      return;
    }
    restoring.current = false;
    restoreScroll();
  }, [items.length, hasMore, failed]);

  // Loads the next items before the end comes into view.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new length checks again, for a tall window.
  useEffect(() => {
    if (!hasMore || failed || !end.current) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && load(), { rootMargin: "1000px" });
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [page, items.length, hasMore, failed]);

  function show(next: CatalogQuery) {
    clearTimeout(typing.current);
    const params = queryParams(next);
    router.replace(params.size ? `/?${params}` : "/", { scroll: false });
  }

  function changeText(next: string) {
    setText(next);
    clearTimeout(typing.current);
    // Waits for a pause, so that a word is one search and not one for each letter.
    typing.current = setTimeout(() => show({ view, search: next.trim(), filters }), 250);
  }

  function changeView(next: View) {
    setView(next);
    show({ view: next, search: text.trim(), filters });
  }

  function changeFilters(next: Filters) {
    setFilters(next);
    show({ view, search: text.trim(), filters: next });
  }

  function openSearch() {
    setSearching(true);
    setFocusSearch(true);
  }

  // Closing clears the search, so that nothing stays filtered out of sight.
  function closeSearch() {
    setSearching(false);
    setText("");
    show({ view, search: "", filters });
  }

  // The logo's link shows every item again, and this puts the controls back too.
  function reset() {
    clearTimeout(typing.current);
    setSearching(false);
    setText("");
    setView("category");
    setFilters(NO_FILTERS);
    setFiltering(false);
    window.scrollTo(0, 0);
  }

  const remember = () => rememberScroll(items.length);

  return (
    <>
      <header className="masthead denim">
        <div className="wrap top">
          <HomeLink onNavigate={reset} />
          {searching && (
            <input
              ref={focusSearch ? focus : undefined}
              type="search"
              aria-label="Search your clothes"
              placeholder="Search clothes"
              value={text}
              onChange={(event) => changeText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  closeSearch();
                  searchButton.current?.focus();
                }
              }}
            />
          )}
          <div className="actions">
            <button
              ref={searchButton}
              type="button"
              className="icon-button"
              aria-label="Search"
              aria-expanded={searching}
              onClick={() => (searching ? closeSearch() : openSearch())}
            >
              <Search aria-hidden="true" />
            </button>
            <Link className="button light" href="/items/new" onNavigate={remember}>
              Add item
            </Link>
            <AccountMenu email={email} canExport={page.total > 0} />
          </div>
        </div>
      </header>

      <div className="wrap">
        <h1 className="hidden">My clothes</h1>

        {page.total > 0 && (
          <div className="summary">
            <p role="status">
              {page.found < page.total ? `${page.found} of ${page.total}` : page.total}{" "}
              {page.total === 1 ? "item" : "items"}
            </p>
            <button
              type="button"
              className="secondary filter-button"
              aria-expanded={filtering}
              aria-controls="filters"
              onClick={() => setFiltering(!filtering)}
            >
              <SlidersHorizontal aria-hidden="true" />
              Filter and sort{countFilters(filters) > 0 && ` (${countFilters(filters)})`}
            </button>
            <fieldset>
              <legend className="hidden">Group by</legend>
              <div className="choices">
                {Object.entries(VIEWS).map(([value, name]) => (
                  <label key={value}>
                    <input
                      type="radio"
                      name="view"
                      checked={view === value}
                      onChange={() => changeView(value as View)}
                    />
                    <span>{name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        )}

        {page.total > 0 && filtering && (
          <FilterPanel id="filters" filters={filters} options={options} onChange={changeFilters} />
        )}

        {page.found === 0 && (
          <div className="empty">
            <p>
              {query.search
                ? `Nothing matches “${query.search}”${countFilters(query.filters) > 0 ? " and your filters" : ""}.`
                : page.total > 0
                  ? "Nothing matches your filters."
                  : "Add the first piece of clothing you own."}
            </p>
            {query.search && (
              <Link href={`/items/new?brand=${encodeURIComponent(query.search)}`} onNavigate={remember}>
                Add “{query.search}”
              </Link>
            )}
            {!query.search && page.total === 0 && <Link href="/import">Or import a CSV file</Link>}
          </div>
        )}

        {sections(items, query.view).map((section) => (
          <section key={`${query.view}:${section.key}`} className="group">
            {section.title && <h2>{section.title}</h2>}
            <ul>
              {section.items.map((item) => (
                <li key={item.id}>
                  <ItemCard item={item} view={query.view} onNavigate={remember} />
                </li>
              ))}
            </ul>
          </section>
        ))}

        {failed && (
          <p className="error" role="alert">
            Couldn’t load more clothes. Check your connection and try again.
          </p>
        )}
        {hasMore && (
          <button ref={end} type="button" className="secondary more" onClick={() => load()}>
            Show more
          </button>
        )}
      </div>
    </>
  );
}

function ItemCard({ item, view, onNavigate }: { item: CardItem; view: View; onNavigate: () => void }) {
  const title = view === "brand" ? item.style || item.category : item.brand;
  const subtitle = view === "brand" ? item.style && item.category : item.style;

  return (
    <Link className="card" href={`/items/${item.id}`} onNavigate={onNavigate}>
      <span className="shot">
        {item.cover ? (
          // biome-ignore lint/performance/noImgElement: the image optimizer can't send the session cookie.
          <img src={`/photos/${item.cover}?size=thumb`} alt="" loading="lazy" />
        ) : (
          <span className="blank" aria-hidden="true">
            No photo
          </span>
        )}
        {item.size && (
          <span className="label">
            <span className="hidden">Size </span>
            {item.size}
          </span>
        )}
      </span>
      <span className="style">{title}</span>
      {subtitle && <span className="sub">{subtitle}</span>}
    </Link>
  );
}
