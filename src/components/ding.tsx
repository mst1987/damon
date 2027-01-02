"use client";

import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";

import { drawThing, type Draw, type Look, type ThingName } from "@/lib/tusche";
import "@/app/stil/ding.css";

/**
 * Macht aus einem Element ein Ding aus dem Zimmer: Es legt sich gezeichnet
 * hinter den Inhalt und ist immer so gross wie das Element darum.
 *
 *     <button className="mit-ding hb-karte"><Ding of="platte" tone="#ffd04d" />Text</button>
 *
 * `of` ist ein Name aus `THINGS` (`lib/tusche.ts`) oder eine eigene Zeichnung;
 * die eigene bitte ausserhalb der Komponente anlegen, sonst gilt sie jedes Mal
 * als neu. Neu gezeichnet wird nur bei anderer Grösse oder anderem Aussehen.
 * Im Stand geschieht nichts, und es hört nur ein einziger Beobachter zu.
 */
type Tell = (w: number, h: number) => void;
const told = new WeakMap<Element, Set<Tell>>();
let watcher: ResizeObserver | null = null;
function measured(host: HTMLElement, tell: Tell): () => void {
  watcher ??= new ResizeObserver((all) => { for (const { target, borderBoxSize: [size] } of all) told.get(target)?.forEach((one) => one(size.inlineSize, size.blockSize)); });
  const all = told.get(host) ?? new Set<Tell>(); all.add(tell); told.set(host, all); watcher.observe(host);
  // Gleich einmal selbst: So ist es schon im ersten Bild da. Alle messen nacheinander, erst danach wird geschrieben.
  tell(host.offsetWidth, host.offsetHeight);
  return () => { all.delete(tell); if (all.size === 0) { told.delete(host); watcher?.unobserve(host); } };
}

export const Ding = memo(function Ding({ of, on = false, tone, base, seed = 3 }: { of: ThingName | Draw; /** Zwei gleiche Dinge nebeneinander bekommen verschiedene Zahlen, sonst wackelt ihr Strich gleich. */ seed?: number } & Look) {
  const at = useRef<SVGSVGElement>(null), [[w, h], setSize] = useState<readonly [number, number]>([0, 0]);
  useLayoutEffect(() => {
    const host = at.current?.parentElement;
    return host ? measured(host, (wide, high) => setSize((old) => (Math.abs(old[0] - wide) < 1 && Math.abs(old[1] - high) < 1 ? old : [Math.round(wide), Math.round(high)]))) : undefined;
  }, []);
  const inside = useMemo(() => ({ __html: drawThing(of, w, h, seed, { on, tone, base }) }), [of, w, h, seed, on, tone, base]);
  return <svg ref={at} className="ding-bild" width={w} height={h} viewBox={`0 0 ${w || 1} ${h || 1}`} aria-hidden="true" dangerouslySetInnerHTML={inside} />;
});
