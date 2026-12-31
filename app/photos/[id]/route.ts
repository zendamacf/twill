import { getPhoto } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export async function GET(request: Request, { params }: RouteContext<"/photos/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const size = new URL(request.url).searchParams.get("size") === "thumb" ? "thumb" : "image";
  const data = await getPhoto(user.id, id, size);
  if (!data) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      "X-Content-Type-Options": "nosniff",
      // A photo never changes: replacing one makes a new id.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
