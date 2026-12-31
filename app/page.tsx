import { listItems } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { logOut } from "./actions";
import { Catalog } from "./catalog";

export default async function Home() {
  const user = await requireUser();
  const items = await listItems(user.id);

  return (
    <main>
      <Catalog items={items} />
      <footer className="wrap foot">
        <span>{user.email}</span>
        {items.length > 0 && <a href="/export">Export CSV</a>}
        <form action={logOut}>
          <button type="submit" className="link">
            Log out
          </button>
        </form>
      </footer>
    </main>
  );
}
