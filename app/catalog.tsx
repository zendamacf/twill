"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { CATEGORIES, type Item, matches } from "@/lib/items";
import { AccountMenu } from "./account-menu";
import { HomeLink } from "./home-link";
import { rememberScroll, restoreScroll } from "./items/history";

const VIEWS = { category: "Category", brand: "Brand" } as const;

type View = keyof typeof VIEWS;

// Defined outside the component, so that it runs only when the field first appears.
const focus = (input: HTMLInputElement | null) => input?.focus();

// Items arrive sorted by brand, so each category section is in brand order too.
function sections(items: Item[], view: View) {
  if (view === "brand") {
    const groups = Map.groupBy(items, (item) => item.brand.toLowerCase());
    return [...groups].map(([key, group]) => ({ key, title: group[0].brand, items: group }));
  }
  const groups = Map.groupBy(items, (item) => item.category);
  return CATEGORIES.flatMap((name) => {
    const group = groups.get(name);
    return group ? [{ key: name, title: name, items: group }] : [];
  });
}

// Kept in the URL, so that coming back from an item shows the catalog as it was.
function remember(view: View, query: string) {
  const params = new URLSearchParams();
  if (view !== "category") params.set("view", view);
  if (query) params.set("q", query);
  window.history.replaceState(null, "", params.size ? `?${params}` : "/");
}

export function Catalog({ items, email }: { items: Item[]; email: string }) {
  const params = useSearchParams();
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  const [searching, setSearching] = useState(() => params.has("q"));
  const [view, setView] = useState<View>(() => (params.get("view") === "brand" ? "brand" : "category"));
  // Only the button moves focus to the field, so that coming back doesn't raise a phone's keyboard.
  const [focusSearch, setFocusSearch] = useState(false);
  const searchButton = useRef<HTMLButtonElement>(null);

  useLayoutEffect(restoreScroll, []);

  const search = query.trim();
  const found = search ? items.filter((item) => matches(item, search)) : items;

  function changeQuery(next: string) {
    setQuery(next);
    remember(view, next);
  }

  function changeView(next: View) {
    setView(next);
    remember(next, query);
  }

  function openSearch() {
    setSearching(true);
    setFocusSearch(true);
  }

  // Closing clears the search, so that nothing stays filtered out of sight.
  function closeSearch() {
    setSearching(false);
    changeQuery("");
  }

  // Already on the catalog, so the logo has to reset it: the URL alone doesn't.
  function reset() {
    setSearching(false);
    setQuery("");
    setView("category");
    window.scrollTo(0, 0);
  }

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
              value={query}
              onChange={(event) => changeQuery(event.target.value)}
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
            <Link className="button light" href="/items/new" onNavigate={rememberScroll}>
              Add item
            </Link>
            <AccountMenu email={email} canExport={items.length > 0} />
          </div>
        </div>
      </header>

      <div className="wrap">
        <h1 className="hidden">My clothes</h1>

        {items.length > 0 && (
          <div className="summary">
            <p role="status">
              {found.length < items.length ? `${found.length} of ${items.length}` : items.length}{" "}
              {items.length === 1 ? "item" : "items"}
            </p>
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

        {found.length === 0 && (
          <div className="empty">
            <p>{search ? `Nothing matches “${search}”.` : "Add the first piece of clothing you own."}</p>
            {!search && items.length === 0 && <Link href="/import">Or import a CSV file</Link>}
            {search && (
              <Link href={`/items/new?brand=${encodeURIComponent(search)}`} onNavigate={rememberScroll}>
                Add “{search}”
              </Link>
            )}
          </div>
        )}

        {sections(found, view).map((section) => (
          <section key={`${view}:${section.key}`} className="group">
            <h2>{section.title}</h2>
            <ul>
              {section.items.map((item) => (
                <li key={item.id}>
                  <ItemCard item={item} view={view} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

function ItemCard({ item, view }: { item: Item; view: View }) {
  const title = view === "category" ? item.brand : item.style || item.category;
  const subtitle = view === "category" ? item.style : item.style && item.category;

  return (
    <Link className="card" href={`/items/${item.id}`} onNavigate={rememberScroll}>
      <span className="shot">
        {item.photos[0] ? (
          // biome-ignore lint/performance/noImgElement: the image optimizer can't send the session cookie.
          <img src={`/photos/${item.photos[0]}?size=thumb`} alt="" loading="lazy" />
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
