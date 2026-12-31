import { beforeEach, expect, test, vi } from "vitest";
import { getPhoto, hasPhoto } from "@/lib/queries";
import { GET } from "./route";

vi.mock("@/lib/queries", () => ({ getPhoto: vi.fn(), hasPhoto: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireUser: async () => ({ id: "user-1" }) }));

const get = (query = "", etag = "") =>
  GET(new Request(`http://localhost/photos/photo-1${query}`, { headers: { "If-None-Match": etag } }), {
    params: Promise.resolve({ id: "photo-1" }),
  });

beforeEach(() => {
  vi.mocked(getPhoto).mockReset().mockResolvedValue(Buffer.from("bytes"));
  vi.mocked(hasPhoto).mockReset().mockResolvedValue(true);
});

test("sends the user's photo, and makes the browser ask again each time", async () => {
  const response = await get("?size=thumb");

  expect(await response.text()).toBe("bytes");
  expect(getPhoto).toHaveBeenCalledWith("user-1", "photo-1", "thumb");
  expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
});

test("confirms a cached photo without reading it again", async () => {
  const etag = (await get()).headers.get("ETag") ?? "";
  vi.mocked(getPhoto).mockClear();

  expect((await get("", etag)).status).toBe(304);
  expect(getPhoto).not.toHaveBeenCalled();
  // The thumbnail is another image, so the same tag doesn't match it.
  expect((await get("?size=thumb", etag)).status).toBe(200);
});

test("does not confirm a cached photo that is not the user's", async () => {
  const etag = (await get()).headers.get("ETag") ?? "";
  vi.mocked(hasPhoto).mockResolvedValue(false);
  vi.mocked(getPhoto).mockResolvedValue(null as never);

  expect((await get("", etag)).status).toBe(404);
});
