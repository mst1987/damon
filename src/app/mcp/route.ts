import { loadForClaude } from "@/lib/heute";
import { answerRpc } from "@/lib/mcp";
import { accessValid, publicOrigin } from "@/lib/zugang";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Der Anschluss für die Claude-App (siehe `lib/mcp.ts`). Ohne gültigen Schlüssel beginnt die Anmeldung. */
export async function POST(request: Request) {
  if (!accessValid(request.headers.get("authorization"))) {
    const metadata = `${publicOrigin(request.headers)}/.well-known/oauth-protected-resource/mcp`;
    return Response.json(
      { error: "invalid_token" },
      { status: 401, headers: { "WWW-Authenticate": `Bearer resource_metadata="${metadata}"` } }
    );
  }
  const message: unknown = await request.json().catch(() => null);
  const answer = await answerRpc(message, loadForClaude);
  return answer ? Response.json(answer) : new Response(null, { status: 202 });
}

/** Von sich aus schickt Damon hier nichts, eine offene Leitung gibt es deshalb nicht. */
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
