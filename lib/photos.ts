import "server-only";
import sharp from "sharp";
import { PHOTO_EDGE } from "./items";

const THUMB_EDGE = 320;
// SVG and the other formats sharp can open are refused. AVIF reports itself as heif.
const FORMATS = ["jpeg", "png", "webp", "gif", "heif"];

export type Photo = { image: Buffer; thumb: Buffer };

async function resize(input: Buffer, edge: number, quality: number) {
  const source = sharp(input, { limitInputPixels: 50_000_000 });
  const { format } = await source.metadata();
  if (!FORMATS.includes(format)) throw new Error("Unsupported image format");
  // Re-encoding drops the metadata, including where a photo was taken.
  return source
    .autoOrient()
    .resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .webp({ quality })
    .toBuffer();
}

/** Resizes a downloaded photo at high quality, because saving compresses it again. */
export const shrinkPhoto = (input: Buffer) => resize(input, PHOTO_EDGE, 90);

export async function processPhoto(input: Buffer): Promise<Photo> {
  return { image: await resize(input, PHOTO_EDGE, 75), thumb: await resize(input, THUMB_EDGE, 70) };
}
