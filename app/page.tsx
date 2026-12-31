import { PAGE_SIZE, readQuery } from "@/lib/catalog";
import { listCatalog, listFilterOptions } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { Catalog } from "./catalog";

export default async function Home({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const params = Object.entries(await searchParams).flatMap(([name, value]) =>
    [value ?? []].flat().map((one) => [name, one]),
  );
  const query = readQuery(new URLSearchParams(params));
  const [page, options] = await Promise.all([listCatalog(user.id, query, 0, PAGE_SIZE), listFilterOptions(user.id)]);

  return (
    <main>
      <Catalog page={page} query={query} options={options} email={user.email} />
    </main>
  );
}
