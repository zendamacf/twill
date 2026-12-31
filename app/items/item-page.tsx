import type { ReactNode } from "react";
import { HomeLink } from "../home-link";
import { BackLink } from "./back-link";

export function ItemPage({ children }: { children: ReactNode }) {
  return (
    <main>
      <header className="masthead item-header denim">
        <div className="wrap top">
          <HomeLink />
          <BackLink />
        </div>
      </header>
      <div className="item-page">{children}</div>
    </main>
  );
}
