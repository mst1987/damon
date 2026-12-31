import { exchange } from "@/lib/zugang";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const tokens = exchange(new URLSearchParams((await request.text()).slice(0, 5000)));
  const headers = { "Cache-Control": "no-store" };
  return tokens
    ? Response.json({ ...tokens, scope: "damon" }, { headers })
    : Response.json({ error: "invalid_grant" }, { status: 400, headers });
}
