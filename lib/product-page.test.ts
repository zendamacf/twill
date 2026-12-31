import { describe, expect, test } from "vitest";
import { parseProductPage } from "./product-page";

const URL_ = "https://shop.example/products/shirt";
const jsonLd = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
const meta = (property: string, content: string) => `<meta property="${property}" content="${content}">`;
const parse = (html: string) => parseProductPage(html, URL_);

describe("parseProductPage", () => {
  test("reads a product from structured data", () => {
    const html = jsonLd({
      "@type": "Product",
      name: "Acme Oxford &amp; Co  Shirt",
      brand: { name: "Acme" },
      color: "Navy",
      image: ["/a.jpg", { contentUrl: "https://cdn.example/b.jpg" }, { url: "//cdn.example/c.jpg" }],
    });

    expect(parse(html)).toEqual({
      brand: "Acme",
      name: "Oxford & Co Shirt",
      colour: "Navy",
      images: ["https://shop.example/a.jpg", "https://cdn.example/b.jpg", "https://cdn.example/c.jpg"],
    });
  });

  test("finds a product group inside a graph and drops an ambiguous colour", () => {
    const html = jsonLd({
      "@graph": [
        {
          "@type": "ProductGroup",
          name: "Tee",
          hasVariant: [
            { brand: "Acme", color: "Red", image: "/red.jpg" },
            { color: "Blue", image: "/blue.jpg" },
          ],
        },
      ],
    });

    expect(parse(html)).toMatchObject({
      brand: "Acme",
      colour: "",
      images: ["https://shop.example/red.jpg", "https://shop.example/blue.jpg"],
    });
  });

  test("uses only the first product and skips broken data", () => {
    const html = [
      '<script type="application/ld+json">{ broken</script>',
      jsonLd([{ "@type": "Product", name: "First" }]),
      jsonLd({ "@type": "Product", name: "Recommendation" }),
    ].join("");

    expect(parse(html).name).toBe("First");
  });

  test("falls back to meta tags on a product page", () => {
    const html = [meta("og:type", "product"), meta("og:title", "Tee"), meta("og:image", "/tee.jpg")].join("");

    expect(parse(html)).toMatchObject({ name: "Tee", images: ["https://shop.example/tee.jpg"] });
  });

  test("ignores the title of a page that isn't a product", () => {
    expect(parse(meta("og:title", "About us")).name).toBe("");
  });

  test("keeps up to 12 different web images", () => {
    const image = ["data:image/png;base64,AA==", " ", 7, "/0.jpg"];
    for (let index = 0; index < 20; index++) image.push(`/${index}.jpg`);

    const { images } = parse(jsonLd({ "@type": "Product", image }));

    expect(images).toHaveLength(12);
    expect(new Set(images).size).toBe(12);
    expect(images[0]).toBe("https://shop.example/0.jpg");
  });
});
