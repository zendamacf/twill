// Shrinks the photos that an older version stored at a larger size. This can't be undone.
// Usage: node scripts/shrink-photos.ts
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import sharp from "sharp";
import { PHOTO_EDGE } from "../lib/items.ts";
import { itemPhotos } from "../lib/schema.ts";

const client = new pg.Client();
await client.connect();
const db = drizzle({ client });

try {
  // Only the ids, because all the photos together can be larger than the memory.
  const photos = await db.select({ id: itemPhotos.id }).from(itemPhotos);
  let shrunk = 0;
  let saved = 0;

  for (const { id } of photos) {
    const [photo] = await db.select({ image: itemPhotos.image }).from(itemPhotos).where(eq(itemPhotos.id, id));
    // Its owner can remove a photo while this runs.
    if (!photo) continue;
    try {
      const { width, height } = await sharp(photo.image).metadata();
      if (Math.max(width, height) <= PHOTO_EDGE) continue;
      const image = await sharp(photo.image)
        .resize({ width: PHOTO_EDGE, height: PHOTO_EDGE, fit: "inside" })
        .webp({ quality: 75 })
        .toBuffer();
      if (image.length >= photo.image.length) continue;
      await db.update(itemPhotos).set({ image }).where(eq(itemPhotos.id, id));
      shrunk += 1;
      saved += photo.image.length - image.length;
    } catch (error) {
      console.error(`Photo ${id} was left as it is`, error);
      process.exitCode = 1;
    }
  }

  const [{ size }] = (await db.execute<{ size: string }>(sql`SELECT pg_size_pretty(${saved}::bigint) AS size`)).rows;
  console.log(`Shrank ${shrunk} of ${photos.length} photos, which saved ${size}.`);
} finally {
  await client.end();
}
