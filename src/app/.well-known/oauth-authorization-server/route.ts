import { publicOrigin } from "@/lib/zugang";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const origin = publicOrigin(request.headers);
  return Response.json({
    issuer: origin,
    authorization_endpoint: `${origin}/freigabe`,
    token_endpoint: `${origin}/api/zugang/token`,
    registration_endpoint: `${origin}/api/zugang/anmelden`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: ["damon"],
  });
}
