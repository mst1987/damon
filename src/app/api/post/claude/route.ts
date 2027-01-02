import { checkOwnRequest } from "@/lib/auth";
import { askAboutMail, isWish } from "@/lib/post-claude";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * „Antwort vorschlagen“ oder „Zusammenfassen“, für genau eine Mail und nur auf
 * einen Tipp: `{ id, wish: "antwort" | "kurz", hint? }`. Ob sie zu Claude darf,
 * entscheidet `post-claude.ts`.
 */
export async function POST(request: Request) {
  const denied = await checkOwnRequest(request);
  if (denied) return denied;
  const { id, wish, hint } = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (typeof id !== "string" || !isWish(wish)) return Response.json({ ok: false, error: "Das habe ich nicht verstanden." }, { status: 400 });
  return Response.json(await askAboutMail(id, wish, typeof hint === "string" ? hint : ""), { headers: { "Cache-Control": "no-store" } });
}
