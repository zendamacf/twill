import type { items } from "./schema";

export const CATEGORIES = [
  "Tops",
  "Trousers and jeans",
  "Dresses and skirts",
  "Outerwear",
  "Shoes",
  "Underwear and socks",
  "Activewear",
  "Accessories",
  "Other",
] as const;

export const FITS = {
  small: "Runs small",
  true: "True to size",
  large: "Runs large",
} as const satisfies Record<NonNullable<(typeof items.$inferSelect)["fit"]>, string>;

type Row = typeof items.$inferSelect;

export type Fit = NonNullable<Row["fit"]>;

export type ItemInput = Pick<Row, "brand" | "style" | "category" | "colour" | "size" | "fit" | "notes" | "bought_on">;

export type Item = ItemInput & Pick<Row, "id"> & { photos: string[] };

export const MAX_PHOTOS = 6;

/** The longest side of a stored photo, in pixels. */
export const PHOTO_EDGE = 1200;

export const LIMITS = { brand: 80, style: 120, colour: 40, size: 40, notes: 1000 };

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900") return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export function parseItem(form: FormData): { item: ItemInput } | { error: string } {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const brand = text("brand");
  const style = text("style");
  const category = text("category");
  const colour = text("colour");
  const size = text("size");
  const fit = text("fit");
  const notes = text("notes");
  const boughtOn = text("bought_on");

  if (!brand) return { error: "Enter a brand." };
  for (const [name, limit] of Object.entries(LIMITS)) {
    if (text(name).length > limit) return { error: `Keep the ${name} under ${limit} characters.` };
  }
  if (!(CATEGORIES as readonly string[]).includes(category)) return { error: "Choose a category." };
  if (fit && !Object.hasOwn(FITS, fit)) return { error: "Choose how it fits." };
  if (boughtOn && !isDate(boughtOn)) return { error: "Enter a valid date." };

  return {
    item: {
      brand,
      style,
      category,
      colour,
      size,
      fit: (fit || null) as Fit | null,
      notes,
      bought_on: boughtOn || null,
    },
  };
}

export function matches(item: Item, query: string) {
  const text = [item.brand, item.style, item.category, item.colour, item.size, item.notes].join(" ").toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}
