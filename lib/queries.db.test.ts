// Runs against a real database: see "Test" in the README.
import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { db } from "./db";
import {
  getItem,
  getPhoto,
  getSavedChoices,
  importItems,
  insertItem,
  lastSizes,
  listBrands,
  listItems,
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

const item = { brand: "A", style: "", category: "Tops", colour: "", size: "", fit: null, notes: "", bought_on: null };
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
    await insertItem(owner, item, [photo(10)]);
    const [saved] = await listItems(owner);
    id = saved.id;
    photoId = saved.photos[0];
  });

  test("cannot read it", async () => {
    expect(await listItems(other)).toEqual([]);
    expect(await getItem(other, id)).toBeNull();
    expect(await listBrands(other)).toEqual([]);
    expect(await lastSizes(other)).toEqual({});
    expect(await getItem(owner, id)).toMatchObject({ id, photos: [photoId] });
    expect(await getSavedChoices(other, id)).toBeUndefined();
    expect(await getPhoto(other, photoId, "image")).toBeNull();
    expect(await getPhoto(other, photoId, "thumb")).toBeNull();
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
