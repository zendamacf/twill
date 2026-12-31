// What a spreadsheet takes for the start of a formula.
const FORMULA = /^[=+\-@\t\r]/;

function cell(value: string) {
  // A spreadsheet runs such a value. The apostrophe keeps it as text.
  const text = FORMULA.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Removes the apostrophe that writing a CSV adds. */
export const unguard = (value: string) =>
  value.startsWith("'") && FORMULA.test(value.slice(1)) ? value.slice(1) : value;

// The byte order mark makes Excel read the file as UTF-8.
export const toCsv = (rows: string[][]) => `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;

// Where a quoted value's closing quote is, or -1. Two quotes together are one quote in the value.
function closingQuote(text: string, from: number) {
  let at = text.indexOf('"', from);
  while (at >= 0 && text[at + 1] === '"') at = text.indexOf('"', at + 2);
  return at;
}

export type Row = { line: number; cells: string[] };

/**
 * The rows of a CSV file that aren't blank, numbered as a spreadsheet shows them. "unclosed" means a quoted
 * value is never closed or has text after it. Reading stops with "too large" past either limit, before a file
 * of many tiny values can fill the memory.
 */
export function parseCsv(text: string, maxRows: number, maxColumns: number): Row[] | "unclosed" | "too large" {
  const rows: Row[] = [];
  let cells: string[] = [];
  let line = 1;
  let at = text.startsWith("\uFEFF") ? 1 : 0;
  // Spreadsheets in some countries separate with semicolons. No column name has either mark.
  const [header = ""] = text.slice(at, at + 1000).split(/[\r\n]/, 1);
  const separator = header.includes(";") && !header.includes(",") ? ";" : ",";
  // Matches what ends a value. A value too large for one pattern is why quotes are not matched by one.
  const end = new RegExp(`${separator}|\\r\\n|\\r|\\n|$`, "g");

  while (at < text.length || cells.length > 0) {
    const quoted = text[at] === '"';
    const close = quoted ? closingQuote(text, at + 1) : -1;
    if (quoted && close < 0) return "unclosed";
    end.lastIndex = quoted ? close + 1 : at;
    const found = end.exec(text) as RegExpExecArray;
    if (quoted && found.index !== close + 1) return "unclosed";
    cells.push(quoted ? text.slice(at + 1, close).replaceAll('""', '"') : text.slice(at, found.index));
    if (cells.length > maxColumns) return "too large";
    at = end.lastIndex;
    if (found[0] !== separator) {
      if (cells.some((value) => value.trim())) rows.push({ line, cells });
      if (rows.length > maxRows) return "too large";
      cells = [];
      line += 1;
    }
  }
  return rows;
}
