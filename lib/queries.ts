import "server-only";
import { and, count, desc, eq, gte, lte, ne, notInArray, type SQL, sql } from "drizzle-orm";
import type { CatalogPage, CatalogQuery, View } from "./catalog";
import { db } from "./db";
import { type FilterOptions, type Filters, type Sort, sortOptions } from "./filters";
import { planImport, type Table } from "./import";
import { ALL_SIZES, CATEGORIES, COLOURS, type Item, type ItemInput } from "./items";
import type { Photo } from "./photos";
import { MAX_ITEMS, MAX_PHOTO_STORAGE, QuotaError } from "./quota";
import { itemPhotos, items, users } from "./schema";

/** The id of a photo to keep, or a new photo to store. */
export type PhotoEntry = string | Photo;

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Ids come from URLs and forms. Checking the shape here lets queries compare them as uuids, which uses the
// primary key. Casting the column to text instead would scan the table.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Matches no row, because generated ids are never all zeros.
const uuidOrNone = (id: string) => (UUID.test(id) ? id : "00000000-0000-0000-0000-000000000000");

// Every query here filters by userId. Keep it that way: it is what keeps accounts private.
const ownItem = (userId: string, id: string) => and(eq(items.userId, userId), eq(items.id, uuidOrNone(id)));

const itemColumns = {
  id: items.id,
  brand: items.brand,
  style: items.style,
  category: items.category,
  colour: items.colour,
  size: items.size,
  fit: items.fit,
  notes: items.notes,
  bought_on: items.bought_on,
  tags: items.tags,
};

export async function listItems(userId: string): Promise<Item[]> {
  const rowsQuery = db
    .select(itemColumns)
    .from(items)
    .where(eq(items.userId, userId))
    .orderBy(
      sql`lower(${items.brand})`,
      items.category,
      sql`${items.bought_on} DESC NULLS LAST`,
      sql`${items.createdAt} DESC`,
    );

  const photosQuery = db
    .select({ id: itemPhotos.id, itemId: itemPhotos.itemId })
    .from(itemPhotos)
    .innerJoin(items, eq(items.id, itemPhotos.itemId))
    .where(eq(items.userId, userId))
    .orderBy(itemPhotos.position);
  const [rows, photos] = await Promise.all([rowsQuery, photosQuery]);
  const byItem = Map.groupBy(photos, (photo) => photo.itemId);

  return rows.map((row) => ({ ...row, photos: byItem.get(row.id)?.map((photo) => photo.id) ?? [] }));
}

// Every word must be in one of the fields. A search is text, so its "%" and "_" are not wildcards.
const matchesSearch = (search: string) =>
  and(
    ...search
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => {
        const tags = sql`array_to_string(${items.tags}, ' ')`;
        const fields = [items.brand, items.style, items.category, items.colour, items.size, items.notes, tags];
        const pattern = `%${word.replace(/[\\%_]/g, "\\$&")}%`;
        return sql`concat_ws(' ', ${sql.join(fields, sql`, `)}) ILIKE ${pattern}`;
      }),
  );

const matchesFilters = ({ category, colour, size, from, to }: Filters) =>
  and(
    category ? eq(items.category, category) : undefined,
    colour ? eq(items.colour, colour) : undefined,
    size ? eq(items.size, size) : undefined,
    from ? gte(items.bought_on, from) : undefined,
    to ? lte(items.bought_on, to) : undefined,
  );

// Null for a value that the list doesn't have, which puts it last.
const placeIn = (list: readonly string[], value: SQL) =>
  sql`array_position(ARRAY[${sql.join(
    list.map((name) => sql`${name}`),
    sql`, `,
  )}]::text[], ${value})`;

const categoryOrder = placeIn(CATEGORIES, sql`${items.category}`);
const brandOrder = sql`lower(${items.brand})`;

// Keeps the items of each group together.
const GROUP_ORDER: Record<View, SQL[]> = { category: [categoryOrder], brand: [brandOrder], all: [] };

// Items that tie are in the order for "brand", which adds nothing.
const SORT_ORDER: Record<Sort, SQL[]> = {
  brand: [],
  newest: [sql`${items.bought_on} DESC NULLS LAST`],
  oldest: [sql`${items.bought_on} ASC NULLS LAST`],
  added: [sql`${items.createdAt} DESC`],
  colour: [placeIn(COLOURS, sql`${items.colour}`), sql`nullif(${items.colour}, '')`],
  // "W32 L34" goes with "W32".
  size: [placeIn(ALL_SIZES, sql`split_part(${items.size}, ' L', 1)`), sql`nullif(${items.size}, '')`],
};

