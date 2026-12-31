import { describe, expect, test } from "vitest";
import { brandChoices, type Item, LIMITS, matches, parseItem, startingSize, toColour } from "./items";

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
    [{ colour: "Washed indigo" }, "Choose a colour."],
    [{ size: "Medium" }, "Choose a size."],
    [{ size: "US 9" }, "Choose a size."],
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

describe("colour and size lists", () => {
  test("accepts a listed colour and a size that suits the category", () => {
    expect(parseItem(form({ category: "Shoes", colour: "Navy", size: "US 9.5" }))).toMatchObject({
      item: { colour: "Navy", size: "US 9.5" },
    });
  });

  test("joins a trouser waist and length", () => {
    const jeans = { category: "Trousers and jeans", size: "W32" };
    expect(parseItem(form({ ...jeans, length: "L34" }))).toMatchObject({ item: { size: "W32 L34" } });
    expect(parseItem(form(jeans))).toMatchObject({ item: { size: "W32" } });
    expect(parseItem(form({ ...jeans, length: "L99" }))).toEqual({ error: "Choose a size." });
    expect(parseItem(form({ category: "Tops", size: "M", length: "L34" }))).toMatchObject({ item: { size: "M" } });
  });

  test("lets an edit keep its saved values, but not change to other unlisted ones", () => {
    const saved = { colour: "Washed indigo", size: "Medium tall" };
    expect(parseItem(form(saved), saved)).toMatchObject({ item: saved });
    expect(parseItem(form({ colour: "Teal-ish" }), saved)).toEqual({ error: "Choose a colour." });
  });

  test.each([
    ["navy", "Navy"],
    [" Gray ", "Grey"],
    ["Washed Navy", "Navy"],
    ["Black/White", ""],
    ["Washed indigo", ""],
    ["constructor", ""],
  ])("reads the shop colour %j as %j", (text, colour) => {
    expect(toColour(text)).toBe(colour);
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

describe("startingSize", () => {
  test("splits the size last used in the category", () => {
    expect(startingSize("Trousers and jeans", { "Trousers and jeans": "W32 L34" })).toEqual(["W32", "L34"]);
  });

  test.each<Record<string, string>>([{}, { Tops: "Medium-ish" }, { Shoes: "UK 9" }])(
    "is empty given %j",
    (lastSizes) => {
      expect(startingSize("Tops", lastSizes)).toEqual(["", ""]);
    },
  );
});

describe("brandChoices", () => {
  const brands = ["Acme", "acme", "Uniqlo"];

  test("offers each brand once before anything is typed", () => {
    expect(brandChoices(brands, "")).toEqual({ matching: ["acme", "Uniqlo"], added: "" });
  });

  test("narrows to what was typed, and offers it as a new brand", () => {
    expect(brandChoices(brands, " niq ")).toEqual({ matching: ["Uniqlo"], added: "niq" });
  });

  test("does not offer a brand the user already has in another case", () => {
    expect(brandChoices(brands, "UNIQLO")).toEqual({ matching: ["Uniqlo"], added: "" });
  });
});
