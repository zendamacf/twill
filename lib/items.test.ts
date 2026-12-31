import { describe, expect, test } from "vitest";
import {
  comboboxChoices,
  LIMITS,
  MAX_TAG_LENGTH,
  MAX_TAGS,
  parseItem,
  splitSize,
  startingSize,
  toColour,
} from "./items";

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
        tags: [],
      },
    });
  });

  test("keeps a fit and a purchase date", () => {
    expect(parseItem(form({ fit: "small", bought_on: "2024-02-29" }))).toMatchObject({
      item: { fit: "small", bought_on: "2024-02-29" },
    });
  });

  test("cleans up the tags", () => {
    expect(parseItem(form({ tags: " Summer,work  wear,, summer " }))).toMatchObject({
      item: { tags: ["summer", "work wear"] },
    });
  });

  test("limits the number of tags and their length", () => {
    const many = (count: number) => Array.from({ length: count }, (_, index) => `t${index}`).join();

    expect(parseItem(form({ tags: many(MAX_TAGS) }))).toHaveProperty("item");
    expect(parseItem(form({ tags: many(MAX_TAGS + 1) }))).toHaveProperty("error");
    expect(parseItem(form({ tags: "a".repeat(MAX_TAG_LENGTH + 1) }))).toHaveProperty("error");
  });

  test.each([
    [{ brand: " " }, "Enter a brand."],
    [{ category: "Hats" }, "Choose a category."],
    [{ fit: "toString" }, "Choose how it fits."],
    [{ colour: "Washed indigo" }, "Choose a colour."],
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
    expect(parseItem(form({ ...jeans, length: "L99" }))).toEqual({ error: "Choose a length." });
    expect(parseItem(form({ category: "Tops", size: "M", length: "L34" }))).toMatchObject({ item: { size: "M" } });
  });

  test.each([
    ["Tops", " 15.5 ", "15.5"],
    ["Outerwear", "42R", "42R"],
    ["Shoes", "EU 42.5", "EU 42.5"],
    ["Shoes", "eu 42", "EU 42"],
    ["Tops", "m", "M"],
    ["Accessories", "ONE SIZE", "One size"],
    ["Trousers and jeans", "w32 l34", "W32 L34"],
    ["Trousers and jeans", "W50 L34", "W50 L34"],
  ])("in %s, saves the typed size %j as %j", (category, size, saved) => {
    expect(parseItem(form({ category, size }))).toMatchObject({ item: { size: saved } });
  });

  test("keeps a size that no list has whole, so that an edit does not lose part of it", () => {
    expect(splitSize("Trousers and jeans", "W32 L34")).toEqual(["W32", "L34"]);
    expect(splitSize("Trousers and jeans", "W50 L34")).toEqual(["W50 L34", ""]);
    expect(splitSize("Tops", "W32 L34")).toEqual(["W32 L34", ""]);
  });

  test("lets an edit keep its saved values, but not change to other unlisted colours", () => {
    const saved = { colour: "Washed indigo", size: "Medium tall, but short in the arms" };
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

describe("startingSize", () => {
  test("splits the size last used in the category", () => {
    expect(startingSize("Trousers and jeans", { "Trousers and jeans": "W32 L34" })).toEqual(["W32", "L34"]);
  });

  test("offers a typed size again", () => {
    expect(startingSize("Outerwear", { Outerwear: "42R" })).toEqual(["42R", ""]);
  });

  test.each<Record<string, string>>([{}, { Shoes: "UK 9" }])("is empty given %j", (lastSizes) => {
    expect(startingSize("Tops", lastSizes)).toEqual(["", ""]);
  });
});

describe("comboboxChoices", () => {
  const brands = [{ label: "", options: ["Acme", "acme", "Uniqlo"] }];

  test("offers each option once before anything is typed", () => {
    expect(comboboxChoices(brands, "")).toEqual({
      matching: [{ label: "", options: ["acme", "Uniqlo"] }],
      added: "",
    });
  });

  test("narrows to what was typed, and offers it as a new option", () => {
    expect(comboboxChoices(brands, " niq ")).toEqual({
      matching: [{ label: "", options: ["Uniqlo"] }],
      added: "niq",
    });
  });

  test("does not offer an option that is listed in another case", () => {
    expect(comboboxChoices(brands, "UNIQLO").added).toBe("");
  });

  test("leaves out the groups that have no match", () => {
    const sizes = [
      { label: "Letter", options: ["S", "M"] },
      { label: "Number", options: ["8", "10"] },
    ];

    expect(comboboxChoices(sizes, "1").matching).toEqual([{ label: "Number", options: ["10"] }]);
  });
});
