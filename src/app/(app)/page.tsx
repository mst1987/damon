import Link from "next/link";

import {
  acceptSuggestion,
  addTask,
  addToShopping,
  closeDay,
  complete,
  declineSuggestion,
  postpone,
} from "@/aktionen";
import { DoneTask, OpenTask, TaskFields } from "@/components/aufgabe";
import { Damon } from "@/components/damon";
import { ActionForm, Submit } from "@/components/formular";
import { requireLogin } from "@/lib/auth";
import { loadToday } from "@/lib/heute";
import { dayLine, moodFor, pickNext } from "@/lib/plan";
import { formatDay } from "@/lib/zeit";

export const dynamic = "force-dynamic";

export default async function TodayPage() {
  await requireLogin();
  const { now, household, open, done, closed, upcoming, suggestions } = await loadToday();
  const next = closed ? null : pickNext(open, now);
  const mood = moodFor({ open, doneCount: done.length, closed, now });

  return (
    <>
      <header>
        <h1>{formatDay(now.day)}</h1>
        <p>{dayLine(open, done.length, now)}</p>
      </header>

      <section className="jetzt" aria-label="Jetzt dran">
        <div>
          {next ? (
            <>
              <p className="wann">
                {next.waiting
                  ? `Als Nächstes, um ${next.item.time} Uhr`
                  : next.item.time && next.item.day === now.day
                    ? `Jetzt dran, ${next.item.time} Uhr`
                    : "Jetzt dran"}
              </p>
              <h2>{next.item.title}</h2>
              <div className="reihe">
                <ActionForm action={complete}>
                  <input type="hidden" name="id" value={next.item.id} />
                  <input type="hidden" name="quelle" value={next.item.source} />
                  <Submit className="knopf gross">Erledigt</Submit>
                </ActionForm>
                <form action={postpone}>
                  <input type="hidden" name="id" value={next.item.id} />
                  <input type="hidden" name="quelle" value={next.item.source} />
                  <Submit className="knopf gross rand">15 Min. später</Submit>
                </form>
              </div>
            </>
          ) : closed ? (
            <>
              <h2>Feierabend</h2>
              <p>Bis morgen melde ich mich nicht mehr.</p>
              <form action={closeDay}>
                <input type="hidden" name="zu" value="0" />
                <Submit className="knopf rand">Tag wieder öffnen</Submit>
              </form>
            </>
          ) : done.length > 0 ? (
            <>
              <h2>Alles geschafft</h2>
              <Link className="knopf rand" href="/abend">Tag abschließen</Link>
            </>
          ) : (
            <>
              <h2>Was hast du heute vor?</h2>
              <p>Trag unten die erste Sache ein, ich erinnere dich daran.</p>
            </>
          )}
        </div>
        <Damon mood={mood} time={next && !next.waiting ? next.item.time : null} />
      </section>

      {suggestions.length > 0 && (
        <section>
          <h2>Ich schlage vor</h2>
          <ul className="liste">
            {suggestions.map((entry) => (
              <li key={entry.key} className="vorschlag">
                <p>{entry.text}</p>
                <div className="reihe">
                  <ActionForm action={acceptSuggestion}>
                    <input type="hidden" name="key" value={entry.key} />
                    <input type="hidden" name="zeit" value={"time" in entry.action ? entry.action.time : ""} />
                    <Submit>{entry.accept}</Submit>
                  </ActionForm>
                  <form action={declineSuggestion}>
                    <input type="hidden" name="key" value={entry.key} />
                    <Submit className="knopf leise">Nein</Submit>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="spalten">
        <section>
          <h2>Dein Tag</h2>
          {open.length + done.length === 0 && <p className="gedaempft">Noch nichts eingetragen.</p>}
          <ul className="liste">
            {open.map((item) => (
              <OpenTask key={`${item.source}-${item.id}`} item={item} now={now} />
            ))}
            {done.map((item) => (
              <DoneTask key={item.id} item={item} />
            ))}
          </ul>
          {upcoming.length > 0 && (
            <>
              <h2>Später</h2>
              <ul className="liste">
                {upcoming.map((item) => (
                  <OpenTask key={item.id} item={item} now={now} showDay />
                ))}
              </ul>
            </>
          )}
        </section>

        <div>
          <section>
            <h2>Neue Aufgabe</h2>
            <ActionForm action={addTask} className="felder">
              <TaskFields day={now.day} />
              <Submit>Eintragen</Submit>
            </ActionForm>
          </section>

          {household.status === "da" && (
            <section>
              <h2>Einkaufsliste</h2>
              <p>{household.data.shopping.length > 0 ? household.data.shopping.join(", ") : "Die Liste ist leer."}</p>
              <ActionForm action={addToShopping} className="zeile">
                <input name="artikel" required maxLength={100} aria-label="Artikel" placeholder="Zum Beispiel Milch" autoComplete="off" />
                <Submit>Dazu</Submit>
              </ActionForm>
              {household.data.meal && <p>Heute gibt es {household.data.meal}.</p>}
            </section>
          )}
          {household.status === "fehler" && (
            <section>
              <h2>Haushalt</h2>
              <p className="gedaempft">
                Die Haushaltsaufgaben fehlen gerade. {household.reason}
              </p>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
