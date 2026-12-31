// Runs against a real database: see "Test" in the README.
import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { CatalogPage, CatalogQuery } from "./catalog";
import { db } from "./db";
import { type Filters, NO_FILTERS } from "./filters";
import {
  getItem,
  getPhoto,
  getSavedChoices,
  hasPhoto,
  importItems,
  insertItem,
  lastSizes,
  listBrands,
  listCatalog,
  listFilterOptions,
  listItems,
  listTags,
  previewImport,
  removeItem,
  updateItem,
} from "./queries";
import { items, users } from "./schema";

// Small limits, so that reaching them is quick.
vi.mock("./quota", async (original) => ({
  ...(await original<typeof import("./quota")>()),
  MAX_ITEMS: 4,
  MAX_PHOTO_STORAGE: 1000,
}));

const item = {
  brand: "A",
  style: "",
  category: "Tops",
  colour: "",
  size: "",
  fit: null,
  notes: "",
  bought_on: null,
  tags: [],
};
const photo = (bytes: number) => ({ image: Buffer.alloc(bytes), thumb: Buffer.alloc(1) });
const created: string[] = [];

async function newUser() {
  const [{ id }] = await db
    .insert(users)
    .values({ email: `${randomUUID()}@example.com`, passwordHash: "x" })
    .returning({ id: users.id });
  created.push(id);
  return id;
}

const names = (page: CatalogPage) => page.items.map((found) => found.style);
const versionOf = async (userId: string, id: string) => (await getItem(userId, id))?.version ?? "";

afterAll(async () => {
  // Deleting a user deletes their items and photos.
  await db.delete(users).where(inArray(users.id, created));
  await db.$client.end();
});

describe("one user and another's item", () => {
  let owner: string;
  let other: string;
  let id: string;
  let photoId: string;

  beforeAll(async () => {
    owner = await newUser();
    other = await newUser();
    await insertItem(owner, { ...item, tags: ["work"] }, [photo(10)]);
    const [saved] = await listItems(owner);
    id = saved.id;
    photoId = saved.photos[0];
  });

  test("cannot read it", async () => {
    expect(await listItems(other)).toEqual([]);
    expect(await listCatalog(other, { view: "category", search: "", filters: NO_FILTERS }, 0, 10)).toEqual({
      items: [],
      found: 0,
      total: 0,
    });
    expect(await getItem(other, id)).toBeNull();
    expect(await listBrands(other)).toEqual([]);
    expect(await listFilterOptions(other)).toEqual({ categories: [], colours: [], sizes: [] });
    expect(await listTags(other)).toEqual([]);
    expect(await lastSizes(other)).toEqual({});
    expect(await getItem(owner, id)).toMatchObject({ id, photos: [photoId] });
    expect(await getSavedChoices(other, id)).toBeUndefined();
    expect(await getPhoto(other, photoId, "image")).toBeNull();
    expect(await getPhoto(other, photoId, "thumb")).toBeNull();
    expect(await hasPhoto(other, photoId)).toBe(false);
    expect(await hasPhoto(owner, photoId)).toBe(true);
  });

  test("cannot change or delete it", async () => {
    expect(await updateItem(other, id, { ...item, brand: "B" }, [], await versionOf(owner, id))).toBe("missing");
    await removeItem(other, id);

    expect(await listItems(owner)).toMatchObject([{ brand: "A", photos: [photoId] }]);
  });

  test("cannot take its photo", async () => {
    await insertItem(other, item, [photoId]);

    expect((await listItems(other))[0].photos).toEqual([]);
    expect(await getPhoto(owner, photoId, "image")).not.toBeNull();
  });
});

test("remembers the newest size in each category", async () => {
  const user = await newUser();
  for (const [category, size] of [
    ["Tops", "S"],
    ["Tops", "M"],
    ["Tops", ""],
    ["Shoes", "UK 9"],
  ]) {
    await insertItem(user, { ...item, category, size }, []);
  }

  expect(await lastSizes(user)).toEqual({ Tops: "M", Shoes: "UK 9" });
});

