"use client";

import { useState, useTransition } from "react";

import { addRoutine } from "@/aktionen";
import { Sheet } from "@/components/blatt";
import { Icon } from "@/components/icon";
import { perform } from "@/components/laeuft";
import { Tile } from "@/components/zeichen";

const DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const IDEAS = ["Küche aufräumen", "Spaziergang", "Zehn Minuten lesen", "Wäsche waschen", "Pflanzen gießen"];

export function NewRoutine() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [days, setDays] = useState("12345");
  const [time, setTime] = useState("");
  const [pending, start] = useTransition();

  return (
    <>
      <button type="button" className="knopf" onClick={() => setOpen(true)}><Icon name="plus" size={20} />Neue Routine</button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Neue Routine" typing>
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
            <Tile title={title || "Aufgabe"} size={44} />
            <input className="gross" aria-label="Was möchtest du regelmäßig tun?" placeholder="Was tut dir regelmäßig gut?" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} autoComplete="off" required />
          </div>
          {!title && (
            <div className="reihe">
              {IDEAS.map((idea) => <button key={idea} type="button" className="chip" onClick={() => setTitle(idea)}>{idea}</button>)}
            </div>
          )}
          <fieldset className="wahl">
            <legend>An welchen Tagen?</legend>
            <div className="tage">
              {DAYS.map((label, index) => {
                const digit = String(index + 1);
                const on = days.includes(digit);
                return (
                  <button key={label} type="button" aria-pressed={on} onClick={() => setDays(on ? days.replace(digit, "") : days + digit)}>{label}</button>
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
