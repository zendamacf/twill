import { describe, expect, test } from "vitest";
import { COLUMNS, ignoredColumns, planImport, readTable, skippedRows, type Table } from "./import";
import type { ItemInput } from "./items";

const item: ItemInput = {
  brand: "Acme",
  style: "",
  category: "Tops",
  colour: "",
  size: "",
  fit: null,
  notes: "",
  bought_on: null,
  tags: [],
};

const table = (...rows: string[]) => readTable([COLUMNS.join(","), ...rows].join("\n")) as Table;
const plan = (rows: Table, existing: ItemInput[] = [], room = 100) => planImport(rows, existing, room, "Full.");

describe("readTable", () => {
  test.each([
    "",
    "Brand,Size\nAcme,M",
    "\nBrand,Category\nAcme,Tops",
    "Brand,Category\n,\n",
    'Brand,Category\n"',
    "Brand,Category\n\uFFFD,Tops",
    "Brand,Category\nA\0,Tops",
    `Brand,Category\n${"A,Tops\n".repeat(10_001)}`,
  ])("refuses %j", (text) => {
    expect(readTable(text)).toHaveProperty("error");
  });
});

describe("planImport", () => {
  test("accepts other spellings of the listed choices", () => {
    const rows = table("Acme,Jeans,trousers and jeans,gray,w32 l34,runs large,,2024-02-29");

    expect(plan(rows).items).toEqual([
      {
        ...item,
        style: "Jeans",
        category: "Trousers and jeans",
        colour: "Grey",
        size: "W32 L34",
        fit: "large",
        bought_on: "2024-02-29",
      },
    ]);
  });

  test("skips invalid rows with their row number and reason", () => {
    const rows = table(",,Tops", "Acme,,Hats", "Acme,,Tops,Light blue", "Acme,,Tops,,,,,31/12/2024");

    expect(plan(rows).skipped.map(({ line, reason }) => [line, reason])).toEqual([
      [2, "Enter a brand."],
      [3, "Choose a category."],
      [4, "Choose a colour."],
      [5, "Enter a valid date."],
    ]);
  });

  test("skips one row for each item the user already has", () => {
    const rows = table("Acme,,Tops", "Acme,,Tops", "Acme,,Tops");

    const result = plan(rows, [item, item]);

    expect(result.items).toEqual([item]);
    expect(result.skipped.map((row) => row.reason)).toEqual(Array(2).fill("You already have this item."));
  });

  test("knows an exported item with old choices and Windows line breaks", () => {
    const old = { ...item, colour: "Teal", size: "Medium", fit: "small" as const, notes: "a\r\nb" };

    expect(plan(table('Acme,,Tops,Teal,Medium,Runs small,"a\nb",'), [old]).skipped[0].reason).toBe(
      "You already have this item.",
    );
  });

  test.each(["constructor", "toString", "__proto__"])("skips the category %j", (category) => {
    expect(plan(table(`Acme,,${category}`)).skipped[0].reason).toBe("Choose a category.");
  });

  test("knows an item stored with another spelling, however the file spells it", () => {
    const old = { ...item, colour: "gray", size: "m" };

    for (const row of ["Acme,,Tops,gray,m", "Acme,,Tops,Grey,M"]) {
      expect(plan(table(row), [old]).skipped[0].reason).toBe("You already have this item.");
    }
  });

  test("reads tags, and compares them in any order", () => {
    const tagged = { ...item, tags: ["work", "linen"] };

    expect(plan(table('Acme,,Tops,,,,,,"Work, linen"')).items).toEqual([{ ...item, tags: ["linen", "work"] }]);
    expect(plan(table('Acme,,Tops,,,,,,"linen, work"'), [tagged]).items).toEqual([]);
    expect(plan(table("Acme,,Tops"), [tagged]).items).toEqual([item]);
  });

  test("knows a tagged item in a file from before there were tags", () => {
    const old = readTable("Brand,Category\nAcme,Tops") as Table;

    expect(plan(old, [{ ...item, tags: ["work"] }]).skipped[0].reason).toBe("You already have this item.");
  });

  test("skips a row with a value outside the named columns, and keeps the value", () => {
    const rows = table("Acme,,Tops,,,,soft,,,warm");
    const result = plan(rows);

    expect(result.items).toEqual([]);
    expect(skippedRows(rows.header, result.skipped)[1]).toContain("warm");
    // The file of skipped rows is refused again until the value is moved.
    const again = { header: [...rows.header, ""], rows: rows.rows };
    expect(plan(again).items).toEqual([]);
  });

  test("reads Color as Colour, and names the columns it leaves out", () => {
    const rows = readTable("Brand;Category;Color;Shelf;Problem\nAcme;Tops;Navy;3;x") as Table;

    expect(plan(rows).items).toMatchObject([{ colour: "Navy" }]);
    expect(ignoredColumns(rows.header)).toEqual(["Shelf"]);
  });

  test("skips rows there is no room for", () => {
    expect(plan(table("A,,Tops", "B,,Tops"), [], 1).skipped).toMatchObject([{ line: 3, reason: "Full." }]);
  });
});

test("lists skipped rows with all their columns and one problem column", () => {
  const header = ["Brand", "Problem", "Shelf"];

  expect(skippedRows(header, [{ line: 2, cells: ["'=A", "Old", "3"], reason: "New" }])).toEqual([
    ["Brand", "Shelf", "Problem"],
    ["=A", "3", "New"],
  ]);
});
