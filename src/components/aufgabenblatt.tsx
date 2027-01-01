"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";

import { createTask, editTask, laterTask, moveTask, scheduleTask, skipTask } from "@/aktionen";
import { Sheet } from "@/components/blatt";
import { Icon, type IconName } from "@/components/icon";
import { DaySheet } from "@/components/kalenderblatt";
import { createStore } from "@/components/lager";
import { perform } from "@/components/laeuft";
import { Tile } from "@/components/zeichen";
import type { Outcome } from "@/lib/handeln";
import type { PlanItem } from "@/lib/plan";
import { understand } from "@/lib/verstehen";
import { addDays, dayChoices, formatDay, relativeDay, sinceDay, type Now } from "@/lib/zeit";

/**
 * Das eine Blatt für Aufgaben: neue eintragen, bestehende ändern. Es liegt im
 * Layout; jede Zeile und jeder Plus-Knopf ruft es über `openTask` auf.
 */
const store = createStore({ open: false, item: null as PlanItem | null, round: 0 });
export const openTask = (item: PlanItem | null) => store.set({ open: true, item, round: store.get().round + 1 });
const close = () => store.set({ open: false });

export function TaskSheet({ now }: { now: Now }) {
  const { open, item, round } = store.use((value) => value);
  return (
    <Sheet open={open} onClose={close} label={item ? item.title : "Neue Aufgabe"} typing={!item}>
      {round > 0 && (item && (item.source === "haushalt" || item.routine) ? (
        <FixedTask key={round} item={item} now={now} />
      ) : (
        <TaskForm key={round} item={item} now={now} />
      ))}
    </Sheet>
  );
}

/** Ein Verweis wie `/?aufgabe=…`, etwa aus dem Widget, öffnet gleich ihr Blatt. Danach ist die Adresse wieder die alte. */
export function LinkedTask({ item }: { item: PlanItem }) {
  useEffect(() => {
    openTask(item);
    window.history.replaceState(null, "", "/");
  }, [item]);
  return null;
}

/** Führt etwas aus und schliesst das Blatt, wenn es geklappt hat. */
function useStep() {
  const [pending, start] = useTransition();
  const run = (action: () => Promise<Outcome>) => start(async () => { if (await perform(action)) close(); });
  return { pending, run };
}

const TIMES = ["09:00", "12:00", "15:00", "18:00", "20:00"];

/** Eigene Aufgaben. Beim Tippen liest Damon Tag und Uhrzeit gleich mit heraus. */
function TaskForm({ item, now }: { item: PlanItem | null; now: Now }) {
  const [text, setText] = useState(item?.title ?? "");
  const [pickedDay, setDay] = useState<string | null>(item ? (item.day ?? "") : null);
  const [pickedTime, setTime] = useState<string | null>(item ? (item.time ?? "") : null);
  const { pending, run } = useStep();
  const date = useRef<HTMLInputElement>(null);

  const read = understand(text, now);
  const found = read.day !== null || read.time !== null;
  const title = found ? read.title : text.trim();
  const day = pickedDay ?? read.day ?? now.day;
  const time = day ? (pickedTime ?? read.time ?? "") : "";
  const choices = [...dayChoices(now.day), { label: "Irgendwann", day: "" }];
  const other = day !== "" && !choices.some((choice) => choice.day === day);

  // Wer neu tippt, meint die neue Angabe und nicht den alten Knopf.
  const type = (value: string) => {
    const next = understand(value, now);
    if (next.day !== null && next.day !== read.day) setDay(null);
    if (next.time !== null && next.time !== read.time) setTime(null);
    setText(value);
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const fields = { title, day, time };
        run(() => (item ? editTask(item.id, fields) : createTask(fields)));
      }}
    >
      <div className="eingabe">
        <Tile title={title || "Aufgabe"} size={44} />
        <input
          className="gross"
          aria-label="Was ist zu tun?"
          placeholder={item ? "Was ist zu tun?" : "Morgen um 11 Arzt anrufen"}
          value={text}
          onChange={(event) => type(event.target.value)}
          maxLength={160}
          autoComplete="off"
          enterKeyHint="done"
          required
        />
      </div>
      <p className="verstanden" aria-live="polite">
        {found && title ? <>„{title}“ {[relativeDay(day || now.day, now.day), time && `um ${time}`].filter(Boolean).join(" ")}</> : null}
      </p>

      <fieldset className="wahl">
        <legend>Wann?</legend>
        <div className="reihe">
          {choices.map((choice) => (
            <button key={choice.label} type="button" className="chip" aria-pressed={day === choice.day} onClick={() => setDay(choice.day)}>
              {choice.label}
            </button>
          ))}
          <label className="chip datum-wahl" aria-pressed={other}>
            <Icon name="termin" size={18} />
            {other ? relativeDay(day, now.day).replace(/^\w+, /, "") : "Datum"}
            <input ref={date} type="date" aria-label="Anderer Tag" min={now.day} value={day} onClick={() => date.current?.showPicker?.()} onChange={(event) => setDay(event.target.value)} />
          </label>
        </div>
      </fieldset>

      {day !== "" && (
        <fieldset className="wahl">
          <legend>Uhrzeit, dann erinnere ich dich</legend>
          <div className="reihe">
            <button type="button" className="chip" aria-pressed={time === ""} onClick={() => setTime("")}>Ohne</button>
            {TIMES.filter((choice) => day !== now.day || choice > now.time).slice(0, 4).map((choice) => (
              <button key={choice} type="button" className="chip" aria-pressed={time === choice} onClick={() => setTime(choice)}>{choice}</button>
            ))}
            <input className="chip uhr-wahl" type="time" aria-label="Andere Uhrzeit" value={time} data-gewaehlt={time !== "" && !TIMES.includes(time) || undefined} onChange={(event) => setTime(event.target.value)} />
          </div>
        </fieldset>
      )}

      <button type="submit" className="knopf breit" disabled={pending || !title}>{item ? "Speichern" : "Eintragen"}</button>
      {item && <Steps item={item} now={now} run={run} pending={pending} />}
    </form>
  );
}

