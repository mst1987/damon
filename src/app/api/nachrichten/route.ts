import { checkOwnRequest } from "@/lib/auth";
import { loadNews } from "@/lib/nachrichten";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Die Zeitung in der Wohnung. Der Browser fragt Damon, nicht die Sender. */
export async function GET(request: Request) {
  const denied = await checkOwnRequest(request);
  if (denied) return denied;
  return Response.json({ meldungen: await loadNews() }, { headers: { "Cache-Control": "no-store" } });
}
