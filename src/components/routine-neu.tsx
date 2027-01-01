"use client";

import { useState, useTransition } from "react";

import { addRoutine } from "@/aktionen";
import { Sheet } from "@/components/blatt";
import { Icon } from "@/components/icon";
import { perform } from "@/components/laeuft";
import { Tile } from "@/components/zeichen";
import { dayNames } from "@/lib/zeit";

const DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
/** Womit man anfangen kann: Antippen füllt das Blatt schon aus. */
const IDEAS = [
  { title: "Küche aufräumen", days: "1234567" },
  { title: "Spaziergang", days: "12345" },
  { title: "Zehn Minuten lesen", days: "1234567" },
  { title: "Wäsche waschen", days: "36" },
  { title: "Pflanzen gießen", days: "3" },
  { title: "Betten beziehen", days: "7" },
];

/** Der Knopf für eine neue Routine. Ohne eine einzige stehen stattdessen die Anfänge zum Antippen da. */
export function NewRoutine({ first = false }: { first?: boolean }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [days, setDays] = useState("12345");
  const [time, setTime] = useState("");
  const [pending, start] = useTransition();
  const begin = (idea?: (typeof IDEAS)[number]) => {
    if (idea) {
      setTitle(idea.title);
      setDays(idea.days);
    }
    setOpen(true);
  };

  return (
    <>
      {first && (
        <ul className="anfaenge-bilder">
          {IDEAS.map((idea) => (
            <li key={idea.title}>
              <button type="button" className="ding" onClick={() => begin(idea)}>
                <Tile title={idea.title} size={62} />
                <span className="schild">{idea.title}<small>{dayNames(idea.days)}</small></span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="knopf" onClick={() => begin()}><Icon name="plus" size={20} />{first ? "Etwas anderes" : "Neue Routine"}</button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Neue Routine" typing={!title}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            start(async () => {
              if (!(await perform(() => addRoutine({ title, days, time })))) return;
              setOpen(false);
              setTitle("");
              setTime("");
            });
          }}
        >
          <div className="eingabe">
            <Tile title={title || "Aufgabe"} size={54} />
            <input className="gross" aria-label="Was möchtest du regelmäßig tun?" placeholder="Was tut dir regelmäßig gut?" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} autoComplete="off" required />
          </div>
          <fieldset className="wahl">
            <legend>An welchen Tagen?</legend>
            <div className="tage">
              {DAYS.map((label, index) => {
                const digit = String(index + 1);
                const on = days.includes(digit);
                return (
                  <button key={label} type="button" aria-pressed={on} onClick={() => setDays(on ? days.replace(digit, "") : [...days, digit].sort().join(""))}>{label}</button>
                );
              })}
            </div>
          </fieldset>
          <label className="uhrfeld">
            Uhrzeit, wenn ich dich erinnern soll
            <input type="time" value={time} onChange={(event) => setTime(event.target.value)} />
          </label>
          <button className="knopf breit" disabled={pending || !title.trim() || !days}>Anlegen</button>
        </form>
      </Sheet>
    </>
  );
}
