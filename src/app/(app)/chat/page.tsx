import type { Metadata } from "next";

import { OpenTask } from "@/components/aufgabenblatt";
import { Chat } from "@/components/chat";
import { DaySheet } from "@/components/kalenderblatt";
import { AliveDamon } from "@/components/figur";
import { MiniShelf } from "@/components/regal";
import { Tile } from "@/components/zeichen";
import { ideaById } from "@/lib/alltag";
import { chatMessages } from "@/lib/aufgaben";
import { requireLogin } from "@/lib/auth";
import { hasClaude } from "@/lib/claude";
import { MAX_MESSAGE } from "@/lib/gespraech";
import { loadToday, type Today } from "@/lib/heute";
import { isLate } from "@/lib/plan";

export const metadata: Metadata = { title: "Damon" };
export const dynamic = "force-dynamic";

const ASKED: Record<string, string> = { planen: "Plane meinen Tag", kochen: "Was koche ich heute?", ideen: "Was könnte ich heute angehen?" };

/** Was ein Knopf anderswo ins Gespräch mitgibt. Der Wortlaut kommt von hier, nie aus der Adresse. */
function opening({ hilfe, idee, frage }: Record<string, string | undefined>, today: Today): string | undefined {
  if (frage && Object.hasOwn(ASKED, frage)) return ASKED[frage];
  if (hilfe) {
    const [source, id] = [hilfe.slice(0, hilfe.indexOf(":")), hilfe.slice(hilfe.indexOf(":") + 1)];
    const item = [...today.open, ...today.upcoming].find((entry) => entry.source === source && entry.id === id);
    return item && `Hilf mir bei „${item.title}“.`;
  }
  const idea = idee ? ideaById(Number(idee)) : null;
  return idea ? `Erzähl mir mehr zu deiner Idee: ${idea.text}` : undefined;
}

/** Vorschläge zum Losreden, passend zum Tag. */
function starters({ open, now, household }: Today): string[] {
  const hard = open.find((item) => isLate(item, now)) ?? open.find((item) => !item.time);
  return [
    open.length > 1 ? ASKED.planen : ASKED.ideen,
    hard ? `Hilf mir bei „${hard.title}“` : "Ich will eine neue Gewohnheit anfangen",
    household.status === "da" && !household.data.meal ? ASKED.kochen : "Setz Milch und Brot auf die Liste",
  ];
}

export default async function ChatPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireLogin();
  const today = await loadToday();
  const ready = hasClaude();
  const home = today.household.status === "da" ? today.household.data : null;
  return (
    <div className="chatseite">
      <Chat
        messages={chatMessages(40)}
        ready={ready}
        maxLength={MAX_MESSAGE}
        ideas={starters(today)}
        start={opening(await searchParams, today)}
      >
        <AliveDamon mood={ready ? "bereit" : "schlaeft"} />
        <h1>{ready ? "Was kann ich dir abnehmen?" : "Zum Reden fehlt mir noch etwas"}</h1>
        <p>
          {ready
            ? "Schreib, wie du sprichst. Ich plane, trage ein, streiche, suche etwas heraus oder schreibe dir einen Text."
            : "Der Schlüssel für Claude ist noch nicht eingetragen. Alles andere geht schon."}
        </p>
      </Chat>
      <aside aria-label="Dein Tag">
        <h2>Heute offen</h2>
        {today.open.length === 0 ? (
          <p className="gedaempft">Nichts mehr.</p>
        ) : (
          <ul className="kompakt">
            {today.open.slice(0, 9).map((item) => (
              <li key={`${item.source}-${item.id}`}>
                <OpenTask item={item}>
                  {item.source === "haushalt" ? <DaySheet day={item.day ?? today.now.day} today={today.now.day} size="klein" /> : <Tile title={item.title} size={32} />}
                  <span className="titel">{item.title}</span>
                  {item.time && <time>{item.time}</time>}
                </OpenTask>
              </li>
            ))}
          </ul>
        )}
        {home && <MiniShelf articles={home.shopping} cart={home.cart.length} />}
      </aside>
    </div>
  );
}
