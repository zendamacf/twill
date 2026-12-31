import { describe, expect, test } from "vitest";
import { parseCsv, toCsv, unguard } from "./csv";

const parse = (text: string) => parseCsv(text, 10, 5);
const cells = (text: string) => {
  const rows = parse(text);
  return typeof rows === "string" ? rows : rows.map((row) => row.cells);
};

describe("parseCsv", () => {
  test("reads quotes, commas and line breaks", () => {
    expect(cells('\uFEFFa,b\r\n"x, ""y""","1\n2"\r')).toEqual([
      ["a", "b"],
      ['x, "y"', "1\n2"],
    ]);
  });

  test("leaves out blank rows, and still counts them", () => {
    expect(parse('a\n\n , \n"b\nc"\nd')).toEqual([
      { line: 1, cells: ["a"] },
      { line: 4, cells: ["b\nc"] },
      { line: 5, cells: ["d"] },
    ]);
  });

  test("reads semicolons when the header uses them", () => {
    expect(cells("a;b\n1,5;2")).toEqual([
      ["a", "b"],
      ["1,5", "2"],
    ]);
  });

  test("keeps a quote inside a plain value, and an empty last value", () => {
    expect(cells('5" heel,')).toEqual([['5" heel', ""]]);
  });

  test.each(['a\n"b', '"a"b'])("refuses the badly quoted %j", (text) => {
    expect(parse(text)).toBe("unclosed");
  });

  test.each(["a\n".repeat(11), ",".repeat(5)])("stops at a limit, given %j", (text) => {
    expect(parse(text)).toBe("too large");
  });

  test("reads any number of blank lines", () => {
    expect(cells(`a${"\n".repeat(100_000)}`)).toEqual([["a"]]);
  });

  test("reads back what toCsv writes", () => {
    const rows = [["=1+1", 'a "b"', "c,\nd", ""]];

    expect((cells(toCsv(rows)) as string[][]).map((row) => row.map(unguard))).toEqual(rows);
  });
});
