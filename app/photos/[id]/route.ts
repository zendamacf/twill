import { getPhoto, hasPhoto } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export async function GET(request: Request, { params }: RouteContext<"/photos/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const size = new URL(request.url).searchParams.get("size") === "thumb" ? "thumb" : "image";
  // The browser asks each time, so a cached photo is not shown after log out.
  // A photo never changes (replacing one makes a new id), so the id works as the ETag.
  const headers = { ETag: `"${id}-${size}"`, "Cache-Control": "private, no-cache" };
  // A cached photo needs only the ownership check, not the bytes.
  if (request.headers.get("If-None-Match") === headers.ETag && (await hasPhoto(user.id, id))) {
    return new Response(null, { status: 304, headers });
  }

  const data = await getPhoto(user.id, id, size);
  if (!data) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(data), { headers: { ...headers, "Content-Type": "image/webp" } });
}