/** Part of the catalog, with the items of each group together. */
export async function listCatalog(
  userId: string,
  { view, search, filters }: CatalogQuery,
  offset: number,
  limit: number,
): Promise<CatalogPage> {
  const matching = and(matchesSearch(search), matchesFilters(filters));
  const cover = db
    .select({ id: itemPhotos.id })
    .from(itemPhotos)
    .where(eq(itemPhotos.itemId, items.id))
    .orderBy(itemPhotos.position)
    .limit(1)
    .as("cover");
  const rowsQuery = db
    .select({
      id: items.id,
      brand: items.brand,
      style: items.style,
      category: items.category,
      size: items.size,
      cover: cover.id,
    })
    .from(items)
    .leftJoinLateral(cover, sql`true`)
    .where(and(eq(items.userId, userId), matching))
    .orderBy(
      ...GROUP_ORDER[view],
      ...SORT_ORDER[filters.sort],
      brandOrder,
      categoryOrder,
      sql`${items.bought_on} DESC NULLS LAST`,
      desc(items.createdAt),
      // Gives items that tie one fixed order, so that none is on two pages.
      items.id,
    )
    .offset(offset)
    .limit(limit);

  const countsQuery = db
    .select({ found: sql`count(*) FILTER (WHERE ${matching ?? sql`true`})`.mapWith(Number), total: count() })
    .from(items)
    .where(eq(items.userId, userId));

  const [rows, [counts]] = await Promise.all([rowsQuery, countsQuery]);
  return { items: rows, ...counts };
}

// As text, because a Date would drop the microseconds.
const version = sql<string>`${items.updatedAt}::text`;

export async function getItem(userId: string, id: string): Promise<(Item & { version: string }) | null> {
  const [row] = await db
    .select({ ...itemColumns, version })
    .from(items)
    .where(ownItem(userId, id));
  if (!row) return null;
  const photos = await db
    .select({ id: itemPhotos.id })
    .from(itemPhotos)
    .innerJoin(items, eq(items.id, itemPhotos.itemId))
    .where(and(eq(items.userId, userId), eq(itemPhotos.itemId, row.id)))
    .orderBy(itemPhotos.position);
  return { ...row, photos: photos.map((photo) => photo.id) };
}

/** What the user can filter by. */
export async function listFilterOptions(userId: string): Promise<FilterOptions> {
  const values = (column: typeof items.category | typeof items.colour | typeof items.size) =>
    sql<string[]>`coalesce(array_agg(DISTINCT ${column}), '{}')`;
  const [options] = await db
    .select({
      categories: values(items.category),
      colours: values(items.colour),
      sizes: values(items.size),
    })
    .from(items)
    .where(eq(items.userId, userId));
  return sortOptions(options);
}

/** Each brand the user has, to suggest while typing. */
export async function listBrands(userId: string) {
  const rows = await db
    .selectDistinct({ brand: items.brand })
    .from(items)
    .where(eq(items.userId, userId))
    .orderBy(items.brand);
  return rows.map((row) => row.brand);
}

/** Each tag the user has, to suggest while typing. */
export async function listTags(userId: string) {
  const tag = sql<string>`unnest(${items.tags})`;
  const rows = await db.selectDistinct({ tag }).from(items).where(eq(items.userId, userId)).orderBy(tag);
  return rows.map((row) => row.tag);
}

/** The size of the newest item with one, in each category. */
export async function lastSizes(userId: string): Promise<Record<string, string>> {
  const rows = await db
    .selectDistinctOn([items.category], { category: items.category, size: items.size })
    .from(items)
    .where(and(eq(items.userId, userId), ne(items.size, "")))
    .orderBy(items.category, desc(items.createdAt));
  return Object.fromEntries(rows.map((row) => [row.category, row.size]));
}

/** The values an edit may keep even if they are no longer offered. */
export async function getSavedChoices(userId: string, id: string) {
  const rows = await db.select({ colour: items.colour, size: items.size }).from(items).where(ownItem(userId, id));
  return rows[0];
}

const ownPhoto = (userId: string, photoId: string) =>
  and(eq(items.userId, userId), eq(itemPhotos.id, uuidOrNone(photoId)));

/** Whether the user has this photo, without reading its bytes. */
export async function hasPhoto(userId: string, photoId: string) {
  const rows = await db
    .select({ id: itemPhotos.id })
    .from(itemPhotos)
    .innerJoin(items, eq(items.id, itemPhotos.itemId))
    .where(ownPhoto(userId, photoId));
  return rows.length > 0;
}

