import { type ComponentProps, createElement, type MouseEvent } from "react";
import { afterEach, vi } from "vitest";

// Component tests start with "@vitest-environment jsdom". The other tests have no page.
if (typeof document !== "undefined") {
  const { cleanup } = await import("@testing-library/react");
  afterEach(cleanup);
  // jsdom has no layout, so it can't scroll.
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
}

// Next's own link needs its router. This one only reports the click.
vi.mock("next/link", () => ({
  default: ({ onNavigate, ...props }: ComponentProps<"a"> & { onNavigate?: (event: MouseEvent) => void }) => {
    const onClick = (event: MouseEvent) => {
      event.preventDefault();
      onNavigate?.(event);
    };
    return createElement("a", { ...props, onClick });
  },
}));