describe("listCatalog", () => {
  let user: string;
  const list = async (query: Partial<CatalogQuery>, offset = 0, limit = 10) =>
    listCatalog(user, { view: "category", search: "", filters: NO_FILTERS, ...query }, offset, limit);

  beforeAll(async () => {
    user = await newUser();
    await db.insert(items).values(
      [
        { brand: "b", style: "1", category: "Shoes", colour: "Navy" },
        { brand: "B", style: "2", category: "Tops", colour: "Navy", notes: "100% wool" },
        { brand: "A", style: "3", category: "Shoes", size: "W32_L34" },
        { brand: "C", style: "4", category: "Tops" },
      ].map((values) => ({ ...item, ...values, userId: user })),
    );
  });

  test("keeps each group together, in order", async () => {
    expect(names(await list({}))).toEqual(["2", "4", "3", "1"]);
    expect(names(await list({ view: "brand" }))).toEqual(["3", "2", "1", "4"]);
  });

  test("splits the items into pages that do not overlap, even when they tie", async () => {
    const pages = await Promise.all([0, 1, 2, 3, 4].map((offset) => list({}, offset, 1)));

    expect(pages.flatMap(names)).toEqual(["2", "4", "3", "1"]);
    expect(pages[4]).toEqual({ items: [], found: 4, total: 4 });
  });

  test("finds items with every word, in any field and any case", async () => {
    expect(await list({ search: "NAVY  tops" })).toMatchObject({ items: [{ style: "2" }], found: 1, total: 4 });
    expect(names(await list({ search: "navy boots" }))).toEqual([]);
  });

  test("does not read a search as a pattern", async () => {
    expect(names(await list({ search: "0%" }))).toEqual(["2"]);
    expect(names(await list({ search: "2_l" }))).toEqual(["3"]);
    expect(names(await list({ search: "\\" }))).toEqual([]);
  });

  test("gives the first photo as the cover", async () => {
    const owner = await newUser();
    await insertItem(owner, item, [photo(1), photo(2)]);
    const [saved] = await listItems(owner);

    expect((await listCatalog(owner, { view: "brand", search: "", filters: NO_FILTERS }, 0, 10)).items[0].cover).toBe(
      saved.photos[0],
    );
  });
});

describe("filters", () => {
  let user: string;
  const list = async (filters: Partial<Filters>) =>
    names(await listCatalog(user, { view: "all", search: "", filters: { ...NO_FILTERS, ...filters } }, 0, 10));

  beforeAll(async () => {
    user = await newUser();
    await db.insert(items).values(
      [
        { brand: "A", style: "1", category: "Shoes", colour: "Red", size: "UK 9", bought_on: "2024-01-01" },
        { brand: "B", style: "2", colour: "Navy", size: "L", bought_on: "2024-06-01" },
        { brand: "C", style: "3", colour: "Navy", size: "S", bought_on: "2025-01-01" },
        { brand: "D", style: "4" },
      ].map((values, index) => ({ ...item, ...values, userId: user, createdAt: new Date(2025, 0, index + 1) })),
    );
  });

  test.each<[Partial<Filters>, string[]]>([
    [{}, ["1", "2", "3", "4"]],
    [{ category: "Tops" }, ["2", "3", "4"]],
    [{ colour: "Navy", size: "S" }, ["3"]],
    [{ from: "2024-06-01", to: "2025-01-01" }, ["2", "3"]],
    [{ to: "2024-05-31" }, ["1"]],
    [{ sort: "newest" }, ["3", "2", "1", "4"]],
    [{ sort: "oldest" }, ["1", "2", "3", "4"]],
    [{ sort: "added" }, ["4", "3", "2", "1"]],
    [{ sort: "colour" }, ["2", "3", "1", "4"]],
    [{ sort: "size" }, ["3", "2", "1", "4"]],
  ])("with %j, lists %j", async (filters, styles) => {
    expect(await list(filters)).toEqual(styles);
  });

  test("sorts within each group", async () => {
    const sorted = { search: "", filters: { ...NO_FILTERS, sort: "newest" } } as const;

    expect(names(await listCatalog(user, { view: "category", ...sorted }, 0, 10))).toEqual(["3", "2", "4", "1"]);
    expect(names(await listCatalog(user, { view: "brand", ...sorted }, 0, 10))).toEqual(["1", "2", "3", "4"]);
  });

  test("counts and searches within the filters", async () => {
    const query = { view: "all", search: "b", filters: { ...NO_FILTERS, colour: "Navy" } } as const;

    expect(await listCatalog(user, query, 0, 10)).toMatchObject({ items: [{ style: "2" }], found: 1, total: 4 });
  });

  test("offers the values that the user's items have", async () => {
    expect(await listFilterOptions(user)).toEqual({
      categories: ["Tops", "Shoes"],
      colours: ["Navy", "Red"],
      sizes: ["S", "L", "UK 9"],
    });
  });
});

