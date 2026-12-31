import type { ReactNode } from "react";
import { Logo } from "../logo";
import { BackLink } from "./back-link";

export function ItemPage({ children }: { children: ReactNode }) {
  return (
    <main>
      <header className="masthead item-header denim">
        <div className="wrap top">
          <Logo />
          <BackLink />
        </div>
      </header>
      <div className="item-page">{children}</div>
    </main>
  );
}
