import { checkOwnRequest } from "@/lib/auth";
import { loadBoard } from "@/lib/tickets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Der Stand der Tickets für das Projektzimmer. */
export async function GET(request: Request) {
  const denied = await checkOwnRequest(request);
  if (denied) return denied;
  return Response.json(loadBoard(), { headers: { "Cache-Control": "no-store" } });
}
