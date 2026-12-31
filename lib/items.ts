// Scripts load this file directly with Node, so import only types here, and use no TypeScript that needs compiling.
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

export const COLOURS = [
  "Black",
  "White",
  "Cream",
  "Beige",
  "Tan",
  "Brown",
  "Grey",
  "Navy",
  "Blue",
  "Green",
  "Olive",
  "Yellow",
  "Orange",
  "Red",
  "Burgundy",
  "Pink",
  "Purple",
  "Silver",
  "Gold",
  "Multicolour",
] as const;

// Other names that shops use for the colours above.
const COLOUR_NAMES: Record<string, (typeof COLOURS)[number]> = {
  gray: "Grey",
  charcoal: "Grey",
  ivory: "Cream",
  ecru: "Cream",
  khaki: "Olive",
  maroon: "Burgundy",
  multi: "Multicolour",
  multicolor: "Multicolour",
};

/** The listed colour that a shop's description means, or "" when that isn't clear. */
export function toColour(text: string) {
  const find = (word: string) =>
    COLOURS.find((colour) => colour.toLowerCase() === word) ??
    (Object.hasOwn(COLOUR_NAMES, word) ? COLOUR_NAMES[word] : undefined);
  const lower = text.trim().toLowerCase();
  const found = new Set((find(lower) ? [lower] : lower.split(/[^a-z]+/)).flatMap((word) => find(word) ?? []));
  // Two different colours could mean either one.
  return found.size === 1 ? [...found][0] : "";
}

type SizeGroup = { label: string; sizes: string[] };

const range = (from: number, to: number, step = 1) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) => from + index * step);

