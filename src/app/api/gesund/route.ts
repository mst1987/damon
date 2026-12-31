import { database } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Lebenszeichen für Docker und den Leitstand. */
export function GET() {
  database().prepare("SELECT 1").get();
  return Response.json({ ok: true });
}
