// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { deleteItem, fetchPhoto, findPhotos, saveItem } from "../actions";
import { ItemForm } from "./item-form";
import { NewItemForm } from "./new/new-item-form";

const router = vi.hoisted(() => ({ back: vi.fn(), replace: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../actions", () => ({ deleteItem: vi.fn(), fetchPhoto: vi.fn(), findPhotos: vi.fn(), saveItem: vi.fn() }));

const saved = {
  id: "item-1",
  version: "7",
  brand: "Acme",
  style: "Oxford shirt",
  category: "Trousers and jeans",
  // Not in the lists any more.
  colour: "Washed indigo",
  size: "W32 L34",
  fit: "small" as const,
  notes: "Line one\nLine two",
  bought_on: "2024-05-01",
  tags: ["linen", "work"],
  photos: ["photo-1", "photo-2", "photo-3"],
};

const show = (props: Partial<ComponentProps<typeof ItemForm>> = {}) =>
  render(<ItemForm brands={[]} tags={[]} {...props} />);
const field = (name: string) =>
  screen.getByLabelText<HTMLInputElement>(name, { exact: false, selector: "input,select" });
const size = () => screen.getByRole<HTMLInputElement>("combobox", { name: /^Size/ });
const brand = () => screen.getByRole<HTMLInputElement>("combobox", { name: "Brand" });
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const alert = async () => (await screen.findByRole("alert")).textContent;

/** The id and the fields of the only save. */
function sent() {
  expect(saveItem).toHaveBeenCalledOnce();
  const [id, form] = vi.mocked(saveItem).mock.calls[0];
  const { photo, ...fields } = Object.fromEntries(form);
  return { id, fields, photos: form.getAll("photo") };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(saveItem).mockResolvedValue({});
  let photos = 0;
  URL.createObjectURL = () => `blob:${photos++}`;
  URL.revokeObjectURL = () => {};
});

describe("saving", () => {
  test("sends a new item, then returns to the catalog", async () => {
    show();
    await userEvent.type(brand(), "Acme");
    await userEvent.selectOptions(field("Category"), "Trousers and jeans");
    await userEvent.click(screen.getByRole("radio", { name: "Navy" }));
    await userEvent.type(size(), "W32");
    await userEvent.selectOptions(field("Length"), "L34");
    await userEvent.click(screen.getByRole("radio", { name: "Runs small" }));
    await press("Save");

    expect(sent()).toEqual({
      id: null,
      fields: {
        brand: "Acme",
        style: "",
        category: "Trousers and jeans",
        colour: "Navy",
        size: "W32",
        length: "L34",
        fit: "small",
        bought_on: "",
        tags: "",
        notes: "",
      },
      photos: [],
    });
    expect(router.replace).toHaveBeenCalledWith("/");
  });

  test("sends an item back as it was when nothing is edited", async () => {
    show({ item: saved });
    await press("Save");

    const { id, version, photos, tags, size: _, ...same } = saved;
    expect(sent()).toEqual({
      id,
      fields: { ...same, version, size: "W32", length: "L34", tags: "linen,work," },
      photos,
    });
  });

  test("sends the photos in their new order, with the cover first", async () => {
    show({ item: saved });
    await userEvent.click(screen.getAllByRole("button", { name: "Make cover" })[1]);
    await userEvent.click(screen.getAllByRole("button", { name: "Remove" })[1]);
    await press("Save");

    expect(sent().photos).toEqual(["photo-3", "photo-2"]);
  });

  test.each([
    ["the server refuses it", async () => ({ error: "This item changed somewhere else." }), "This item changed"],
    ["the request fails", () => Promise.reject(new Error("offline")), "Check your connection"],
  ])("keeps the form and says why when %s", async (_, answer, message) => {
    vi.mocked(saveItem).mockImplementation(answer);
    show();
    await userEvent.type(brand(), "Acme");
    await press("Save");

    expect(await alert()).toContain(message);
    expect(brand().value).toBe("Acme");
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe("deleting", () => {
  test("asks first", async () => {
    vi.stubGlobal("confirm", () => false);
    show({ item: saved });
    await press("Delete item");

    expect(deleteItem).not.toHaveBeenCalled();
  });

  test("deletes the item, then returns to the catalog", async () => {
    vi.stubGlobal("confirm", () => true);
    show({ item: saved });
    await press("Delete item");

    expect(deleteItem).toHaveBeenCalledWith("item-1");
    expect(router.replace).toHaveBeenCalledWith("/");
  });
});

describe("changing the category", () => {
  const lastSizes = { Tops: "M", Outerwear: "L", Shoes: "UK 9" };

  test("starts with the size last used in the category", async () => {
    show({ lastSizes });
    expect(size().value).toBe("M");

    await userEvent.selectOptions(field("Category"), "Outerwear");
    expect(size().value).toBe("L");
  });

  test.each([
    ["keeps a chosen size that the new category has", "S", "Outerwear", "S"],
    ["replaces a chosen size that the new category doesn't have", "S", "Shoes", "UK 9"],
    ["keeps a typed size that no list has", "42R", "Shoes", "42R"],
  ])("%s", async (_, chosen, category, kept) => {
    show({ lastSizes });
    await userEvent.clear(size());
    await userEvent.type(size(), chosen);
    await userEvent.selectOptions(field("Category"), category);

    expect(size().value).toBe(kept);
  });

  test("keeps the saved size of an item, so that a wrong category can be corrected", async () => {
    show({ item: { ...saved, category: "Tops", size: "M" }, lastSizes });
    await userEvent.selectOptions(field("Category"), "Shoes");

    expect(size().value).toBe("M");
  });
});

describe("photos", () => {
  const link = () => screen.getByRole("textbox", { name: "Product page or image link" });
  const details = { brand: "Shop brand", name: "Shop name", colour: "navy" };
  const kept = () => screen.queryAllByRole("button", { name: "Remove" }).length;

  const find = async (images: string[]) => {
    vi.mocked(findPhotos).mockResolvedValue({ ...details, images });
    await userEvent.type(link(), "https://shop.example/shirt{Enter}");
  };

  beforeEach(() => {
    vi.mocked(fetchPhoto).mockResolvedValue({ photo: new Uint8Array([1]) });
  });

  test("fills in the empty fields from a shop page, and adds its only photo", async () => {
    show();
    await userEvent.type(brand(), "Mine");
    await find(["https://shop.example/1.jpg"]);

    await waitFor(() => expect(kept()).toBe(1));
    // Enter in the link field looks for photos. It doesn't save.
    expect(saveItem).not.toHaveBeenCalled();
    expect(brand().value).toBe("Mine");
    expect(field("Item name").value).toBe("Shop name");
    expect(screen.getByRole<HTMLInputElement>("radio", { name: "Navy" }).checked).toBe(true);
  });

  test("adds the photos picked from several, and keeps the ones that fail to try again", async () => {
    vi.mocked(fetchPhoto).mockImplementation(async (url) =>
      url.endsWith("2.jpg") ? { error: "That image is too large." } : { photo: new Uint8Array([1]) },
    );
    show();
    await find(["https://shop.example/1.jpg", "https://shop.example/2.jpg", "https://shop.example/3.jpg"]);
    await userEvent.click(await screen.findByRole("button", { name: "Found 1" }));
    await press("Found 2");
    await press("Add selected");

    expect(await alert()).toBe("That image is too large.");
    expect(kept()).toBe(1);
    const left = screen.getAllByRole("button", { name: /^Found/ });
    expect(left.map((button) => button.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
  });

  test("unselects found photos that an upload leaves no room for", async () => {
    vi.stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1, close: () => {} }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillRect: () => {},
      drawImage: () => {},
    } as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) => done(new Blob(["x"])));
    const { container } = show({ item: { ...saved, photos: ["1", "2", "3", "4"] } });
    await find(["https://shop.example/1.jpg", "https://shop.example/2.jpg"]);
    await userEvent.click(await screen.findByRole("button", { name: "Found 1" }));
    await press("Found 2");
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, new File(["x"], "mine.jpg", { type: "image/jpeg" }));
    await waitFor(() => expect(kept()).toBe(5));

    const selected = screen.getAllByRole("button", { name: /^Found/, pressed: true });
    expect(selected.map((button) => button.querySelector("img")?.alt)).toEqual(["Found 1"]);
    await press("Add selected");

    await waitFor(() => expect(kept()).toBe(6));
    expect(vi.mocked(fetchPhoto).mock.calls).toEqual([["https://shop.example/1.jpg"]]);
  });

  test("does not save while a photo is loading", async () => {
    let finish = (_: { error: string }) => {};
    vi.mocked(findPhotos).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    show({ brand: "Acme" });
    await userEvent.type(link(), "https://shop.example/shirt{Enter}");

    await userEvent.type(field("Item name"), "{Enter}");
    expect(saveItem).not.toHaveBeenCalled();

    finish({ error: "No photos found." });
    expect(await alert()).toBe("No photos found.");
    await userEvent.type(field("Item name"), "{Enter}");
    expect(saveItem).toHaveBeenCalledOnce();
  });

  test("makes an upload smaller, skips a file it can't read, and stops at the limit", async () => {
    vi.stubGlobal("createImageBitmap", async (file: File) => {
      if (file.name === "notes.heic") throw new Error("unreadable");
      return { width: 4000, height: 2000, close: () => {} };
    });
    const sizes: number[][] = [];
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillRect: () => {},
      drawImage: (_: unknown, ...box: number[]) => sizes.push(box),
    } as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) => done(new Blob(["x"])));
    const { container } = show({ item: { ...saved, photos: ["1", "2", "3"] } });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = (name: string) => new File(["x"], name, { type: "image/jpeg" });

    await userEvent.upload(input, [file("a.jpg"), file("notes.heic")]);
    expect(await alert()).toContain("Couldn't read notes.heic.");
    expect(kept()).toBe(4);
    expect(sizes).toEqual([[0, 0, 800, 400]]);

    await userEvent.upload(input, [file("b.jpg"), file("c.jpg"), file("d.jpg")]);
    await waitFor(() => expect(kept()).toBe(6));
    expect(await alert()).toBe("Add up to 6 photos.");
  });
});

test("adding another keeps the brand, category and size, and empties the rest", async () => {
  render(<NewItemForm brand="Acme" brands={[]} tags={[]} lastSizes={{ Shoes: "UK 9" }} />);
  await userEvent.selectOptions(field("Category"), "Shoes");
  await userEvent.clear(size());
  await userEvent.type(size(), "UK 10");
  await userEvent.type(field("Item name"), "Boots");
  await press("Save and add another");

  expect(await screen.findByText("Saved. 1 added so far.")).toBeDefined();
  expect([brand().value, field("Category").value, size().value]).toEqual(["Acme", "Shoes", "UK 10"]);
  expect(field("Item name").value).toBe("");
  expect(router.replace).not.toHaveBeenCalled();
});
