import { listItems } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { logOut } from "./actions";
import { Catalog } from "./catalog";

export default async function Home() {
  const user = await requireUser();
  const items = await listItems(user.id);

  return (
    <main className="page">
      <header className="top">
        <h1>My clothes</h1>
        <form action={logOut}>
          <button type="submit" className="link">
            Log out
          </button>
        </form>
      </header>
      <Catalog items={items} />
      <footer className="foot">
        <span>{user.email}</span>
        {items.length > 0 && <a href="/export">Export CSV</a>}
      </footer>
    </main>
  );
}