/** Haushalt und Routinen: Der Titel gehört woanders hin, hier geht es um heute. */
function FixedTask({ item, now }: { item: PlanItem; now: Now }) {
  const [time, setTime] = useState(item.day === now.day ? (item.time ?? "") : "");
  const { pending, run } = useStep();
  const home = item.source === "haushalt";
  const day = item.day ?? now.day;
  return (
    <div className="fest">
      <div className="eingabe">
        {home ? <DaySheet day={day} today={now.day} /> : <Tile title={item.title} size={44} />}
        <p>
          <strong>{item.title}</strong>
          <small>{home ? "Haushalt" : "Routine"}{day < now.day ? `, ${formatDay(day)}, liegt ${sinceDay(day, now.day)}` : ", heute dran"}</small>
        </p>
      </div>
      <form className="uhrzeile" onSubmit={(event) => { event.preventDefault(); run(() => scheduleTask(item.source, item.id, time)); }}>
        <label>
          Heute um
          <input type="time" value={time} onChange={(event) => setTime(event.target.value)} required />
        </label>
        <button className="knopf" disabled={pending || !time || time === item.time}>Erinnern</button>
      </form>
      <Steps item={item} now={now} run={run} pending={pending} />
    </div>
  );
}

function Steps({ item, now, run, pending }: { item: PlanItem; now: Now; run: (action: () => Promise<Outcome>) => void; pending: boolean }) {
  const { source, id, routine } = item;
  const due = item.day !== null && item.day <= now.day;
  const step = (icon: IconName, text: string, action: () => Promise<Outcome>) => (
    <li><button type="button" disabled={pending} onClick={() => run(action)}><Icon name={icon} />{text}</button></li>
  );
  return (
    <ul className="schritte">
      <li><Link href={`/chat?hilfe=${encodeURIComponent(`${source}:${id}`)}`} onClick={close}><Icon name="hilfe" />Hilf mir dabei</Link></li>
      {due && step("uhr", "Eine Stunde später", () => laterTask(source, id, 60))}
      {due && (source === "haushalt" || !routine) && step("morgen", "Auf morgen", () => moveTask(source, id, addDays(now.day, 1)))}
      {step("weg", source === "haushalt" && routine ? "Diesmal auslassen" : routine ? "Heute auslassen" : "Streichen", () => skipTask(source, id))}
    </ul>
  );
}

/** Der Knopf für Neues, überall gleich. */
export function NewTask({ className, children }: { className: string; children: React.ReactNode }) {
  return <button type="button" className={className} aria-label="Neue Aufgabe" onClick={() => openTask(null)}>{children}</button>;
}

/** Der Teil einer Zeile, der das Blatt öffnet. */
export function OpenTask({ item, children }: { item: PlanItem; children: React.ReactNode }) {
  return <button type="button" className="eintrag" onClick={() => openTask(item)}>{children}</button>;
}
