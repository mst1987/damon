"use client";

import { useLayoutEffect, useRef } from "react";

import { signOf } from "@/wohnung/antwortzeichen";
import { brush, chance, drift, type P2 } from "@/wohnung/pinsel";
import type { Sense } from "@/wohnung/sinn";

/**
 * Was in der Post gezeichnet ist: die Zeichen auf den Knöpfen, die Briefmarke
 * des Postfachs, die Tuschekante um jedes Papier und der rote Pinselstrich.
 * Dieselbe Tusche wie an den Antworten in der Wohnung.
 */
const INK = "#14131c", RED = "#ff4f33";

const line = (d: string, width = 2.4) => <path key={d} d={d} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;
const OWN = {
  schloss: { fill: "M5.6 11.4L19.6 11L19.8 21.2L5.4 21.4Z", ink: [line("M4.6 10.6H19.2V20.6H4.8ZM7.8 10.4V7.4C7.8 1.8 16 1.8 16 7.4V10.4M12 14.4V17")] },
  /** Ein Haus, aus dem etwas hinausgeht: So sieht alles aus, was zu Claude geht. */
  hinaus: { fill: "M3.4 11.4L9 6.2L14.4 11.2V20.8H3.6Z", ink: [line("M1.8 11.2L8.4 4.8L14.8 11M3.2 10.4V20.2H13.6V16.6"), line("M8.6 14H21.6M17.8 10L22 14L17.8 18", 2.6)] },
  abschicken: { fill: "M2.6 12.4L21.4 4L17 20.6L10.6 15.4Z", ink: [line("M2.4 11.6L21.4 3L16.6 20L10 14.6ZM10 14.6L21.2 3.2M10 14.8V20.6L13 17")] },
  abmelden: { fill: "M3.4 7H20.6V18.8H3.4Z", ink: [line("M2.8 6H20.4V18H2.8ZM3 6.4L11.6 12.8L20.2 6.4"), line("M3 21.6L21.4 2.6", 2.8)] },
  ablage: { fill: "M3.4 10H21V20.6H3.4Z", ink: [line("M2.8 9.4H20.8V20H2.8ZM4.8 9V5.6H18.8V9M8.6 13.4H15")] },
  postfach: { fill: "M3.4 9H20.8V19.6H3.4Z", ink: [line("M2.8 8.4H20.4V19H2.8ZM3 8.8L11.6 14.6L20.2 8.8M12 3V6.4")] },
  stern: { fill: "M12.6 3.6L15.4 9.6L22 10.4L17 15L18.4 21.6L12.6 18.2L6.8 21.6L8.2 15L3.2 10.4L9.8 9.6Z", ink: [line("M12 2.8L14.8 8.8L21.4 9.6L16.4 14.2L17.8 20.8L12 17.4L6.2 20.8L7.6 14.2L2.6 9.6L9.2 8.8Z", 2.1)] },
} as const;
const SHARED = { aufgabe: "list", erledigt: "done", papierkorb: "remove", zurueckholen: "undo", zurueck: "back", nicht: "no", ja: "yes", antwort: "write", lesen: "read", weiter: "next", immer: "routine" } as const satisfies Record<string, Exclude<Sense, "clock" | "day">>;
export type SignName = keyof typeof OWN | keyof typeof SHARED | "spaeter" | "tag";
const TONES: Partial<Record<SignName, string>> = { aufgabe: "#ffd23f", spaeter: "#a9c6e8", tag: "#a9c6e8", lesen: "#a9c6e8", papierkorb: "#cfd2d8", antwort: "#f0a13c", hinaus: "#a9c6e8", schloss: "#cfd2d8", abschicken: "#f0a13c", ablage: "#f4dca6", abmelden: "#f4dca6", postfach: "#f4dca6", stern: "#ffd23f" };

const isOwn = (name: SignName): name is keyof typeof OWN => name in OWN;
export function Sign({ name, className = "" }: { name: SignName; className?: string }) {
  if (isOwn(name)) return <svg className={`pz-zeichen ${className}`} viewBox="0 0 25 25" aria-hidden><path fill={TONES[name]} d={OWN[name].fill} />{OWN[name].ink}</svg>;
  const { fill, ink } = signOf(name === "spaeter" ? { sense: "clock", time: "7:00" } : name === "tag" ? { sense: "day" } : { sense: SHARED[name] });
  return <svg className={`pz-zeichen ${className}`} viewBox="0 0 25 25" aria-hidden><path fill={TONES[name] ?? "none"} d={fill} /><path fill="currentColor" d={ink} /></svg>;
}

