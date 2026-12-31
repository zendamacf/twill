import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { expect, test } from "vitest";
import manifest from "./manifest";

test.each(manifest().icons ?? [])("has the icon $src at the size it says", async ({ src, sizes }) => {
  const { width, height } = await sharp(fileURLToPath(new URL(`../public${src}`, import.meta.url))).metadata();

  expect(`${width}x${height}`).toBe(sizes);
});
