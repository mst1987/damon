"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

import { OUTFITS, outfitOf, type OutfitName } from "@/components/kleider";
import { TRICK_MS, type Trick } from "@/components/nummern";
import { Motion } from "@/figur3d/bewegung";
import { createPainter, VIEW, type Painter } from "@/figur3d/zeichnen";
import type { Mood } from "@/lib/plan";

/**
 * Hier fällt auf, was auf der Bühne untergeht: eine verdrehte Hand, ein Arm im
 * Bauch, ein Ding, das springt. Langsam laufen lassen, drehen, nah herangehen,
 * und jede Nummer einmal als Bogen ansehen, auf beiden Seiten der Bühne.
 */
const MOODS: Mood[] = ["bereit", "arbeitet", "erinnert", "fertig", "schlaeft"], TRICKS = Object.keys(TRICK_MS) as Trick[], NAMES = Object.keys(OUTFITS) as OutfitName[];
const WIDE = VIEW.right - VIEW.left, HIGH = VIEW.top - VIEW.bottom, FRAME = 1 / 60;
/** Wie viele Bilder auf dem Bogen sind, und wie viele davon nebeneinander. */
const SHOTS = 24, ACROSS = 6;

type Setup = { outfit: OutfitName; act: string; facing: -1 | 1; pace: number; orbit: number };
/** `act` ist eine Stimmung oder eine Nummer. */
const momentOf = ({ act, outfit, facing }: Setup, since: number) => {
  const trick = TRICKS.find((one) => one === act) ?? null, lasts = trick ? TRICK_MS[trick] / 1000 : 1;
  return { mood: MOODS.find((one) => one === act) ?? "bereit", trick: trick && since < lasts ? trick : null, since, lasts, time: 20 + since, facing, gaze: { x: 0, y: 0 }, hands: outfitOf(outfit).hands } as const;
};
const lengthOf = (act: string) => (TRICKS.includes(act as Trick) ? TRICK_MS[act as Trick] / 1000 + 0.8 : 4);
function begin(setup: Setup) {
  const body = new Motion();
  body.settle({ ...momentOf({ ...setup, act: TRICKS.includes(setup.act as Trick) ? "bereit" : setup.act }, 0), walk: 0, step: 0, pace: 0 });
  return body;
}

const box: CSSProperties = { background: "var(--flaeche)", borderRadius: 16, padding: 14, display: "grid", gap: 12, alignContent: "start" };

