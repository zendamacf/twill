import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "./db";
import type { Item, ItemInput } from "./items";
import { items } from "./schema";

// Every query here filters by userId. Keep it that way: it is what keeps accounts private.
const ownItem = (userId: string, id: string) => and(eq(items.userId, userId), sql`${items.id}::text = ${id}`);

export async function listItems(userId: string): Promise<Item[]> {
  return db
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
}

export async function insertItem(userId: string, item: ItemInput) {
  await db.insert(items).values({ ...item, userId });
}

export async function updateItem(userId: string, id: string, item: ItemInput) {
  const { rowCount } = await db
    .update(items)
    .set({ ...item, updatedAt: sql`now()` })
    .where(ownItem(userId, id));
  return rowCount === 1;
}

export async function removeItem(userId: string, id: string) {
  await db.delete(items).where(ownItem(userId, id));
}
