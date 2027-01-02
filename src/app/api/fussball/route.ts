import { checkOwnRequest } from "@/lib/auth";
import { loadFootball } from "@/lib/fussball";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Spieltag und Tabelle. `again` sagt dem Browser, wann er wieder fragen soll; läuft ein Spiel, ist das eine Minute. */
export async function GET(request: Request) {
  const denied = await checkOwnRequest(request);
  if (denied) return denied;
  return Response.json({ fussball: await loadFootball() }, { headers: { "Cache-Control": "no-store" } });
}
