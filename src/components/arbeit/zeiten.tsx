"use client";

import { classes, Press, Sheet, YELLOW } from "@/components/arbeit/blatt";
import { useTimes } from "@/components/arbeit/zeiten-stand";
import { PAPER, Rim } from "@/components/zettel/papier";
import type { WorkCall } from "@/lib/arbeit-daten";
import type { WorkTimes } from "@/lib/arbeitstag";

const DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

const Pick = ({ on, seed, children, onPress, label }: { on: boolean; seed: number; children: string; onPress: () => void; label?: string }) => <button type="button" className={classes("az-wahl", "az-blatt", on && "az-an")} aria-pressed={on} aria-label={label} onClick={onPress}><Rim seed={seed} edge={3.2} color={on ? YELLOW : PAPER} />{children}</button>;
const Clock = ({ value, label, onChange }: { value: string; label: string; onChange: (time: string) => void }) => <label className="az-uhrzeit az-blatt"><Rim seed={label.length + 2} edge={3.2} /><span className="nur-vorlesen">{label}</span><input type="time" required value={value} onChange={(event) => event.target.value && onChange(event.target.value)} /></label>;

/** Die festen Zeiten. Damon fragt einmal danach, ändern kann man sie immer. */
export function TimesSheet({ times, onRun, onClose }: { times: WorkTimes | null; onRun: (call: WorkCall) => void; onClose: () => void }) {
  const { mine, wrong, change, toggle, set, lengths, setLeave, save } = useTimes(times, onRun, onClose);
  const part = (what: "lunch" | "meeting", name: string, none: string) => {
    const one = mine[what]; if (!one) return <Press small sign={{ sense: what === "lunch" ? "meal" : "talk" }} onClick={() => set(what, {})}>{name} eintragen</Press>;
    return <><Clock label={`${name} um`} value={one.at} onChange={(at) => set(what, { at })} />{lengths(what).map((long, n) => <Pick key={long} on={long === one.minutes} seed={n * 5 + 4} label={`${name} ${long} Minuten`} onPress={() => set(what, { minutes: long })}>{`${long} Min.`}</Pick>)}<button type="button" className="az-weg" onClick={() => set(what, null)}>{none}</button></>;
  };
  return (
    <Sheet title="Feste Zeiten" onClose={onClose}>
      <form className="az-zeiten" onSubmit={(event) => { event.preventDefault(); save(); }}>
        <fieldset><legend>Arbeit</legend><div><Clock label="Anfang" value={mine.from} onChange={(from) => change({ from })} /><span>bis</span><Clock label="Feierabend" value={mine.to} onChange={(to) => change({ to })} /></div>
          <div className="az-tage7">{DAYS.map((name, n) => <Pick key={name} on={mine.days.includes(String(n + 1))} seed={n * 3 + 2} onPress={() => toggle(String(n + 1))}>{name}</Pick>)}</div></fieldset>
        <fieldset><legend>Mittag</legend><div>{part("lunch", "Mittag", "Keiner")}</div></fieldset>
        <fieldset><legend>Tägliches Meeting</legend><div>{part("meeting", "Meeting", "Keines")}</div></fieldset>
        <fieldset><legend>Urlaubstage im Jahr</legend><div><label className="az-uhrzeit az-blatt"><Rim seed={31} edge={3.2} /><span className="nur-vorlesen">Urlaubstage im Jahr</span><input type="number" inputMode="numeric" min={0} max={60} value={mine.leave ?? ""} placeholder="30" onChange={(event) => setLeave(event.target.value)} /></label></div></fieldset>
        {wrong && <p role="alert">{wrong}</p>}
        <Press main sign={{ sense: "yes" }} onClick={save}>So planen wir</Press>
        <p className="az-leise">Das bleibt auf deinem Server. Claude sieht es nicht.</p>
      </form>
    </Sheet>
  );
}
