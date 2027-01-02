"use client";

import { useOptimistic, useTransition } from "react";

import { setFrequency, setSwitch } from "@/aktionen";
import { perform } from "@/components/laeuft";
import type { Frequency } from "@/lib/vorschlag";

/** An oder aus. Der Schalter springt sofort um und zurück, wenn es nicht geklappt hat. */
export function Toggle({ name, on, children }: { name: "karte" | "ideen" | "essen"; on: boolean; children: React.ReactNode }) {
  const [shown, show] = useOptimistic(on);
  const [, start] = useTransition();
  return (
    <label className="schalter">
      <span>{children}</span>
      <input
        type="checkbox"
        role="switch"
        checked={shown}
        onChange={() => start(async () => { show(!on); await perform(() => setSwitch(name, !on), { quiet: true }); })}
      />
    </label>
  );
}

const CHOICES: [Frequency, string][] = [["oft", "Bis zu 3"], ["selten", "Einmal"], ["nie", "Gar nicht"]];

export function FrequencyChoice({ value }: { value: Frequency }) {
  const [shown, show] = useOptimistic(value);
  const [, start] = useTransition();
  return (
    <fieldset className="stufen">
      <legend>Vorschläge am Tag</legend>
      {CHOICES.map(([choice, label]) => (
        <label key={choice}>
          <input
            type="radio"
            name="haeufigkeit"
            checked={shown === choice}
            onChange={() => start(async () => { show(choice); await perform(() => setFrequency(choice), { quiet: true }); })}
          />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
