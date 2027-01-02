"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { useTalk } from "@/components/arbeit/gespraech";
import { Replies, Writing } from "@/components/arbeit/karte";
import { useWork } from "@/components/arbeit/stand";
import { WorkTable } from "@/components/arbeit/tisch";
import type { Timed } from "@/lib/arbeit-blick";
import { EMPTY_BOOK, type WorkBook } from "@/lib/arbeit-daten";
import { clock } from "@/lib/arbeitstag";
import { isDay, isTime, toMinutes } from "@/lib/zeit";

const resize = (tell: () => void) => { addEventListener("resize", tell); return () => removeEventListener("resize", tell); };
const size = () => `${innerWidth}x${innerHeight}`;

/** Adresse: `?zeit=09:05&tag=2027-01-12&leer` (ohne feste Zeiten), `&uhr` für den Regler. Alles erfunden. */
export function Preview({ pictures }: { pictures: Record<string, string> }) {
  const [wish] = useState(() => (typeof location === "undefined" ? new URLSearchParams() : new URLSearchParams(location.search)));
  const shape = useSyncExternalStore(resize, size, () => null);
  const [time, setTime] = useState(() => { const said = wish.get("zeit") ?? ""; return isTime(said) ? said : "08:05"; });
  const day = isDay(wish.get("tag") ?? "") ? wish.get("tag")! : "2027-01-12";
  const given = useMemo<WorkBook>(() => ({
    ...EMPTY_BOOK, now: { day, time: "07:30" },
    times: wish.has("leer") ? null : { from: "07:30", to: "15:45", lunch: { at: "11:00", minutes: 45 }, meeting: { at: "12:00", minutes: 30 }, days: "12345", leave: 28 },
    leave: [{ from: "2027-03-22", to: "2027-04-02", part: "ganz", kind: "urlaub" }, { from: "2027-05-07", to: "2027-05-07", part: "ganz", kind: "urlaub" }, { from: "2027-07-19", to: "2027-08-06", part: "ganz", kind: "urlaub" }, { from: "2027-02-08", to: "2027-02-08", part: "nachmittag", kind: "urlaub" }],
    notes: { morgen: wish.has("neu") ? { day: "2027-01-11", time: "15:33", text: "Test für leere Auswahl fehlt noch" } : null, nachher: null, meeting: null },
    steps: wish.has("neu") ? [] : [{ kind: "hello", at: "07:32" }], meals: [{ day, title: "Linsensuppe" }],
  }), [day, wish]);
  const still = useMemo(() => ({ day, time }), [day, time]), work = useWork(given, undefined, still), talk = useTalk(work);
  const [tasks, setTasks] = useState<Timed[]>([{ id: "a", title: "Notizen verschicken", time: "08:30", done: false }, { id: "b", title: "Zugang verlängern", time: "13:00", done: false }]);
  useEffect(() => { document.documentElement.style.overflow = "hidden"; return () => { document.documentElement.style.overflow = ""; }; }, []);
  if (!shape) return null;
  const [w, h] = shape.split("x").map(Number), wide = w >= 900, { scene, say } = talk, doing = scene?.doing ?? "zeigt", form = wide ? "pc" : "tel";
  const pose = doing === "weg" ? "abend" : doing === "zeigt" ? "tafel" : doing === "tippt" && !say ? "tisch" : "hoert";
  // Wo sein Kopf auf den Standbildern ist. In der Wohnung sagt das die Kamera.
  const head = wide ? (pose === "tafel" ? { x: 0.515, y: 0.43 } : { x: 0.4, y: 0.42 }) : pose === "tafel" ? { x: 0.5, y: 0.37 } : { x: 0.305, y: 0.375 }, width = wide ? Math.min(1700, w - 56) : Math.min(560, w - 24);
  const bubble = say && doing !== "weg" ? (
    <div className={`az vs-blase ${wide ? "az-quer vs-gross" : "az-hoch"}`} style={{ bottom: h - head.y * h + (wide ? 18 : 26), left: wide ? head.x * w - 330 : 16, right: wide ? undefined : 16 }}>
      <p>{say}</p>
      {wide && scene && (scene.field ? <Writing key={scene.field.what} field={scene.field} start="" replies={scene.replies} onWrite={(text) => talk.write(scene.field!.what, text)} onChoose={talk.choose} /> : scene.replies.length > 0 && <Replies replies={scene.replies} onChoose={talk.choose} small />)}
    </div>
  ) : null;
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 50, overflow: "hidden", background: "#cfc3b2" }}>
      <style>{`.vs-bild{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 0}.az.vs-blase{position:absolute;z-index:2;max-width:620px;padding:12px 16px 15px;border:solid #14131c;border-width:3px 4px 5px 3px;border-radius:20px 24px 21px 26px/23px 20px 26px 20px;background:#fffefb;font-size:19px;font-weight:680;line-height:1.24;pointer-events:auto}.vs-blase p{max-width:31em}.vs-blase .az-antworten,.vs-blase .az-feld{justify-content:flex-start;margin-top:11px}.vs-gross{font-size:21px;gap:0!important;flex-direction:column!important}.az-hoch.vs-blase{width:fit-content}.vs-uhr{position:absolute;left:50%;top:6px;z-index:9;translate:-50% 0;display:flex;gap:8px;align-items:center;padding:4px 10px;background:#14131c;color:#fff;font:700 14px system-ui}`}</style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="vs-bild" alt="" src={pictures[`${pose}-${form}`]} />
      {wish.has("uhr") && <label className="vs-uhr">{time}<input type="range" min={420} max={990} value={toMinutes(time)} onChange={(event) => setTime(clock(Number(event.target.value)))} /></label>}
      {bubble}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: wide ? 10 : 76, display: "grid", justifyContent: "center", pointerEvents: "none" }}>
        <div style={{ width }}>{scene === null && !wide && <p className="az" style={{ margin: "0 0 8px", fontSize: 17 }}>Wann arbeitest du? Dann plane ich den Tag mit dir.</p>}<WorkTable work={work} talk={talk} tasks={tasks} wide={wide} width={width} inBubble={wide} onDone={(id) => setTasks((all) => all.map((one) => (one.id === id ? { ...one, done: true } : one)))} onWeek={() => undefined} /></div>
      </div>
    </div>
  );
}
