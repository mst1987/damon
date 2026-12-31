import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

import { accept, complete, decline, later } from "@/lib/handeln";
import { SESSION_COOKIE, sessionEnv, sessionValid } from "@/lib/sitzung";

export const runtime = "nodejs";

/** Die Knöpfe direkt am Hinweis. Der Aufruf kommt aus `public/sw.js`. */
export async function POST(request: Request) {
  // Das Cookie allein genügt nicht: Eine Nachbar-Subdomain schickte es mit.
  if (request.headers.get("sec-fetch-site") !== "same-origin") {
    return Response.json({ ok: false }, { status: 403 });
  }
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await sessionValid(token, sessionEnv()))) return Response.json({ ok: false }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const text = (name: string) => (typeof body?.[name] === "string" ? (body[name] as string) : "");

  let ok = false;
  if (text("aktion") === "erledigt") ok = await complete(text("quelle"), text("id"));
  else if (text("aktion") === "spaeter") ok = await later(text("quelle"), text("id"));
  else if (text("aktion") === "ja") ok = await accept(text("key"), text("zeit"));
  else if (text("aktion") === "nein") {
    decline(text("key"));
    ok = true;
  }
  revalidatePath("/", "layout");
  return Response.json({ ok }, { status: ok ? 200 : 409 });
}
