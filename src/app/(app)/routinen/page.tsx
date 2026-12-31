import type { Metadata } from "next";

import { addRoutine, stopRoutine } from "@/aktionen";
import { ActionForm, Submit } from "@/components/formular";
import { Icon } from "@/components/icon";
import { WeekDots } from "@/components/woche";
import { routineWeek } from "@/lib/aufgaben";
import { requireLogin } from "@/lib/auth";
import { symbolFor } from "@/lib/symbol";
import { nowLocal } from "@/lib/zeit";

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
  const weeks = routineWeek(nowLocal().day);
  return (
    <>
      <header>
        <h1>Routinen</h1>
        <p>Was regelmäßig gut tut. Ich trage es an den passenden Tagen in deinen Plan ein.</p>
      </header>
      <div className="spalten">
        <section>
          <h2>Diese Woche</h2>
          {weeks.length === 0 && <p className="gedaempft">Noch keine Routine. Fang mit einer kleinen an.</p>}
          <ul className="liste">
            {weeks.map(({ routine, dots }) => (
              <li key={routine.id} className="aufgabe">
                <Icon name={symbolFor(routine.title)} />
                <span className="titel">
                  {routine.title}
                  <small>{dayText(routine.days)}{routine.time ? `, ${routine.time} Uhr` : ""}</small>
                </span>
                <WeekDots dots={dots} />
                <form action={stopRoutine}>
                  <input type="hidden" name="id" value={routine.id} />
                  <Submit className="knopf leise" label={`${routine.title} beenden`}>Beenden</Submit>
                </form>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>Neue Routine</h2>
          <ActionForm action={addRoutine} className="felder">
            <label className="breit">
              Was möchtest du regelmäßig tun?
              <input name="titel" required maxLength={120} autoComplete="off" />
            </label>
            <fieldset className="breit">
              <legend>An welchen Tagen?</legend>
              <div className="tage">
                {DAYS.map((label, index) => (
                  <label key={label}>
                    <input type="checkbox" name="wochentag" value={index + 1} defaultChecked={index < 5} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label>
              Uhrzeit
              <input type="time" name="uhrzeit" />
            </label>
            <Submit>Anlegen</Submit>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
