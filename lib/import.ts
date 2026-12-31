import { parseCsv, type Row, unguard } from "./csv";
import { CATEGORIES, COLOURS, FITS, type ItemInput, LENGTHS, parseItem, sizesFor, toColour, toTags } from "./items";

/** The columns of an export, which an import reads back. */
export const COLUMNS = ["Brand", "Style", "Category", "Colour", "Size", "Fit", "Notes", "Bought on", "Tags"] as const;

/** Added to the file of skipped rows. An import ignores it, so that file can be corrected and imported. */
export const PROBLEM = "Problem";

export const MAX_IMPORT_BYTES = 8 * 1024 * 1024;
const MAX_ROWS = 10_000;
const MAX_COLUMNS = 100;
export const TOO_LARGE = "That file is too large. Split it into smaller files, each with the column names.";
// Other names for the columns.
const ALIASES: Partial<Record<(typeof COLUMNS)[number], string>> = { Colour: "Color" };

type Column = (typeof COLUMNS)[number];
export type Table = { header: string[]; rows: Row[] };
export type Skipped = { line: number; cells: string[]; reason: string };

const sameName = (name: string, column: string) => name.trim().toLowerCase() === column.toLowerCase();

function columnAt(header: string[], column: Column | typeof PROBLEM) {
  const at = header.findIndex((name) => sameName(name, column));
  const alias = column === PROBLEM ? undefined : ALIASES[column];
  return at >= 0 || !alias ? at : header.findIndex((name) => sameName(name, alias));
}

/** The named columns that an import leaves out. */
export function ignoredColumns(header: string[]) {
  const read = new Set(([...COLUMNS, PROBLEM] as const).map((column) => columnAt(header, column)));
  return header.filter((name, index) => name.trim() && !read.has(index)).map((name) => name.trim());
}

export function readTable(text: string): Table | { error: string } {
  // What decoding leaves behind when the file is in another encoding.
  if (text.includes("\uFFFD")) return { error: "Save the file as “CSV UTF-8”, then try again." };
  // The database can't store this, and no text file has it.
  if (text.includes("\0")) return { error: "This doesn't look like a CSV file." };
  // One more than the limit, for the header.
  const parsed = parseCsv(text, MAX_ROWS + 1, MAX_COLUMNS);
  if (parsed === "unclosed") return { error: "This file has a quoted value that isn’t closed properly." };
  if (parsed === "too large") return { error: TOO_LARGE };
  const [first, ...rows] = parsed;
  const header = first?.line === 1 ? first.cells : [];
  if (columnAt(header, "Brand") < 0 || columnAt(header, "Category") < 0) {
    return { error: "The first row must name the columns, including Brand and Category." };
  }
  if (rows.length === 0) return { error: "This file has no items in it." };
  return { header, rows };
}

const listed = (options: readonly string[], value: string) =>
  options.find((option) => option.toLowerCase() === value.toLowerCase()) ?? value;

// Spelled as the form spells them. Anything unknown is left as it is, for parseItem to refuse.
function canonical(values: Record<Column, string>) {
  const category = listed(CATEGORIES, values.Category);
  const sizes = sizesFor(category).flatMap((group) => group.sizes);
  const withLengths = sizes.flatMap((size) => LENGTHS.map((length) => `${size} ${length}`));
  const colour = values.Colour;
  // Only a single word, so that "Light blue" is not quietly shortened.
  const named = /^[a-z]+$/i.test(colour) ? toColour(colour) : "";
  const fit = Object.entries(FITS).find(([key, label]) =>
    [key, label.toLowerCase()].includes(values.Fit.toLowerCase()),
  );
  return {
    brand: values.Brand,
    style: values.Style,
    category,
    colour: named || listed(COLOURS, colour),
    size: listed([...sizes, ...withLengths], values.Size),
    fit: fit?.[0] ?? values.Fit,
    notes: values.Notes,
    bought_on: values["Bought on"],
    tags: toTags(values.Tags).sort().join(","),
  };
}

const lines = (text: string) => text.replace(/\r\n?/g, "\n").trim();

type Values = Record<Column, string>;

const valuesOf = (item: ItemInput): Values => ({
  Brand: item.brand,
  Style: item.style,
  Category: item.category,
  Colour: item.colour,
  Size: item.size,
  Fit: item.fit ?? "",
  Notes: item.notes,
  "Bought on": item.bought_on ?? "",
  Tags: item.tags.join(","),
});

const trimmed = (values: Values) =>
  Object.fromEntries(COLUMNS.map((column) => [column, lines(values[column])])) as Values;

// Items that agree on every column are the same. Stored items are respelled like rows of a file, because an
// old one may say "gray" where an import of it says "Grey". Tags count only when the file has them, so that an
// export from before there were tags still matches items that got some since.
const key = (values: Values, withTags: boolean) =>
  JSON.stringify(Object.values(canonical(trimmed(withTags ? values : { ...values, Tags: "" }))));

/**
 * Sorts a file's rows into items to add and rows to skip. A row is a duplicate when the user already has an
 * item like it. Each item accounts for one row, so two of the same garment can both be imported.
 */
export function planImport(table: Table, existing: ItemInput[], room: number, limit: string) {
  const columns = COLUMNS.map((column) => [column, columnAt(table.header, column)] as const);
  const withTags = columnAt(table.header, "Tags") >= 0;
  const owned = new Map<string, number>();
  for (const item of existing) {
    const same = key(valuesOf(item), withTags);
    owned.set(same, (owned.get(same) ?? 0) + 1);
  }

  const items: ItemInput[] = [];
  const skipped: Skipped[] = [];
  for (const { line, cells } of table.rows) {
    const values = trimmed(
      Object.fromEntries(columns.map(([column, index]) => [column, unguard(cells[index] ?? "")])) as Values,
    );
    const form = new FormData();
    for (const [name, value] of Object.entries(canonical(values))) form.set(name, value);
    const result = parseItem(form);
    const same = key(values, withTags);
    const count = owned.get(same) ?? 0;

    let reason = "";
    // A value under no column name would be lost, most likely the rest of one that has an unquoted comma.
    if (cells.some((value, index) => value.trim() && !table.header[index]?.trim())) {
      reason = "This row has a value outside the named columns. Put quotes around values with commas.";
    } else if (count > 0) {
      owned.set(same, count - 1);
      reason = "You already have this item.";
    } else if ("error" in result) reason = result.error;
    else if (items.length >= room) reason = limit;
    else items.push(result.item);

    if (reason) skipped.push({ line, cells, reason });
  }
  return { items, skipped };
}

/** The skipped rows with every column of the original file, and why each was skipped. */
export function skippedRows(header: string[], skipped: Skipped[]) {
  const problem = columnAt(header, PROBLEM);
  // Values past the last column name are kept too.
  const width = skipped.reduce((widest, row) => Math.max(widest, row.cells.length), header.length);
  const kept = Array.from({ length: width }, (_, index) => index).filter((index) => index !== problem);
  return [
    [...kept.map((index) => header[index] ?? ""), PROBLEM],
    ...skipped.map((row) => [...kept.map((index) => unguard(row.cells[index] ?? "")), row.reason]),
  ];
}
