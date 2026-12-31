import "server-only";
import sharp from "sharp";
import { PHOTO_EDGE } from "./items";
import { limiter } from "./limit";

const THUMB_EDGE = 320;
// A decoded photo can take 200 MB, so only a few are decoded at once.
const limit = limiter(2, 50);
// SVG and the other formats sharp can open are refused. AVIF reports itself as heif.
const FORMATS = ["jpeg", "png", "webp", "gif", "heif"];

export type Photo = { image: Buffer; thumb: Buffer };

// Judged by the first bytes, so that no other format reaches the image library's parsers.
function isAllowedFile(input: Buffer) {
  const text = (start: number, end: number) => input.toString("latin1", start, end);
  if (text(0, 3) === "\xff\xd8\xff" || text(0, 8) === "\x89PNG\r\n\x1a\n") return true;
  if (text(0, 6) === "GIF87a" || text(0, 6) === "GIF89a") return true;
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return true;
  // AVIF lists its brands in a leading "ftyp" box.
  return text(4, 8) === "ftyp" && /avif|avis/.test(text(8, Math.min(input.readUInt32BE(0), 64)));
}

async function resize(input: Buffer, edge: number, quality: number) {
  if (!isAllowedFile(input)) throw new Error("Unsupported image format");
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
export const shrinkPhoto = (input: Buffer) => limit(() => resize(input, PHOTO_EDGE, 90));

export function processPhoto(input: Buffer): Promise<Photo> {
  return limit(async () => ({
    image: await resize(input, PHOTO_EDGE, 75),
    thumb: await resize(input, THUMB_EDGE, 70),
  }));
}
