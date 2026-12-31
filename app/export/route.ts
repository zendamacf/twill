import { toCsv } from "@/lib/csv";
import { COLUMNS } from "@/lib/import";
import { FITS } from "@/lib/items";
import { listItems } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export async function GET() {
  const user = await requireUser();
  const items = await listItems(user.id);
  const rows = [
    [...COLUMNS],
    ...items.map((item) => [
      item.brand,
      item.style,
      item.category,
      item.colour,
      item.size,
      item.fit ? FITS[item.fit] : "",
      item.notes,
      item.bought_on ?? "",
      item.tags.join(", "),
    ]),
  ];

  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="clothes.csv"',
      "Cache-Control": "no-store",
    },
  });
}
