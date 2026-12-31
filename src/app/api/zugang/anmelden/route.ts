import { registerClient } from "@/lib/zugang";

export const runtime = "nodejs";

/** Claude stellt sich vor (RFC 7591). Einen Zugang gibt es dafür noch nicht, der braucht das „Erlauben“. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const client = registerClient({ name: body?.client_name, redirects: body?.redirect_uris });
  if (!client) {
    return Response.json(
      { error: "invalid_redirect_uri", error_description: "Nur Claude kann sich hier anmelden." },
      { status: 400 }
    );
  }
  return Response.json(
    {
      client_id: client.id,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: client.name,
      redirect_uris: client.redirects,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: "damon",
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
