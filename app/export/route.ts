import { FITS } from "@/lib/items";
import { listItems } from "@/lib/queries";
import { requireUser } from "@/lib/session";

function cell(value: string) {
  // A spreadsheet runs a value that starts like this as a formula. The apostrophe keeps it as text.
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export async function GET() {
  const user = await requireUser();
  const items = await listItems(user.id);
  const rows = [
    ["Brand", "Style", "Category", "Colour", "Size", "Fit", "Notes", "Bought on"],
    ...items.map((item) => [
      item.brand,
      item.style,
      item.category,
      item.colour,
      item.size,
      item.fit ? FITS[item.fit] : "",
      item.notes,
      item.bought_on ?? "",
    ]),
  ];
  // The byte order mark makes Excel read the file as UTF-8.
  const csv = `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="clothes.csv"',
      "Cache-Control": "no-store",
    },
  });
}
