"use client";

import Link from "next/link";
import { forgetScroll } from "./items/history";
import { Logo } from "./logo";

export function HomeLink({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link
      className="home"
      href="/"
      onNavigate={() => {
        forgetScroll();
        onNavigate?.();
      }}
    >
      <Logo />
    </Link>
  );
}
