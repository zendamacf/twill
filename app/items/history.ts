import { useRouter } from "next/navigation";

// Lasts until the page is reloaded. Null until an item's page is opened from the catalog.
let left: { scroll: number; items: number } | null = null;

/** `items` is how many the catalog has loaded, which it needs again to scroll as far. */
export function rememberScroll(items: number) {
  left = { scroll: window.scrollY, items };
}

/** How many items the catalog had loaded when it was left. */
export const rememberedItems = () => left?.items ?? 0;

// The browser restores it too early, while the shorter item page is still showing. Waiting a frame
// also puts this after the router's own scrolling.
export function restoreScroll() {
  if (left === null) return;
  const { scroll } = left;
  requestAnimationFrame(() => window.scrollTo(0, scroll));
}

/** So that the catalog opens at the top. */
export function forgetScroll() {
  left = null;
}

/** Leaves an item's page. Going back keeps the catalog's grouping and search, which are in its URL. */
export function useReturnToCatalog() {
  const router = useRouter();
  return () => {
    // A page opened from elsewhere has nothing to go back to.
    if (left === null) router.replace("/");
    else router.back();
  };
}
