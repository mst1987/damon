import Link from "next/link";

import {
  acceptSuggestion,
  addToShopping,
  closeDay,
  complete,
  declineSuggestion,
  postpone,
} from "@/aktionen";
import { DoneTask, OpenTask } from "@/components/aufgabe";
import { Stage } from "@/components/buehne";
import { ActionForm, Submit } from "@/components/formular";
import { Icon } from "@/components/icon";
import { requireLogin } from "@/lib/auth";
import { phaseOf, pinsFor } from "@/lib/buehne";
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
      <Stage
        mood={mood}
        phase={closed ? "nacht" : phaseOf(now.time)}
        time={now.time}
        pins={pinsFor(open, done, now.day)}
      >
          <p className="datum">
            {formatDay(now.day)}. {dayLine(open, done.length, now)}
          </p>
          {next ? (
            <>
              <p className="wann">
                {next.waiting
                  ? `Als Nächstes, um ${next.item.time} Uhr`
                  : next.item.time && next.item.day === now.day
                    ? `Jetzt dran, ${next.item.time} Uhr`
                    : "Jetzt dran"}
              </p>
              <h1>{next.item.title}</h1>
              <div className="reihe">
                <ActionForm key={next.item.id} action={complete}>
                  <input type="hidden" name="id" value={next.item.id} />
                  <input type="hidden" name="quelle" value={next.item.source} />
                  <Submit className="knopf gross" celebrate>Erledigt</Submit>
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
              <h1>Feierabend</h1>
              <p>Bis morgen melde ich mich nicht mehr.</p>
              <form action={closeDay}>
                <input type="hidden" name="zu" value="0" />
                <Submit className="knopf rand">Tag wieder öffnen</Submit>
              </form>
            </>
          ) : done.length > 0 ? (
            <>
              <h1>Alles geschafft</h1>
              <Link className="knopf rand" href="/abend">Tag abschließen</Link>
            </>
          ) : (
            <>
              <h1>Was hast du heute vor?</h1>
              <p>Trag die erste Sache ein, ich erinnere dich daran.</p>
            </>
          )}
      </Stage>

      <div className="spalten heute">
      {suggestions.length > 0 && (
        <section className="vorschlaege">
          <h2><Icon name="idee" /> Ich schlage vor</h2>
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
          {household.status === "da" && (
            <section>
              <h2>Einkaufsliste</h2>
              {household.data.shopping.length > 0 ? (
                <ul className="artikel">
                  {household.data.shopping.map((name, index) => (
                    <li key={`${name}-${index}`}>{name}</li>
                  ))}
                </ul>
              ) : (
                <p className="gedaempft">Die Liste ist leer.</p>
              )}
              <ActionForm action={addToShopping} className="zeile">
                <input name="artikel" required maxLength={100} aria-label="Artikel" placeholder="Was fehlt?" autoComplete="off" />
                <Submit className="rund" label="Auf die Liste setzen"><Icon name="plus" size={22} /></Submit>
              </ActionForm>
              {household.data.meal && (
                <p className="gibt-es"><Icon name="essen" /> Heute gibt es {household.data.meal}.</p>
              )}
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
