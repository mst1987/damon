import type { Metadata } from "next";

import { stopRoutine } from "@/aktionen";
import { AliveDamon } from "@/components/figur";
import { NewRoutine } from "@/components/routine-neu";
import { Act } from "@/components/tun";
import { WeekDots } from "@/components/woche";
import { Tile } from "@/components/zeichen";
import { routineRate, routineWeek } from "@/lib/aufgaben";
import { requireLogin } from "@/lib/auth";
import { loadToday } from "@/lib/heute";
import { weekday } from "@/lib/zeit";

export const metadata: Metadata = { title: "Routinen" };
export const dynamic = "force-dynamic";

const DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

function dayText(days: string): string {
  if (days === "1234567") return "Jeden Tag";
  if (days === "12345") return "Montag bis Freitag";
  if (days === "67") return "Am Wochenende";
  return [...days].map((day) => DAYS[Number(day) - 1]).join(", ");
}

export default async function RoutinesPage() {
  await requireLogin();
  // Legt nebenbei die Einträge für heute an, sonst fehlte der Punkt.
  const { now } = await loadToday();
  const weeks = routineWeek(now.day);
  const rates = routineRate(now.day);
  return (
    <div className="seite">
      <header className="seitenkopf">
        <h1>Routinen</h1>
        {weeks.length > 0 && <NewRoutine />}
      </header>
      {weeks.length === 0 ? (
        <div className="anfang">
          <AliveDamon mood="bereit" />
          <p>Was du regelmäßig tun willst, trage ich an den passenden Tagen von selbst in deinen Plan ein. Fang mit einer kleinen Sache an.</p>
          <NewRoutine />
        </div>
      ) : (
        <ul className="routinen">
          {weeks.map(({ routine, dots }) => {
            const rate = rates.get(routine.id);
            return (
              <li key={routine.id}>
                <Tile title={routine.title} size={44} />
                <div>
                  <h2>{routine.title}</h2>
                  <p>{dayText(routine.days)}{routine.time ? `, ${routine.time} Uhr` : ""}</p>
                </div>
                <WeekDots dots={dots} today={weekday(now.day)} />
                <footer>
                  {rate && rate.due > 0 ? (
                    <span className="quote" style={{ "--anteil": rate.done / rate.due } as React.CSSProperties}>
                      <i aria-hidden="true" />{rate.done} von {rate.due} in vier Wochen
                    </span>
                  ) : (
                    <span>Läuft seit Kurzem</span>
                  )}
                  <Act action={stopRoutine.bind(null, routine.id)} className="textknopf" label={`${routine.title} beenden`}>Beenden</Act>
                </footer>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
