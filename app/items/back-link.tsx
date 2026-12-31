"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useReturnToCatalog } from "./history";

export function BackLink() {
  const leave = useReturnToCatalog();

  return (
    <Link
      className="button light"
      href="/"
      onNavigate={(event) => {
        event.preventDefault();
        leave();
      }}
    >
      <ChevronLeft aria-hidden="true" />
      My clothes
    </Link>
  );
}