const STAMPS = ["#c9dde6", "#f4dca6", "#d9c9e2", "#cfe0c3", "#efc9b6", "#dcdde2"];
const EDGE = "M1 2.2Q2.6 3.2 4 1Q5.6 3.2 7.2 1Q8.8 3.2 10.4 1Q12 3.2 13.6 1Q15.2 3.2 16.8 1Q18.4 3.2 20 1Q21.4 3.2 23 2.2Q21 4.6 23 6.6Q21 8.8 23 10.8Q21 13 23 15.2Q21 17.4 23 19.4Q21 21.6 23 25.8Q21.4 24.8 20 27Q18.4 24.8 16.8 27Q15.2 24.8 13.6 27Q12 24.8 10.4 27Q8.8 24.8 7.2 27Q5.6 24.8 4 27Q2.6 24.8 1 25.8Q3 21.6 1 19.4Q3 17.4 1 15.2Q3 13 1 10.8Q3 8.8 1 6.6Q3 4.6 1 2.2Z";
/** Aus welchem Postfach: eine kleine Briefmarke. */
export function Stamp({ label, nr }: { label: string; nr: number }) {
  return (
    <svg className="pz-marke" viewBox="0 0 24 28" role="img" aria-label={`aus ${label}`}>
      <path fill={INK} d={EDGE} /><rect x="4" y="4.4" width="16" height="19.2" fill={STAMPS[Math.max(0, nr) % STAMPS.length]} />
      <text x="12" y="19" textAnchor="middle" fontSize="13.5" fontWeight="850" fill={INK}>{label.slice(0, 1).toUpperCase()}</text>
    </svg>
  );
}

// --- Die Kante ---------------------------------------------------------------

function quad(l: number, t: number, r: number, b: number, seed: number, wild: number): string {
  const off = (n: number) => (chance(seed * 3.7 + n) - 0.5) * 2 * wild;
  const at: P2[] = [[l + off(1), t + off(2)], [r + off(3), t + off(4)], [r + off(5), b + off(6)], [l + off(7), b + off(8)]];
  const out = at.flatMap((from, n) => {
    const to = at[(n + 1) % 4];
    const parts = Math.max(3, Math.min(14, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 26)));
    return Array.from({ length: parts }, (_, s): P2 => {
      const k = s / parts, o = (drift(s * 0.5 + n * 9, seed) - 0.5) * wild;
      return [from[0] + (to[0] - from[0]) * k + (n % 2 ? o : 0), from[1] + (to[1] - from[1]) * k + (n % 2 ? 0 : o)];
    });
  });
  return `M${out.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;
}
/** Eine Tuschekante von Hand um das Element, in dem sie steht, unten und rechts dicker. Sie wächst mit. */
export function Edge({ paper = "#fffefb", seed = 3, thick = 4 }: { paper?: string; seed?: number; thick?: number }) {
  const svg = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const mine = svg.current!, box = mine.parentElement!, [ink, inner] = mine.querySelectorAll("path");
    const draw = () => {
      const { offsetWidth: w, offsetHeight: h } = box;
      if (!w || !h) return;
      const wild = Math.min(1.6, 0.6 + w / 400);
      mine.setAttribute("viewBox", `0 0 ${w} ${h}`);
      ink.setAttribute("d", quad(0.5, 0.5, w - 0.5, h - 0.5, seed, wild));
      inner.setAttribute("d", quad(thick * 0.55, thick * 0.55, w - thick * 0.85, h - thick, seed + 4, wild));
    };
    draw();
    const watch = new ResizeObserver(draw);
    watch.observe(box);
    return () => watch.disconnect();
  }, [seed, thick]);
  return <svg ref={svg} className="pz-rand" aria-hidden preserveAspectRatio="none"><path fill={INK} /><path style={{ fill: `var(--papierton, ${paper})` }} /></svg>;
}

// --- Der rote Strich ---------------------------------------------------------

let strokes: string[] | null = null;
/** Vier verschiedene rote Striche aus demselben Pinsel wie in der Wohnung. Gemalt werden sie einmal. */
export function redStrokes(): readonly string[] {
  strokes ??= Array.from({ length: 4 }, (_, nr) => {
    const n = nr + 1, sheet = document.createElement("canvas"), c = sheet.getContext("2d");
    Object.assign(sheet, { width: 620, height: 60 });
    if (c) brush(c, Array.from({ length: 16 }, (_, i): P2 => [14 + (592 * i) / 15, 31 + 7 * Math.sin((i / 15) * 5 + n * 2) * (1 - i / 15)]), { width: 34, color: RED, seed: n * 13 + 5, dry: 0.74, press: (k) => 0.75 + 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.3)) });
    return `url(${sheet.toDataURL("image/png")})`;
  });
  return strokes;
}
