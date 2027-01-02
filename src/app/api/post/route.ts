import { checkOwnRequest } from "@/lib/auth";
import { loadPost } from "@/lib/post";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Der Stand der Post für das Zimmer. */
export async function GET(request: Request) {
  const denied = await checkOwnRequest(request);
  if (denied) return denied;
  return Response.json(loadPost(), { headers: { "Cache-Control": "no-store" } });
}