export async function getPhoto(userId: string, photoId: string, size: "image" | "thumb") {
  const rows = await db
    .select({ data: itemPhotos[size] })
    .from(itemPhotos)
    .innerJoin(items, eq(items.id, itemPhotos.itemId))
    .where(ownPhoto(userId, photoId));
  return rows[0]?.data ?? null;
}

// Call only after checking, in the same transaction, that the item belongs to the user.
async function setPhotos(tx: Transaction, itemId: string, photos: PhotoEntry[]) {
  const kept = photos.filter((photo) => typeof photo === "string");
  const unlisted = kept.length ? notInArray(itemPhotos.id, kept.map(uuidOrNone)) : undefined;
  await tx.delete(itemPhotos).where(and(eq(itemPhotos.itemId, itemId), unlisted));

  for (const [position, photo] of photos.entries()) {
    if (typeof photo === "string") {
      await tx
        .update(itemPhotos)
        .set({ position })
        .where(and(eq(itemPhotos.itemId, itemId), eq(itemPhotos.id, uuidOrNone(photo))));
    } else {
      await tx.insert(itemPhotos).values({ ...photo, itemId, position });
    }
  }
}

// Makes one user's saves take turns, so that two at once cannot both slip under a limit.
async function lockUser(tx: Transaction, userId: string) {
  await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
}

// Call after writing. Throwing rolls the transaction back.
async function checkStorage(tx: Transaction, userId: string, photos: PhotoEntry[]) {
  // A save that adds no photo stays possible for a user who is at the limit.
  if (photos.every((photo) => typeof photo === "string")) return;
  const [{ bytes }] = await tx
    .select({
      bytes: sql`coalesce(sum(octet_length(${itemPhotos.image}) + octet_length(${itemPhotos.thumb})), 0)`.mapWith(
        Number,
      ),
    })
    .from(itemPhotos)
    .innerJoin(items, eq(items.id, itemPhotos.itemId))
    .where(eq(items.userId, userId));
  if (bytes > MAX_PHOTO_STORAGE) {
    throw new QuotaError("Your photo storage is full. Remove some photos to add more.");
  }
}

export async function insertItem(userId: string, item: ItemInput, photos: PhotoEntry[]) {
  await db.transaction(async (tx) => {
    await lockUser(tx, userId);
    if ((await tx.$count(items, eq(items.userId, userId))) >= MAX_ITEMS) {
      throw new QuotaError(`You can keep up to ${MAX_ITEMS} items.`);
    }
    const [row] = await tx
      .insert(items)
      .values({ ...item, userId })
      .returning({ id: items.id });
    await setPhotos(tx, row.id, photos);
    await checkStorage(tx, userId, photos);
  });
}

/** `seen` is the version the edit started from. An edit of an older one is refused. */
export async function updateItem(userId: string, id: string, item: ItemInput, photos: PhotoEntry[], seen: string) {
  return db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const [current] = await tx.select({ version }).from(items).where(ownItem(userId, id));
    if (!current) return "missing";
    if (current.version !== seen) return "conflict";
    await tx
      .update(items)
      // The clock, not now(): a transaction that waited for the lock must still move the version on.
      .set({ ...item, updatedAt: sql`clock_timestamp()` })
      .where(ownItem(userId, id));
    await setPhotos(tx, id, photos);
    await checkStorage(tx, userId, photos);
    return "saved";
  });
}

/** What an import of these rows would do, without doing it. */
export async function previewImport(userId: string, table: Table) {
  return planFor(table, await db.select(itemColumns).from(items).where(eq(items.userId, userId)));
}

const planFor = (table: Table, existing: ItemInput[]) =>
  planImport(table, existing, MAX_ITEMS - existing.length, `You can keep up to ${MAX_ITEMS} items.`);

export async function importItems(userId: string, table: Table) {
  return db.transaction(async (tx) => {
    // Planned under the lock, so that importing twice at once cannot add the same rows twice.
    await lockUser(tx, userId);
    const plan = planFor(table, await tx.select(itemColumns).from(items).where(eq(items.userId, userId)));
    // Postgres limits the values in one statement.
    for (let start = 0; start < plan.items.length; start += 1000) {
      const batch = plan.items.slice(start, start + 1000);
      // The clock, not now(), which would give every row the same time and leave "the newest" to chance.
      await tx.insert(items).values(batch.map((item) => ({ ...item, userId, createdAt: sql`clock_timestamp()` })));
    }
    return plan;
  });
}

export async function removeItem(userId: string, id: string) {
  await db.delete(items).where(ownItem(userId, id));
}
