import { PAGE_SIZE, readQuery } from "@/lib/catalog";
import { listCatalog } from "@/lib/queries";
import { MAX_ITEMS } from "@/lib/quota";
import { getUser } from "@/lib/session";

const wholeNumber = (value: string | null) => (/^\d{1,9}$/.test(value ?? "") ? Number(value) : null);

/** More items for the catalog, as the user scrolls. */
export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  // Not a redirect, which the catalog's request would follow and then fail to read.
  const user = await getUser();
  if (!user) return new Response("Log in first", { status: 401, headers });

  const params = new URL(request.url).searchParams;
  const offset = wholeNumber(params.get("offset")) ?? 0;
  const limit = Math.min(wholeNumber(params.get("limit")) ?? PAGE_SIZE, MAX_ITEMS);
  const { items } = await listCatalog(user.id, readQuery(params), offset, limit);
  return Response.json(items, { headers });
}
