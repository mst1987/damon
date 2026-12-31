import { publicOrigin } from "@/lib/zugang";

export const dynamic = "force-dynamic";

/** Sagt Claude, wer hier Schlüssel ausgibt: Damon selbst. */
export function GET(request: Request) {
  const origin = publicOrigin(request.headers);
  return Response.json({
    resource: `${origin}/mcp`,
    authorization_servers: [origin],
    bearer_methods_supported: ["header"],
    scopes_supported: ["damon"],
    resource_name: "Damon",
  });
}
