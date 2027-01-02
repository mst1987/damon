import * as aufgaben from "@/lib/aufgaben";
import { checkOwnRequest } from "@/lib/auth";
import { hasClaude } from "@/lib/claude";
import { converse, describeError, MAX_MESSAGE, MESSAGES_PER_DAY } from "@/lib/gespraech";
import { loadForClaude } from "@/lib/heute";
import type { Receipt } from "@/lib/zurueck";

export const runtime = "nodejs";
/** Mit Suche und mehreren Werkzeugen dauert eine Antwort auch mal länger. */
export const maxDuration = 300;

/** Eine Zeile JSON je Ereignis, damit die Antwort schon beim Entstehen zu lesen ist. */
export type ChatEvent =
  | { art: "text"; text: string }
  | { art: "quittungen"; quittungen: Receipt[] }
  | { art: "fehler"; text: string }
  | { art: "ende" };

export async function POST(request: Request) {
  const denied = await checkOwnRequest(request);
  if (denied) return denied;

  const refuse = (text: string) => Response.json({ fehler: text }, { status: 400 });
  const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text || text.length > MAX_MESSAGE) return refuse(`Bitte schreib mir etwas, höchstens ${MAX_MESSAGE} Zeichen.`);
  if (!hasClaude()) return refuse("Der Schlüssel für Claude fehlt noch.");
  const today = await loadForClaude();
  const { day } = today.now;
  if (!aufgaben.takeTurn("chat", day, MESSAGES_PER_DAY)) {
    return refuse("Für heute ist die Grenze erreicht. Morgen geht es weiter.");
  }

  // Zuerst speichern: Fällt Claude aus, ist die Nachricht nicht verloren.
  aufgaben.addChatMessage("user", text, day);
  const encoder = new TextEncoder();
  // Ist die App inzwischen zu, läuft die Antwort trotzdem zu Ende und wird gespeichert.
  let open = true;
  const stream = new ReadableStream<Uint8Array>({
    cancel() {
      open = false;
    },
    async start(controller) {
      const send = (event: ChatEvent) => {
        if (open) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        const reply = await converse(aufgaben.chatMessages(40), today, {
          onText: (piece) => send({ art: "text", text: piece }),
          onReceipts: (receipts) => send({ art: "quittungen", quittungen: [...receipts] }),
        });
        aufgaben.addChatMessage("assistant", reply.text, day, reply.receipts);
        send({ art: "ende" });
      } catch (error) {
        console.error("gespräch:", (error as { status?: number }).status ?? "", (error as Error).message);
        send({ art: "fehler", text: describeError(error) });
      }
      if (open) controller.close();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      // Nginx soll die Stücke durchreichen, statt sie zu sammeln.
      "X-Accel-Buffering": "no",
    },
  });
}
