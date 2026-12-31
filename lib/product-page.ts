import { parse } from "node-html-parser";
import { LIMITS } from "./items";

const MAX_IMAGES = 12;

export type ProductPage = { brand: string; name: string; colour: string; images: string[] };

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null;
const list = (value: unknown): unknown[] => (value == null ? [] : Array.isArray(value) ? value : [value]);

// Shops often leave HTML entities in their structured data.
const clean = (value: unknown, limit: number) =>
  typeof value === "string" ? parse(value).text.replace(/\s+/g, " ").trim().slice(0, limit).trim() : "";

const isType = (node: Json, type: string) => list(node["@type"]).includes(type);

function findProducts(value: unknown): Json[] {
  if (Array.isArray(value)) return value.flatMap(findProducts);
  if (!isObject(value)) return [];
  if (isType(value, "Product") || isType(value, "ProductGroup")) return [value];
  return [value["@graph"], value.mainEntity].flatMap(findProducts);
}

const imageLinks = (value: unknown) =>
  list(value).map((image) => (isObject(image) ? (image.contentUrl ?? image.url) : image));

/** Reads the product details and photos that a shop page describes itself with. */
export function parseProductPage(html: string, pageUrl: string): ProductPage {
  const root = parse(html);

  const products = root.querySelectorAll('script[type="application/ld+json"]').flatMap((script) => {
    try {
      return findProducts(JSON.parse(script.rawText));
    } catch {
      return [];
    }
  });
  // Only the first product: later ones are usually recommendations.
  const product: Json = products[0] ?? {};
  // Capped, because parsing runs on the main thread and a page can list any number of variants.
  const variants = list(product.hasVariant).filter(isObject).slice(0, 200);

  const meta = (name: string) =>
    root
      .querySelectorAll(`meta[property="${name}"], meta[name="${name}"]`)
      .map((tag) => tag.getAttribute("content") ?? "");

  const brandValue = list(product.brand ?? variants[0]?.brand)[0];
  const brand = clean(isObject(brandValue) ? brandValue.name : brandValue, LIMITS.brand);

  let name = clean(product.name, LIMITS.style);
  if (!name && meta("og:type")[0]?.includes("product")) name = clean(meta("og:title")[0], LIMITS.style);
  // Twill shows the brand before the name, so don't repeat it.
  if (brand && name.toLowerCase().startsWith(`${brand.toLowerCase()} `)) name = name.slice(brand.length + 1).trim();

  // With several colours on one page there is no telling which one was bought.
  const colours = new Set(
    [product, ...variants].map((node) => clean(node.color, 80)).filter((colour) => colour !== ""),
  );
  const colour = colours.size === 1 ? [...colours][0] : "";

  const images = [
    ...[product, ...variants].flatMap((node) => imageLinks(node.image)),
    ...meta("og:image:secure_url"),
    ...meta("og:image"),
    ...meta("twitter:image"),
  ].flatMap((link) => {
    const url = typeof link === "string" && link.trim() ? URL.parse(link.trim(), pageUrl) : null;
    return url && (url.protocol === "http:" || url.protocol === "https:") ? [url.href] : [];
  });

  return { brand, name, colour, images: [...new Set(images)].slice(0, MAX_IMAGES) };
}
