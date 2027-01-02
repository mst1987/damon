import { checkOwnRequest } from "@/lib/auth";
import { loadPaper } from "@/lib/nachrichten";
import { paperChoice } from "@/lib/zeitung-wahl";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Die ganze Zeitung mit ihren Rubriken. Der Browser fragt Damon, nicht die Sender. */
export async function GET(request: Request) {
  const denied = await checkOwnRequest(request);
  if (denied) return denied;
  return Response.json(await loadPaper(paperChoice()), { headers: { "Cache-Control": "no-store" } });
}
