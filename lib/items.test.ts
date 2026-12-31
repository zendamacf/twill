import { describe, expect, test } from "vitest";
import { type Item, LIMITS, matches, parseItem } from "./items";

function form(fields: Record<string, string> = {}) {
  const data = new FormData();
  for (const [name, value] of Object.entries({ brand: "Acme", category: "Tops", ...fields })) data.set(name, value);
  return data;
}

describe("parseItem", () => {
  test("trims text and turns blank optional fields into null", () => {
    expect(parseItem(form({ brand: "  Acme ", style: " Oxford " }))).toEqual({
      item: {
        brand: "Acme",
        style: "Oxford",
        category: "Tops",
        colour: "",
        size: "",
        fit: null,
        notes: "",
        bought_on: null,
      },
    });
  });

  test("keeps a fit and a purchase date", () => {
    expect(parseItem(form({ fit: "small", bought_on: "2024-02-29" }))).toMatchObject({
      item: { fit: "small", bought_on: "2024-02-29" },
    });
  });

  test.each([
    [{ brand: " " }, "Enter a brand."],
    [{ category: "Hats" }, "Choose a category."],
    [{ fit: "toString" }, "Choose how it fits."],
    [{ bought_on: "2023-02-29" }, "Enter a valid date."],
    [{ bought_on: "2024-13-01" }, "Enter a valid date."],
    [{ bought_on: "1899-12-31" }, "Enter a valid date."],
    [{ bought_on: "1 May 2024" }, "Enter a valid date."],
  ])("rejects %j", (fields, error) => {
    expect(parseItem(form(fields))).toEqual({ error });
  });

  test.each(Object.entries(LIMITS))("limits %s to %i characters", (name, limit) => {
    expect(parseItem(form({ [name]: "a".repeat(limit) }))).toHaveProperty("item");
    expect(parseItem(form({ [name]: "a".repeat(limit + 1) }))).toEqual({
      error: `Keep the ${name} under ${limit} characters.`,
    });
  });
});

describe("matches", () => {
  const item: Item = {
    id: "1",
    brand: "Acme",
    style: "Oxford shirt",
    category: "Tops",
    colour: "Navy",
    size: "M",
    fit: null,
    notes: "Wedding",
    bought_on: null,
    photos: [],
  };

  test("needs every word, in any field and any case", () => {
    expect(matches(item, "NAVY acme wedd")).toBe(true);
    expect(matches(item, "navy boots")).toBe(false);
  });

  test("matches everything when the search is empty", () => {
    expect(matches(item, "")).toBe(true);
  });
});
