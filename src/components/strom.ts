import type { ChatEvent } from "@/app/api/gespraech/route";

/** Der Strom einer Antwort, für das Gespräch (`chat.tsx`) und die Wohnung (`wohnung.tsx`). */

export const LOST = "Die Verbindung ist abgerissen. Damon arbeitet weiter, schau gleich noch einmal nach.";

type Piece = Extract<ChatEvent, { art: "text" | "quittungen" }>;

/** Schickt die Nachricht und liest die Antwort Zeile für Zeile. Rückgabe: was schiefging, sonst `null`. */
export async function talk(text: string, onPiece: (piece: Piece) => void): Promise<string | null> {
  const response = await fetch("/api/gespraech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!response.ok || !response.body) {
    const answer = (await response.json().catch(() => null)) as { fehler?: string } | null;
    return answer?.fehler ?? LOST;
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return LOST;
    const lines = (rest + value).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      const event = JSON.parse(line) as ChatEvent;
      if (event.art === "ende") return null;
      if (event.art === "fehler") return event.text;
      onPiece(event);
    }
  }
}
