import "server-only";
import { and, eq, notInArray, sql } from "drizzle-orm";
import { db } from "./db";
import type { Item, ItemInput } from "./items";
import type { Photo } from "./photos";
import { itemPhotos, items } from "./schema";

/** The id of a photo to keep, or a new photo to store. */
export type PhotoEntry = string | Photo;

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Every query here filters by userId. Keep it that way: it is what keeps accounts private.
const ownItem = (userId: string, id: string) => and(eq(items.userId, userId), sql`${items.id}::text = ${id}`);

export async function listItems(userId: string): Promise<Item[]> {
  const rows = await db
    .select({
      id: items.id,
      brand: items.brand,
      style: items.style,
      category: items.category,
      colour: items.colour,
      size: items.size,
      fit: items.fit,
      notes: items.notes,
      bought_on: items.bought_on,
    })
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

export async function insertItem(userId: string, item: ItemInput, photos: PhotoEntry[]) {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(items)
      .values({ ...item, userId })
      .returning({ id: items.id });
    await setPhotos(tx, row.id, photos);
  });
}

export async function updateItem(userId: string, id: string, item: ItemInput, photos: PhotoEntry[]) {
  return db.transaction(async (tx) => {
    const { rowCount } = await tx
      .update(items)
      .set({ ...item, updatedAt: sql`now()` })
      .where(ownItem(userId, id));
    if (rowCount !== 1) return false;
    await setPhotos(tx, id, photos);
    return true;
  });
}

export async function removeItem(userId: string, id: string) {
  await db.delete(items).where(ownItem(userId, id));
}
