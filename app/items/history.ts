import { useRouter } from "next/navigation";

// Lasts until the page is reloaded. Null until an item's page is opened from the catalog.
let scroll: number | null = null;

export function rememberScroll() {
  scroll = window.scrollY;
}

// The browser restores it too early, while the shorter item page is still showing. Waiting a frame
// also puts this after the router's own scrolling.
export function restoreScroll() {
  const y = scroll;
  if (y !== null) requestAnimationFrame(() => window.scrollTo(0, y));
}

/** So that the catalog opens at the top. */
export function forgetScroll() {
  scroll = null;
}

/** Leaves an item's page. Going back keeps the catalog's grouping and search, which are in its URL. */
export function useReturnToCatalog() {
  const router = useRouter();
  return () => {
    // A page opened from elsewhere has nothing to go back to.
    if (scroll === null) router.replace("/");
    else router.back();
  };
}
