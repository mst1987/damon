"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { addTask } from "@/aktionen";
import { Submit } from "@/components/formular";
import { Icon } from "@/components/icon";

/** Neue Aufgabe: ein Knopf, der überall in Reichweite ist, und ein Blatt mit drei Angaben. */
export function NewTask({ today, tomorrow }: { today: string; tomorrow: string }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [state, submit] = useActionState(addTask, {});
  const [day, setDay] = useState(today);
  const [picking, setPicking] = useState(false);
  useEffect(() => {
    if (state.ok) sheet.current?.close();
  }, [state.ok]);

  const choose = (value: string) => {
    setPicking(false);
    setDay(value);
  };
  const chip = (label: string, value: string) => (
    <button type="button" className="chip" aria-pressed={!picking && day === value} onClick={() => choose(value)}>
      {label}
    </button>
  );

  return (
    <>
      <button type="button" className="neu" onClick={() => { choose(today); sheet.current?.showModal(); }}>
        <Icon name="plus" size={22} />
        <span>Neue Aufgabe</span>
      </button>
      <dialog
        ref={sheet}
        className="blatt"
        aria-labelledby="neu-titel"
        onClick={(event) => { if (event.target === sheet.current) sheet.current?.close(); }}
      >
        <form action={submit}>
          <h2 id="neu-titel">Neue Aufgabe</h2>
          <label>
            Was ist zu tun?
            <input name="titel" required maxLength={120} autoComplete="off" autoFocus enterKeyHint="done" />
          </label>
          <fieldset>
            <legend>Wann?</legend>
            <div className="reihe">
              {chip("Heute", today)}
              {chip("Morgen", tomorrow)}
              <button type="button" className="chip" aria-pressed={picking} onClick={() => setPicking(true)}>Anderer Tag</button>
              {chip("Irgendwann", "")}
            </div>
          </fieldset>
          {picking ? (
            <label>
              Tag
              <input type="date" name="tag" required min={today} value={day} onChange={(event) => setDay(event.target.value)} />
            </label>
          ) : (
            <input type="hidden" name="tag" value={day} />
          )}
          {(day || picking) && (
            <label>
              Uhrzeit, wenn ich dich erinnern soll
              <input type="time" name="uhrzeit" />
            </label>
          )}
          {state.error && <p role="alert" className="fehler">{state.error}</p>}
          <div className="reihe">
            <Submit className="knopf gross">Eintragen</Submit>
            <button type="button" className="knopf leise" onClick={() => sheet.current?.close()}>Abbrechen</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
