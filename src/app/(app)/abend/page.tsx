import type { Metadata } from "next";

import { closeDay, complete, drop, move } from "@/aktionen";
import { Stage } from "@/components/buehne";
import { ActionForm, Submit } from "@/components/formular";
import { Icon } from "@/components/icon";
import { WeekDots } from "@/components/woche";
import { routineWeek, upcomingTasks } from "@/lib/aufgaben";
import { requireLogin } from "@/lib/auth";
import { loadToday } from "@/lib/heute";
import { moodFor } from "@/lib/plan";
import { phaseOf } from "@/lib/buehne";
import { symbolFor } from "@/lib/symbol";
import { addDays, formatDay, relativeDay } from "@/lib/zeit";

export const metadata: Metadata = { title: "Tagesabschluss" };
export const dynamic = "force-dynamic";

export default async function EveningPage() {
  await requireLogin();
  const { now, open, done, closed } = await loadToday();
  const tomorrow = addDays(now.day, 1);
  const planned = upcomingTasks(now.day).filter((item) => item.day === tomorrow);
  const weeks = routineWeek(now.day);
  const left = open.length;

  return (
    <>
      <Stage
        line={false}
        mood={moodFor({ open: [], doneCount: done.length, closed, now })}
        phase={closed || phaseOf(now.time) === "nacht" ? "nacht" : "abend"}
        time={now.time}
      >
          <h1>{closed ? "Der Tag ist zu" : left > 0 ? "Was passiert mit dem Rest?" : "Nichts mehr offen"}</h1>
          <p>
            {done.length === 1 ? "Eine Aufgabe" : `${done.length} Aufgaben`} geschafft
            {left > 0 ? `, ${left} noch offen.` : "."}
          </p>
          <form action={closeDay}>
            <input type="hidden" name="zu" value={closed ? "0" : "1"} />
            <Submit className="knopf gross">{closed ? "Tag wieder öffnen" : "Tag abschließen"}</Submit>
          </form>
      </Stage>

      <div className="spalten">
        <section>
          <h2>Noch offen</h2>
          {left === 0 && <p className="gedaempft">Alles entschieden.</p>}
          <ul className="liste">
            {open.map((item) => (
              <li key={`${item.source}-${item.id}`} className="rest">
                <Icon name={symbolFor(item.title)} />
                <p className="titel">
                  {item.title}
                  <small>
                    {[
                      item.day && item.day < now.day ? `Liegt seit ${relativeDay(item.day, now.day)}` : null,
                      item.source === "haushalt" ? "Haushalt, verschieben geht nur dort" : item.routine ? "Routine" : null,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </small>
                </p>
                <div className="reihe">
                  <ActionForm action={complete}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="quelle" value={item.source} />
                    <Submit celebrate>Schon erledigt</Submit>
                  </ActionForm>
                  {item.source === "damon" && !item.routine && (
                    <>
                      <form action={move}>
                        <input type="hidden" name="id" value={item.id} />
                        <Submit className="knopf leise">Morgen</Submit>
                      </form>
                      <form action={move}>
                        <input type="hidden" name="id" value={item.id} />
                        <input type="hidden" name="ziel" value="woche" />
                        <Submit className="knopf leise">Nächste Woche</Submit>
                      </form>
                    </>
                  )}
                  {item.source === "damon" && (
                    <form action={drop}>
                      <input type="hidden" name="id" value={item.id} />
                      <Submit className="knopf leise">{item.routine ? "Auslassen" : "Streichen"}</Submit>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <div>
          <section>
            <h2>Morgen, {formatDay(tomorrow)}</h2>
            {planned.length === 0 && <p className="gedaempft">Noch nichts geplant.</p>}
            <ul className="liste">
              {planned.map((item) => (
                <li key={item.id} className="aufgabe">
                  <Icon name={symbolFor(item.title)} />
                  <span className="titel">{item.title}</span>
                  <span className="zeit">{item.time}</span>
                </li>
              ))}
            </ul>
          </section>
          {weeks.length > 0 && (
            <section>
              <h2>Deine Routinen diese Woche</h2>
              <ul className="liste">
                {weeks.map(({ routine, dots }) => (
                  <li key={routine.id} className="aufgabe">
                    <Icon name={symbolFor(routine.title)} />
                    <span className="titel">{routine.title}</span>
                    <WeekDots dots={dots} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
