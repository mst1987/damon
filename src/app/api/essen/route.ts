import { checkOwnRequest } from "@/lib/auth";
import { loadBook } from "@/lib/essen-laden";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Der Essensplan mit Rezepten, Vorrat und allem, was nicht auf den Tisch kommt. Geholt wird er erst, wenn er aufgeht. */
export async function GET(request: Request) {
  const denied = await checkOwnRequest(request);
  if (denied) return denied;
  return Response.json(await loadBook(), { headers: { "Cache-Control": "no-store" } });
}
