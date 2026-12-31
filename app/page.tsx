import { listItems } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { Catalog } from "./catalog";

export default async function Home() {
  const user = await requireUser();
  const items = await listItems(user.id);

  return (
    <main>
      <Catalog items={items} email={user.email} />
    </main>
  );
}
