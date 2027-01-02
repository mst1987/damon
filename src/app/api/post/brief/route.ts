import { checkOwnRequest } from "@/lib/auth";
import { openLetter } from "@/lib/post";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Eine Mail zum Lesen: `?id=…`. */
export async function GET(request: Request) {
  const denied = await checkOwnRequest(request);
  if (denied) return denied;
  const id = new URL(request.url).searchParams.get("id") ?? "";
  return Response.json(await openLetter(id), { headers: { "Cache-Control": "no-store" } });
}
