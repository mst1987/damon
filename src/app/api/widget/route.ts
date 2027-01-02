import { checkOwnRequest } from "@/lib/auth";
import { boardCard } from "@/lib/brett";
import { loadToday } from "@/lib/heute";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Der Inhalt für das Widget in Windows (`lib/brett.ts`). Der Aufruf kommt aus `public/sw.js`. */
export async function GET(request: Request) {
  const denied = await checkOwnRequest(request);
  if (denied) return denied;
  return Response.json(boardCard(await loadToday()), { headers: { "Cache-Control": "no-store" } });
}
