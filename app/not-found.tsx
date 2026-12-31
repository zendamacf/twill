import Link from "next/link";
import { HomeLink } from "./home-link";

export default function NotFound() {
  return (
    <main>
      <header className="masthead denim">
        <div className="wrap top">
          <HomeLink />
        </div>
      </header>
      <div className="wrap empty">
        <h1>Page not found</h1>
        <p>The link is wrong, or the item was deleted.</p>
        <Link href="/">See your clothes</Link>
      </div>
    </main>
  );
}
