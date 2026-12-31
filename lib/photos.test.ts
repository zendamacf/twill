import sharp from "sharp";
import { describe, expect, test } from "vitest";
import { PHOTO_EDGE } from "./items";
import { processPhoto, shrinkPhoto } from "./photos";

const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#336699" } });

describe("processPhoto", () => {
  test("makes a WebP photo and thumbnail that fit their sizes", async () => {
    const { image, thumb } = await processPhoto(await picture(2400, 1200).png().toBuffer());

    expect(await sharp(image).metadata()).toMatchObject({ format: "webp", width: PHOTO_EDGE, height: PHOTO_EDGE / 2 });
    expect(await sharp(thumb).metadata()).toMatchObject({ format: "webp", width: 320, height: 160 });
  });

  test("does not enlarge a small photo", async () => {
    const { image } = await processPhoto(await picture(100, 50).jpeg().toBuffer());

    expect(await sharp(image).metadata()).toMatchObject({ width: 100, height: 50 });
  });

  test("drops metadata after applying the rotation", async () => {
    const input = await picture(100, 50).withMetadata({ orientation: 6 }).jpeg().toBuffer();

    const metadata = await sharp(await shrinkPhoto(input)).metadata();

    expect(metadata).toMatchObject({ width: 50, height: 100 });
    expect(metadata.exif).toBeUndefined();
  });

  test.each(["jpeg", "png", "webp", "gif", "avif"] as const)("accepts %s", async (format) => {
    const input = await picture(20, 20).toFormat(format).toBuffer();

    await expect(processPhoto(input)).resolves.toHaveProperty("image");
  });

  test("refuses TIFF", async () => {
    const input = await picture(20, 20).tiff().toBuffer();

    await expect(processPhoto(input)).rejects.toThrow("Unsupported image format");
  });

  test("refuses SVG", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');

    await expect(processPhoto(svg)).rejects.toThrow("Unsupported image format");
  });
});
