import type { Metadata } from "next";

import { clearChat } from "@/aktionen";
import { Chat } from "@/components/chat";
import { Damon } from "@/components/damon";
import { Submit } from "@/components/formular";
import { chatMessages } from "@/lib/aufgaben";
import { requireLogin } from "@/lib/auth";
import { hasClaude, MAX_MESSAGE } from "@/lib/gespraech";

export const metadata: Metadata = { title: "Chat" };
export const dynamic = "force-dynamic";
/** Mit Suche und mehreren Werkzeugen dauert eine Antwort auch mal länger. */
export const maxDuration = 300;

export default async function ChatPage() {
  await requireLogin();
  const messages = chatMessages(40);
  const ready = hasClaude();
  return (
    <div className="chat">
      {messages.length > 0 ? (
        <form action={clearChat} className="leeren">
          <Submit className="knopf leise">Gespräch leeren</Submit>
        </form>
      ) : (
        <div className="empfang">
          <Damon mood={ready ? "bereit" : "schlaeft"} />
          <h1>{ready ? "Was kann ich dir abnehmen?" : "Zum Reden fehlt mir noch etwas"}</h1>
          <p>
            {ready
              ? "Schreib, wie du sprichst. Ich plane, trage ein, verschiebe und hake ab."
              : "Der Schlüssel für Claude ist noch nicht eingetragen. Alles andere geht schon."}
          </p>
        </div>
      )}
      <Chat messages={messages} ready={ready} maxLength={MAX_MESSAGE} />
    </div>
  );
}
