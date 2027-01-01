import { revalidatePath } from "next/cache";

import { checkOwnRequest } from "@/lib/auth";
import * as handeln from "@/lib/handeln";
import { loadToday } from "@/lib/heute";
import { CARD_TAG } from "@/lib/karte";
import { withIcon } from "@/lib/push";
import { nextCard } from "@/lib/wecker";

export const runtime = "nodejs";

/**
 * Die Knöpfe direkt am Hinweis. Der Aufruf kommt aus `public/sw.js`. Hängt er an
 * der Heute-Karte, kommt gleich die nächste mit zurück.
 */
export async function POST(request: Request) {
  const denied = await checkOwnRequest(request);
  if (denied) return denied;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const text = (name: string) => (typeof body?.[name] === "string" ? (body[name] as string) : "");
  const idea = Number(text("idee"));

  let outcome: handeln.Outcome = { ok: false, error: "Das kenne ich nicht." };
  if (text("aktion") === "erledigt") outcome = await handeln.complete(text("quelle"), text("id"));
  else if (text("aktion") === "spaeter") outcome = await handeln.later(text("quelle"), text("id"));
  else if (text("aktion") === "ja") {
    outcome = idea > 0 ? await handeln.acceptIdea(idea) : await handeln.accept(text("key"), text("zeit"));
  } else if (text("aktion") === "nein") {
    outcome = idea > 0 ? handeln.declineIdea(idea) : handeln.decline(text("key"));
  }
  revalidatePath("/", "layout");

  const card = outcome.ok && text("tag") === CARD_TAG ? nextCard(await loadToday()) : null;
  return Response.json({ ok: outcome.ok, karte: card && withIcon(card) }, { status: outcome.ok ? 200 : 409 });
}