test("saves tags and lists each one once", async () => {
  const user = await newUser();
  await insertItem(user, { ...item, tags: ["work", "linen"] }, []);
  await insertItem(user, { ...item, tags: ["work"] }, []);
  await insertItem(user, item, []);

  expect((await listItems(user)).map((saved) => saved.tags)).toEqual([[], ["work"], ["work", "linen"]]);
  expect(await listTags(user)).toEqual(["linen", "work"]);
  expect(await listCatalog(user, { view: "all", search: "LINEN work", filters: NO_FILTERS }, 0, 10)).toMatchObject({
    found: 1,
    total: 3,
  });
});

test("imports into one account, once, even from two imports at once", async () => {
  const user = await newUser();
  const other = await newUser();
  await insertItem(other, item, []);
  const table = { header: ["Brand", "Category"], rows: [{ line: 2, cells: ["A", "Tops"] }] };

  // Another user's matching item doesn't make this row a duplicate.
  expect((await previewImport(user, table)).items).toHaveLength(1);
  await Promise.all([importItems(user, table), importItems(user, table)]);

  expect(await listItems(user)).toHaveLength(1);
  expect(await listItems(other)).toHaveLength(1);
});

test("takes the last imported row as the newest", async () => {
  const user = await newUser();
  const rows = ["S", "M", "L"].map((size, index) => ({ line: index + 2, cells: ["A", "Tops", size] }));

  await importItems(user, { header: ["Brand", "Category", "Size"], rows });

  expect(await lastSizes(user)).toEqual({ Tops: "L" });
});

describe("two edits of one item", () => {
  test("refuses the one that started from an older version, and keeps the newer photo", async () => {
    const user = await newUser();
    await insertItem(user, item, []);
    const [{ id }] = await listItems(user);
    const seen = await versionOf(user, id);

    expect(await updateItem(user, id, item, [photo(10)], seen)).toBe("saved");
    expect(await updateItem(user, id, item, [], seen)).toBe("conflict");
    expect((await listItems(user))[0].photos).toHaveLength(1);
  });

  test("treats an id that is not a uuid as unknown", async () => {
    const user = await newUser();

    expect(await getItem(user, "nonsense")).toBeNull();
    expect(await getPhoto(user, "nonsense", "thumb")).toBeNull();
  });
});

test("an edit reorders the photos, adds a new one and drops the one left out", async () => {
  const user = await newUser();
  await insertItem(user, item, [photo(1), photo(2), photo(3)]);
  const [{ id, photos }] = await listItems(user);

  await updateItem(user, id, item, [photos[2], photo(4), photos[0]], await versionOf(user, id));

  const after = (await getItem(user, id))?.photos ?? [];
  expect(after).toEqual([photos[2], expect.any(String), photos[0]]);
  expect(await getPhoto(user, after[1], "image")).toHaveLength(4);
  expect(await getPhoto(user, photos[1], "image")).toBeNull();
});

describe("limits", () => {
  test("refuses photos past the storage limit, even from two saves at once", async () => {
    const user = await newUser();

    const results = await Promise.allSettled([
      insertItem(user, item, [photo(700)]),
      insertItem(user, item, [photo(700)]),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await listItems(user)).toHaveLength(1);
  });

  test("still saves an edit that adds no photo", async () => {
    const user = await newUser();
    await insertItem(user, item, [photo(700)]);
    const [saved] = await listItems(user);
    const seen = await versionOf(user, saved.id);
    await expect(updateItem(user, saved.id, item, [...saved.photos, photo(700)], seen)).rejects.toThrow(
      "storage is full",
    );

    expect(await updateItem(user, saved.id, { ...item, brand: "B" }, saved.photos, seen)).toBe("saved");
  });

  test("refuses items past the item limit", async () => {
    const user = await newUser();
    await db.insert(items).values([1, 2, 3, 4].map(() => ({ ...item, userId: user })));

    await expect(insertItem(user, item, [])).rejects.toThrow("up to 4 items");
  });
});