const LETTERS = { label: "Letter", sizes: ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL"] };
const NUMBERS = { label: "Number", sizes: range(4, 24, 2).map(String) };
const WAIST = { label: "Waist", sizes: range(24, 44).map((size) => `W${size}`) };
const ONE_SIZE = { label: "Other", sizes: ["One size"] };
// Shoe numbers mean different things in each system, so each size names its own.
const shoes = (system: string, from: number, to: number, step: number) => ({
  label: system,
  sizes: range(from, to, step).map((size) => `${system} ${size}`),
});

const SIZES: Record<(typeof CATEGORIES)[number], SizeGroup[]> = {
  Tops: [LETTERS, NUMBERS, ONE_SIZE],
  "Trousers and jeans": [WAIST, LETTERS, NUMBERS, ONE_SIZE],
  "Dresses and skirts": [LETTERS, NUMBERS, ONE_SIZE],
  Outerwear: [LETTERS, NUMBERS, ONE_SIZE],
  Shoes: [shoes("US", 4, 15, 0.5), shoes("UK", 3, 14, 0.5), shoes("EU", 35, 49, 1)],
  "Underwear and socks": [LETTERS, NUMBERS, ONE_SIZE],
  Activewear: [LETTERS, NUMBERS, ONE_SIZE],
  Accessories: [ONE_SIZE, LETTERS],
  Other: [ONE_SIZE, LETTERS, NUMBERS],
};

export function sizesFor(category: string): SizeGroup[] {
  // Only its own keys: a category from a file could be "constructor".
  return Object.hasOwn(SIZES, category) ? SIZES[category as keyof typeof SIZES] : [];
}

/** Every listed size once, from small to large within each system. */
export const ALL_SIZES = [
  ...new Set([LETTERS, NUMBERS, WAIST, ONE_SIZE, ...SIZES.Shoes].flatMap((group) => group.sizes)),
];

export const LENGTHS = range(26, 38).map((length) => `L${length}`);

/** Whether a length can be added to this size, as with jeans sold by waist and leg. */
export function takesLength(category: string, size: string) {
  return category === "Trousers and jeans" && WAIST.sizes.includes(size);
}

/** Splits "W32 L34" into its waist and length. Any other size has no length. */
export function splitSize(size: string): [string, string] {
  const match = /^(W\d+) (L\d+)$/.exec(size);
  return match ? [match[1], match[2]] : [size, ""];
}

export function isSize(category: string, size: string) {
  const [waist, length] = splitSize(size);
  if (length) return takesLength(category, waist) && LENGTHS.includes(length);
  return sizesFor(category).some((group) => group.sizes.includes(size));
}

/** The waist or size, and the length, to start a new item with: those last used in its category. */
export function startingSize(category: string, lastSizes: Record<string, string>): [string, string] {
  const last = lastSizes[category] ?? "";
  // A size from before these were lists is not offered again.
  return isSize(category, last) ? splitSize(last) : ["", ""];
}

/**
 * The brands to offer for what has been typed, one for each spelling that differs by more than case.
 * `added` is the typed brand when the user doesn't have it yet, and "" otherwise.
 */
export function brandChoices(brands: string[], typed: string) {
  const unique = [...new Map(brands.map((brand) => [brand.toLowerCase(), brand])).values()];
  const text = typed.trim();
  const lower = text.toLowerCase();
  const matching = unique.filter((brand) => brand.toLowerCase().includes(lower));
  const added = matching.some((brand) => brand.toLowerCase() === lower) ? "" : text;
  return { matching, added };
}

export const FITS = {
  small: "Runs small",
  true: "True to size",
  large: "Runs large",
} as const satisfies Record<NonNullable<(typeof items.$inferSelect)["fit"]>, string>;

type Row = typeof items.$inferSelect;

export type Fit = NonNullable<Row["fit"]>;

export type ItemInput = Pick<
  Row,
  "brand" | "style" | "category" | "colour" | "size" | "fit" | "notes" | "bought_on" | "tags"
>;

export type Item = ItemInput & Pick<Row, "id"> & { photos: string[] };

export const MAX_PHOTOS = 6;

/** The longest side of a stored photo, in pixels. */
export const PHOTO_EDGE = 800;

export const LIMITS = { brand: 80, style: 120, notes: 1000 };

export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 30;

/** The tags in a list with commas, in lower case and once each. */
export const toTags = (text: string) => [
  ...new Set(
    text
      .split(",")
      .map((tag) => tag.trim().replace(/\s+/g, " ").toLowerCase())
      .filter(Boolean),
  ),
];

export function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900") return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** `saved` is the item being edited: it may keep a colour or size from before these were lists. */
export function parseItem(
  form: FormData,
  saved?: Pick<ItemInput, "colour" | "size">,
): { item: ItemInput } | { error: string } {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const brand = text("brand");
  const style = text("style");
  const category = text("category");
  const colour = text("colour");
  const picked = text("size");
  const length = text("length");
  const size = length && takesLength(category, picked) ? `${picked} ${length}` : picked;
  const fit = text("fit");
  const notes = text("notes");
  const boughtOn = text("bought_on");
  const tags = toTags(text("tags"));

  if (!brand) return { error: "Enter a brand." };
  for (const [name, limit] of Object.entries(LIMITS)) {
    if (text(name).length > limit) return { error: `Keep the ${name} under ${limit} characters.` };
  }
  if (!(CATEGORIES as readonly string[]).includes(category)) return { error: "Choose a category." };
  if (colour && colour !== saved?.colour && !(COLOURS as readonly string[]).includes(colour)) {
    return { error: "Choose a colour." };
  }
  if (size && size !== saved?.size && !isSize(category, size)) return { error: "Choose a size." };
  if (fit && !Object.hasOwn(FITS, fit)) return { error: "Choose how it fits." };
  if (boughtOn && !isDate(boughtOn)) return { error: "Enter a valid date." };
  if (tags.length > MAX_TAGS) return { error: `Add up to ${MAX_TAGS} tags.` };
  if (tags.some((tag) => tag.length > MAX_TAG_LENGTH)) {
    return { error: `Keep each tag under ${MAX_TAG_LENGTH} characters.` };
  }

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
      tags,
    },
  };
}
