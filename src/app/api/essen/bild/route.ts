import { checkOwnRequest } from "@/lib/auth";
import { PHOTO_HEADERS } from "@/lib/essen-daten";
import { loadPhoto } from "@/lib/essen-laden";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Das Foto zu einem Rezept aus dem Haushalt: `/api/essen/bild?gericht=<Kennung>`. Nur echte Bilder, kein SVG. */
export async function GET(request: Request) {
  const denied = await checkOwnRequest(request);
  if (denied) return denied;
  const id = new URL(request.url).searchParams.get("gericht") ?? "", photo = id && id.length <= 100 ? await loadPhoto(id) : null;
  if (!photo) return new Response(null, { status: 404 });
  return new Response(photo.bytes, { headers: { ...PHOTO_HEADERS, "Content-Type": photo.type } });
}
