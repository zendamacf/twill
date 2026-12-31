import { beforeEach, describe, expect, test, vi } from "vitest";
import { download, ImportError } from "@/lib/fetch-remote";
import { processPhoto } from "@/lib/photos";
import { getSavedChoices, importItems, insertItem, previewImport, removeItem, updateItem } from "@/lib/queries";
import { QuotaError } from "@/lib/quota";
import { requireUser } from "@/lib/session";
import { checkCsv, deleteItem, fetchPhoto, findPhotos, importCsv, saveItem } from "./actions";

vi.mock("next/headers", () => ({}));
vi.mock("next/navigation", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => ({}));
vi.mock("@/lib/session", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/photos", () => ({ processPhoto: vi.fn(), shrinkPhoto: vi.fn() }));
vi.mock("@/lib/fetch-remote", async (original) => ({
  ...(await original<typeof import("@/lib/fetch-remote")>()),
  download: vi.fn(),
}));
vi.mock("@/lib/queries", () => ({
  getSavedChoices: vi.fn(),
  importItems: vi.fn(),
  insertItem: vi.fn(),
  previewImport: vi.fn(),
  removeItem: vi.fn(),
  updateItem: vi.fn(),
}));

const link = "https://shop.example/private-taste";
const stored = { image: Buffer.from("image"), thumb: Buffer.from("thumb") };

function itemForm(...photos: (string | File)[]) {
  const form = new FormData();
  form.set("brand", "Acme");
  form.set("category", "Tops");
  form.set("version", "7");
  for (const photo of photos) form.append("photo", photo);
  return form;
}

function csvForm(text: string) {
  const form = new FormData();
  form.set("file", new File([text], "clothes.csv"));
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-1", email: "a@example.com" });
  vi.mocked(processPhoto).mockResolvedValue(stored);
});

// Anyone can call a server action, whatever page they can open.
test.each<[string, () => Promise<unknown>]>([
  ["saveItem", () => saveItem(null, itemForm())],
  ["deleteItem", () => deleteItem("item-1")],
  ["findPhotos", () => findPhotos(link)],
  ["fetchPhoto", () => fetchPhoto(link)],
  ["checkCsv", () => checkCsv(csvForm("Brand,Category\nAcme,Tops"))],
  ["importCsv", () => importCsv(csvForm("Brand,Category\nAcme,Tops"))],
])("%s does nothing for a visitor who is not logged in", async (_, action) => {
  vi.mocked(requireUser).mockRejectedValue(new Error("redirected to log in"));

  await expect(action()).rejects.toThrow("redirected to log in");
  for (const work of [insertItem, updateItem, getSavedChoices, removeItem, previewImport, importItems, download]) {
    expect(work).not.toHaveBeenCalled();
  }
});

describe("saveItem", () => {
  const photo = (bytes = 1) => new File([new Uint8Array(bytes)], "photo.jpg");

  test("keeps the order of saved and new photos", async () => {
    vi.mocked(updateItem).mockResolvedValue("saved");

    expect(await saveItem("item-1", itemForm("photo-2", photo(), "photo-1"))).toEqual({});
    expect(updateItem).toHaveBeenCalledWith(
      "user-1",
      "item-1",
      expect.objectContaining({ brand: "Acme" }),
      ["photo-2", stored, "photo-1"],
      "7",
    );
  });

  test.each([
    ["too many photos", itemForm(..."1234567"), "Add up to 6 photos."],
    ["a photo that is too large", itemForm(photo(5 * 1024 * 1024 + 1)), "One of the photos is too large."],
  ])("refuses %s without reading them", async (_, form, error) => {
    expect(await saveItem(null, form)).toEqual({ error });
    expect(processPhoto).not.toHaveBeenCalled();
    expect(insertItem).not.toHaveBeenCalled();
  });

  test("saves nothing when a photo can't be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(processPhoto).mockRejectedValue(new Error("Unsupported image format"));

    expect(await saveItem(null, itemForm(photo()))).toEqual({
      error: "One of the photos isn't an image Twill can read.",
    });
    expect(insertItem).not.toHaveBeenCalled();
  });

  test.each([
    ["missing", "This item no longer exists."],
    ["conflict", "This item changed somewhere else. Reload the page, then edit again."],
  ] as const)("explains an edit that ends as %s", async (outcome, error) => {
    vi.mocked(updateItem).mockResolvedValue(outcome);

    expect(await saveItem("item-1", itemForm())).toEqual({ error });
  });

  test("shows a limit to the user, but not a fault", async () => {
    vi.mocked(insertItem).mockRejectedValueOnce(new QuotaError("Your photo storage is full."));
    expect(await saveItem(null, itemForm())).toEqual({ error: "Your photo storage is full." });

    vi.mocked(insertItem).mockRejectedValueOnce(new Error("connection lost"));
    await expect(saveItem(null, itemForm())).rejects.toThrow("connection lost");
  });
});

describe("findPhotos", () => {
  const answer = (type: string, body = "") =>
    vi.mocked(download).mockResolvedValue({ body: Buffer.from(body), type, url: `${link}?moved` });

  test("takes a link to an image as its only photo", async () => {
    answer("image/jpeg");

    expect(await findPhotos(link)).toMatchObject({ images: [`${link}?moved`] });
  });

  test("says when a page has no photos", async () => {
    answer("text/html", "<p>Nothing here</p>");

    expect(await findPhotos(link)).toEqual({ error: expect.stringContaining("No photos found on that page.") });
  });

  test("explains a refused link, and logs a fault without the link", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(download).mockRejectedValueOnce(new ImportError("That link is not public."));
    expect(await findPhotos(link)).toEqual({ error: "That link is not public." });
    expect(log).not.toHaveBeenCalled();

    vi.mocked(download).mockRejectedValueOnce(new Error("socket hang up"));
    expect(await findPhotos(link)).toEqual({ error: expect.stringContaining("Couldn't load that link.") });
    expect(String(log.mock.calls)).not.toContain("private-taste");
  });

  test("limits downloads, counting both kinds together", async () => {
    vi.mocked(requireUser).mockResolvedValue({ id: "busy-user", email: "b@example.com" });
    answer("image/jpeg");
    for (let index = 0; index < 60; index++) await findPhotos(link);
    vi.mocked(download).mockClear();

    expect(await fetchPhoto(link)).toEqual({ error: "Too many imports. Try again in 15 minutes." });
    expect(download).not.toHaveBeenCalled();
  });
});

describe("CSV files", () => {
  const plan = { items: [], skipped: [] };

  test("a check adds nothing, and an import does", async () => {
    vi.mocked(previewImport).mockResolvedValue(plan);
    vi.mocked(importItems).mockResolvedValue(plan);
    const table = { header: ["Brand", "Category", "Shelf"], rows: [{ line: 2, cells: ["Acme", "Tops", "3"] }] };
    const form = csvForm("Brand,Category,Shelf\nAcme,Tops,3");

    expect(await checkCsv(form)).toMatchObject({ ignored: ["Shelf"], added: 0 });
    expect(previewImport).toHaveBeenCalledWith("user-1", table);
    expect(importItems).not.toHaveBeenCalled();

    await importCsv(form);
    expect(importItems).toHaveBeenCalledWith("user-1", table);
  });

  test("refuses a form with no file", async () => {
    expect(await importCsv(new FormData())).toEqual({ error: "Choose a CSV file." });
  });
});