export function Workshop() {
  const stage = useRef<HTMLCanvasElement>(null), sheet = useRef<HTMLCanvasElement>(null), painter = useRef<Painter | null>(null), clock = useRef({ since: 0, round: 0 });
  const [setup, change] = useState<Setup>({ outfit: "standard", act: "winken", facing: -1, pace: 1, orbit: 0 }), [zoom, setZoom] = useState(1), [since, show] = useState(0), set = (more: Partial<Setup>) => change((now) => ({ ...now, ...more }));
  const { outfit, act, facing, pace, orbit } = setup;

  useEffect(() => { painter.current ??= createPainter(stage.current!); painter.current?.dress(outfit); }, [outfit]);
  useEffect(() => { painter.current?.resize(Math.round(WIDE * 2 * zoom), Math.round(HIGH * 2 * zoom)); }, [zoom]);
  useEffect(() => {
    const now = { outfit, act, facing, pace, orbit: 0 }, turn = (orbit / 180) * Math.PI;
    let body = begin(now), at = 0, before = performance.now(), request = requestAnimationFrame(function frame(tick) {
      const seconds = Math.min((tick - before) / 1000, 0.1) * pace;
      before = tick;
      if (at + seconds > lengthOf(act)) { body = begin(now); at = 0; }
      at += seconds;
      const moment = momentOf(now, at);
      painter.current?.draw({ ...body.update(moment, Math.max(seconds, 1e-4)), ...moment, orbit: turn });
      clock.current.since = at;
      show(at);
      request = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(request);
  }, [outfit, act, facing, pace, orbit]);

  /** Die ganze Nummer auf einen Blick, in gleichen Abständen und wirklich durchgerechnet. */
  function print() {
    const pen = sheet.current!.getContext("2d")!, source = stage.current!, width = 300, height = Math.round((width * HIGH) / WIDE), body = begin(setup), step = lengthOf(act) / SHOTS;
    Object.assign(sheet.current!, { width: width * ACROSS, height: height * Math.ceil(SHOTS / ACROSS) });
    pen.fillStyle = "#2a0f33"; pen.font = "15px sans-serif";
    for (let shot = 0, at = 0; shot < SHOTS; shot += 1) {
      for (const until = (shot + 0.5) * step; at < until; at += FRAME) {
        const moment = momentOf(setup, at + FRAME), look = body.update(moment, FRAME);
        if (at + FRAME >= until) painter.current?.draw({ ...look, ...moment, orbit: (orbit / 180) * Math.PI });
      }
      const [x, y] = [(shot % ACROSS) * width, Math.floor(shot / ACROSS) * height];
      pen.drawImage(source, x, y, width, height);
      pen.fillText(`${at.toFixed(2)} s`, x + 10, y + 20);
    }
  }

  const choice = (label: string, value: string, pick: (value: string) => void, groups: [string, readonly (readonly [string, string])[]][]) => (
    <label style={{ display: "grid", gap: 4 }}>
      <small>{label}</small>
      <select value={value} onChange={(event) => pick(event.target.value)} style={{ font: "inherit", padding: "8px 10px", borderRadius: 10 }}>
        {groups.map(([name, list]) => <optgroup key={name} label={name}>{list.map(([key, title]) => <option key={key} value={key}>{title}</option>)}</optgroup>)}
      </select>
    </label>
  );
  const slide = (label: string, value: number, min: number, max: number, step: number, pick: (value: number) => void) => (
    <label style={{ display: "grid", gap: 4 }}><small>{label}</small><input type="range" value={value} min={min} max={max} step={step} onChange={(event) => pick(Number(event.target.value))} /></label>
  );
  return (
    <main style={{ padding: 20, display: "grid", gap: 20, maxWidth: 1900, margin: "0 auto" }}>
      <h1>Werkstatt</h1>
      <div style={{ display: "grid", gap: 20, gridTemplateColumns: "minmax(0, 1fr) 300px", alignItems: "start" }}>
        <div style={{ background: "#a9c4ff", borderRadius: 16, overflow: "auto", display: "grid", justifyItems: "center", maxHeight: "78vh" }}>
          <canvas ref={stage} style={{ width: WIDE * 1.9 * zoom, height: HIGH * 1.9 * zoom }} />
        </div>
        <div style={box}>
          {choice("Kostüm", outfit, (value) => set({ outfit: value as OutfitName }), [["Kleiderschrank", NAMES.map((name) => [name, OUTFITS[name].title])]])}
          {choice("Was er tut", act, (value) => set({ act: value }), [["Passt zum Kostüm", outfitOf(outfit).tricks.map((one) => [one, one])], ["Alle Nummern", TRICKS.map((one) => [one, one])], ["Stimmungen", MOODS.map((one) => [one, one])]])}
          {choice("Bühnenseite", String(facing), (value) => set({ facing: value === "1" ? 1 : -1 }), [["Er schaut", [["-1", "nach links"], ["1", "nach rechts"]]]])}
          {slide(`Tempo ${pace === 0 ? "steht" : `${pace}×`}`, pace, 0, 1, 0.05, (value) => set({ pace: value }))}
          {slide(`Gedreht um ${orbit}°`, orbit, -180, 180, 5, (value) => set({ orbit: value }))}
          {slide(`Vergrössert ${zoom}×`, zoom, 0.5, 3, 0.25, setZoom)}
          <small>{since.toFixed(2)} Sekunden</small>
          <button type="button" onClick={print} style={{ padding: "10px 12px", borderRadius: 10, border: 0, background: "var(--akzent)", color: "var(--auf-akzent)", fontWeight: 640 }}>Ganze Nummer als Bogen</button>
        </div>
      </div>
      <canvas ref={sheet} width={1} height={1} style={{ width: "100%", background: "#a9c4ff", borderRadius: 16 }} />
    </main>
  );
}
