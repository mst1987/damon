import type { Metadata } from "next";

import { clearChat, sendMessage } from "@/aktionen";
import { ChatEnd } from "@/components/chat-ende";
import { Damon } from "@/components/damon";
import { ActionForm, Submit } from "@/components/formular";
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
      {messages.length === 0 && (
        <section className="jetzt dunkel">
          <div>
            <h1>Was kann ich dir abnehmen?</h1>
            <p>Zum Beispiel: „Plane meinen Samstag“ oder „Der Müll ist draußen, und setz Milch auf die Liste“.</p>
          </div>
          <Damon mood="bereit" />
        </section>
      )}
      <ol className="verlauf" aria-label="Gespräch">
        {messages.map((entry) => (
          <li key={entry.id} className={entry.role === "user" ? "von-dir" : "von-damon"}>
            {entry.text}
          </li>
        ))}
      </ol>
      {ready ? (
        <ActionForm action={sendMessage} className="schreiben">
          <textarea name="text" required maxLength={MAX_MESSAGE} rows={2} aria-label="Nachricht an Damon" placeholder="Schreib Damon" />
          <Submit pendingText="Damon denkt nach …">Senden</Submit>
        </ActionForm>
      ) : (
        <p className="gedaempft">
          Zum Sprechen fehlt mir noch der Schlüssel für Claude (ANTHROPIC_API_KEY in der .env). Alles andere geht auch so.
        </p>
      )}
      {messages.length > 0 && (
        <form action={clearChat}>
          <Submit className="knopf leise">Gespräch leeren</Submit>
        </form>
      )}
      <ChatEnd count={messages.length} />
    </div>
  );
}
