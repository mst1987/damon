"use client";

import { useLayoutEffect, useRef } from "react";

import { brush, chance, drift, type P2 } from "@/wohnung/pinsel";

/** Womit alle Zettel gemacht sind: das Papier mit seiner Tuschekontur und der rote Strich. */
export const INK = "#14131c", PAPER = "#fffefb", RED = "#ff4f33";

/** Eine Zahl, die für denselben Zettel immer gleich ist: So behält er seine schiefen Kanten. */
export const seedOf = (id: string): number => [...id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 997, 7);

/** Ein Viereck von Hand, als Pfad: fast gerade, nie ganz. Mit `teeth` ist es unten abgerissen wie ein Bon. */
export function outlineOf(l: number, t: number, r: number, b: number, seed: number, wild: number, teeth = 0): string {
  const off = (n: number) => (chance(seed * 3.7 + n) - 0.5) * 2 * wild, out: P2[] = [];
  const corners: P2[] = [[l + off(1), t + off(2)], [r + off(3), t + off(4)], [r + off(5), b + off(6)], [l + off(7), b + off(8)]];
  corners.forEach(([x, y], n) => {
    const [u, v] = corners[(n + 1) % 4];
    if (n === 2 && teeth > 0) { for (let s = 0; s < teeth; s += 1) out.push([x + ((u - x) * s) / teeth, b - 7], [x + ((u - x) * (s + 0.5)) / teeth, b]); return; }
    const parts = Math.max(3, Math.min(14, Math.round(Math.hypot(u - x, v - y) / 26)));
    for (let s = 0; s < parts; s += 1) { const k = s / parts, o = (drift(s * 0.5 + n * 9, seed) - 0.5) * wild; out.push([x + (u - x) * k + (n % 2 ? o : 0), y + (v - y) * k + (n % 2 ? 0 : o)]); }
  });
  return `M${out.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;
}

/** Ein Beobachter für alle Blätter: Ändert eines seine Grösse, wird nur sein Rand neu gezogen. */
const draws = new WeakMap<Element, () => void>();
let watcher: ResizeObserver | undefined;

/** Der Rand des Blatts, in dem er steht: unten und rechts dicker, als läge dort der Schatten. Das Blatt braucht die Klasse `zt-blatt`. */
export function Rim({ seed, edge = 4, color = PAPER, torn = false }: { seed: number; edge?: number; color?: string; torn?: boolean }) {
  const place = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const svg = place.current!, sheet = svg.parentElement!, [ink, paper] = svg.children;
    const draw = () => {
      const { offsetWidth: w, offsetHeight: h } = sheet;
      if (w === 0 || h === 0) return;
      const wild = Math.min(1.6, 0.6 + w / 400), teeth = torn ? Math.round(w / 13) : 0;
      svg.setAttribute("width", String(w)); svg.setAttribute("height", String(h));
      ink.setAttribute("d", outlineOf(0.5, 0.5, w - 0.5, h - 0.5, seed, wild, teeth));
      paper.setAttribute("d", outlineOf(edge * 0.55, edge * 0.55, w - edge * 0.85, h - edge, seed + 4, wild, teeth));
    };
    watcher ??= new ResizeObserver((entries) => entries.forEach(({ target }) => draws.get(target)?.()));
    draw(); draws.set(sheet, draw); watcher.observe(sheet);
    return () => { watcher?.unobserve(sheet); draws.delete(sheet); };
  }, [seed, edge, torn]);
  return <svg ref={place} className="zt-rand" aria-hidden="true"><path fill={INK} /><path style={{ fill: color }} /></svg>;
}

const STROKES = 4;
export const strokeOf = (seed: number) => `var(--zt-strich${seed % STROKES})`;
let painted: string[] | undefined;
/** Legt dem Platz die roten Striche hin, viermal verschieden und aus demselben Pinsel wie alles in der Wohnung. */
export function layStrokes(host: HTMLElement) {
  painted ??= Array.from({ length: STROKES }, (_, n) => {
    const sheet = document.createElement("canvas"); sheet.width = 620; sheet.height = 60;
    const line = Array.from({ length: 16 }, (_, i): P2 => [14 + (592 * i) / 15, 31 + 7 * Math.sin((i / 15) * 5 + n * 2 + 2) * (1 - i / 15)]);
    brush(sheet.getContext("2d")!, line, { width: 34, color: RED, seed: n * 13 + 18, dry: 0.74, press: (k) => 0.75 + 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.3)) });
    return sheet.toDataURL("image/png");
  });
  painted.forEach((url, n) => host.style.setProperty(`--zt-strich${n}`, `url(${url})`));
}
