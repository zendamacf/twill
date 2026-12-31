import "server-only";
import { and, eq, notInArray, sql } from "drizzle-orm";
import { db } from "./db";
import type { Item, ItemInput } from "./items";
import type { Photo } from "./photos";
import { MAX_ITEMS, MAX_PHOTO_STORAGE, QuotaError } from "./quota";
import { itemPhotos, items, users } from "./schema";

/** The id of a photo to keep, or a new photo to store. */
export type PhotoEntry = string | Photo;

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Every query here filters by userId. Keep it that way: it is what keeps accounts private.
const ownItem = (userId: string, id: string) => and(eq(items.userId, userId), sql`${items.id}::text = ${id}`);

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
};

export async function listItems(userId: string): Promise<Item[]> {
  const rows = await db
    .select(itemColumns)
    .from(items)
    .where(eq(items.userId, userId))
    .orderBy(
      sql`lower(${items.brand})`,
      items.category,
      sql`${items.bought_on} DESC NULLS LAST`,
      sql`${items.createdAt} DESC`,
    );

  const photos = await db
    .select({ id: itemPhotos.id, itemId: itemPhotos.itemId })
    .from(itemPhotos)
    .innerJoin(items, eq(items.id, itemPhotos.itemId))
    .where(eq(items.userId, userId))
    .orderBy(itemPhotos.position);
  const byItem = Map.groupBy(photos, (photo) => photo.itemId);

  return rows.map((row) => ({ ...row, photos: byItem.get(row.id)?.map((photo) => photo.id) ?? [] }));
}

export async function getItem(userId: string, id: string): Promise<Item | null> {
  const [row] = await db.select(itemColumns).from(items).where(ownItem(userId, id));
  if (!row) return null;
  const photos = await db
    .select({ id: itemPhotos.id })
    .from(itemPhotos)
    .innerJoin(items, eq(items.id, itemPhotos.itemId))
    .where(and(eq(items.userId, userId), eq(itemPhotos.itemId, row.id)))
    .orderBy(itemPhotos.position);
  return { ...row, photos: photos.map((photo) => photo.id) };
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

/** The values an edit may keep even if they are no longer offered. */
export async function getSavedChoices(userId: string, id: string) {
  const rows = await db.select({ colour: items.colour, size: items.size }).from(items).where(ownItem(userId, id));
  return rows[0];
}

export async function getPhoto(userId: string, photoId: string, size: "image" | "thumb") {
  const rows = await db
    .select({ data: itemPhotos[size] })
    .from(itemPhotos)
    .innerJoin(items, eq(items.id, itemPhotos.itemId))
    .where(and(eq(items.userId, userId), sql`${itemPhotos.id}::text = ${photoId}`));
  return rows[0]?.data ?? null;
}

// Call only after checking, in the same transaction, that the item belongs to the user.
async function setPhotos(tx: Transaction, itemId: string, photos: PhotoEntry[]) {
  const kept = photos.filter((photo) => typeof photo === "string");
  const unlisted = kept.length ? notInArray(sql`${itemPhotos.id}::text`, kept) : undefined;
  await tx.delete(itemPhotos).where(and(eq(itemPhotos.itemId, itemId), unlisted));

  for (const [position, photo] of photos.entries()) {
    if (typeof photo === "string") {
      await tx
        .update(itemPhotos)
        .set({ position })
        .where(and(eq(itemPhotos.itemId, itemId), sql`${itemPhotos.id}::text = ${photo}`));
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

export async function updateItem(userId: string, id: string, item: ItemInput, photos: PhotoEntry[]) {
  return db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const { rowCount } = await tx
      .update(items)
      .set({ ...item, updatedAt: sql`now()` })
      .where(ownItem(userId, id));
    if (rowCount !== 1) return false;
    await setPhotos(tx, id, photos);
    await checkStorage(tx, userId, photos);
    return true;
  });
}

export async function removeItem(userId: string, id: string) {
  await db.delete(items).where(ownItem(userId, id));
}
