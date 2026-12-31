import type { Metadata } from "next";

import { closeDay, completeTask, moveTask, skipTask } from "@/aktionen";
import { Stage } from "@/components/buehne";
import { Icon } from "@/components/icon";
import { DaySheet } from "@/components/kalenderblatt";
import { Act } from "@/components/tun";
import { WeekDots } from "@/components/woche";
import { Tile } from "@/components/zeichen";
import { routineWeek, upcomingTasks } from "@/lib/aufgaben";
import { requireLogin } from "@/lib/auth";
import { phaseOf } from "@/lib/buehne";
import { loadToday } from "@/lib/heute";
import { moodFor, sortPlan } from "@/lib/plan";
import { addDays, formatDay, nextMonday, sinceDay } from "@/lib/zeit";

export const metadata: Metadata = { title: "Feierabend" };
export const dynamic = "force-dynamic";

/** Der Tagesabschluss: eine Entscheidung nach der anderen, dann ist Ruhe. */
export default async function EveningPage() {
  await requireLogin();
  const { now, open, done, closed, ahead } = await loadToday();
  const tomorrow = addDays(now.day, 1);
  const planned = sortPlan([...upcomingTasks(now.day), ...ahead].filter((item) => item.day === tomorrow), tomorrow);
  const weeks = routineWeek(now.day);
  const [first, ...rest] = open;
  const shown = Math.min(open.length, 3);

  return (
    <div className="abendseite">
      <Stage
        line={false}
        mood={first && !closed ? "bereit" : moodFor({ open: [], doneCount: done.length, closed, now })}
        phase={closed || phaseOf(now.time) === "nacht" ? "nacht" : "abend"}
        now={now}
      >
        <p className="lage">{formatDay(now.day)}</p>
        <h1>{closed ? "Gute Nacht" : first ? "Was passiert mit dem Rest?" : "Nichts mehr offen"}</h1>
        <p>{done.length === 0 ? "Heute ist noch nichts abgehakt." : `${done.length === 1 ? "Eine Sache" : `${done.length} Dinge`} hast du heute geschafft.`}</p>
        <div className="reihe">
          {closed ? (
            <Act action={closeDay.bind(null, false)} className="knopf glas">Tag wieder öffnen</Act>
          ) : (
            !first && <Act action={closeDay.bind(null, true)} className="knopf haupt" celebrate>Tag abschließen</Act>
          )}
        </div>
      </Stage>

      <div className="seite">
        {first && !closed && (
          <section className="stapel" style={{ "--lagen": shown - 1 } as React.CSSProperties}>
            <article key={first.id}>
              {first.source === "haushalt" ? <DaySheet day={first.day ?? now.day} today={now.day} size="gross" /> : <Tile title={first.title} size={56} />}
              <h2>{first.title}</h2>
              <p>
                {first.source === "haushalt" ? "Haushalt, " : first.routine ? "Routine, " : ""}
                {first.day && first.day < now.day ? `liegt ${sinceDay(first.day, now.day)}` : "war für heute geplant"}
              </p>
              <div className="wege-raus">
                <Act action={completeTask.bind(null, first.source, first.id)} className="knopf hoch-damit" celebrate><Icon name="haken" size={20} />Schon erledigt</Act>
                {(first.source === "haushalt" || !first.routine) && (
                  <Act action={moveTask.bind(null, first.source, first.id, tomorrow)} className="knopf leise zur-seite" leaves><Icon name="morgen" size={20} />Morgen</Act>
                )}
                {first.source === "damon" && !first.routine && (
                  <Act action={moveTask.bind(null, first.source, first.id, nextMonday(now.day))} className="knopf leise zur-seite" leaves><Icon name="termin" size={20} />Nächste Woche</Act>
                )}
                <Act action={skipTask.bind(null, first.source, first.id)} className="knopf leise weg-damit" leaves><Icon name="weg" size={20} />{first.routine ? "Auslassen" : "Streichen"}</Act>
              </div>
            </article>
            <footer>
              <span>{rest.length === 0 ? "Das ist die letzte." : `Danach noch ${rest.length}`}</span>
              <Act action={closeDay.bind(null, true)} className="textknopf">So lassen und abschließen</Act>
            </footer>
          </section>
        )}

        <div className="spalten">
          <section>
            <h2>Morgen, {formatDay(tomorrow)}</h2>
            {planned.length === 0 ? (
              <p className="gedaempft">Noch nichts geplant.</p>
            ) : (
              <ul className="kompakt">
                {planned.map((item) => (
                  <li key={`${item.source}-${item.id}`}>
                    <span className="eintrag">
                      <Tile title={item.title} size={30} />
                      <span className="titel">{item.title}</span>
                      {item.source === "haushalt" && <Icon name="haus" size={18} />}
                      {item.time && <time>{item.time}</time>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {weeks.length > 0 && (
            <section>
              <h2>Deine Routinen diese Woche</h2>
              <ul className="kompakt">
                {weeks.map(({ routine, dots }) => (
                  <li key={routine.id}>
                    <span className="eintrag">
                      <Tile title={routine.title} size={30} />
                      <span className="titel">{routine.title}</span>
                      <WeekDots dots={dots} />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
