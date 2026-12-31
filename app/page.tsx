import { PAGE_SIZE, readQuery } from "@/lib/catalog";
import { listCatalog } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { Catalog } from "./catalog";

export default async function Home({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const params = Object.entries(await searchParams).flatMap(([name, value]) =>
    [value ?? []].flat().map((one) => [name, one]),
  );
  const query = readQuery(new URLSearchParams(params));
  const page = await listCatalog(user.id, query, 0, PAGE_SIZE);

  return (
    <main>
      <Catalog page={page} query={query} email={user.email} />
    </main>
  );
}
