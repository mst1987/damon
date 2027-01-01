"use client";

import { useEffect, useRef } from "react";

import { announce, turnPage, useLine } from "@/components/reden";

/** Ab so vielen Pixeln zur Seite ist es ein Wischen. */
const SWIPE = 44;

/**
 * Damons grosse Sprechblase. Alle Sätze liegen übereinander, nur einer ist zu
 * sehen: So bleibt die Bühne beim Weiterblättern gleich hoch. Weiter geht es mit
 * dem Dreieck unten rechts, mit Wischen oder indem man Damon antippt.
 */
export function Speech({ lines }: { lines: readonly { key: string; node: React.ReactNode }[] }) {
  const keys = lines.map(({ key }) => key);
  const at = useLine(keys);
  const list = keys.join("\n");
  const from = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    announce(list.split("\n"));
    return () => announce([]);
  }, [list]);

  return (
    <div className="spruch">
      <section
        className="reden"
        aria-label="Damon sagt"
        aria-live="polite"
        onTouchStart={({ touches }) => {
          from.current = { x: touches[0].clientX, y: touches[0].clientY };
        }}
        onTouchEnd={({ changedTouches }) => {
          const { clientX, clientY } = changedTouches[0];
          const [dx, dy] = [clientX - (from.current?.x ?? clientX), clientY - (from.current?.y ?? clientY)];
          if (Math.abs(dx) > SWIPE && Math.abs(dx) > 2 * Math.abs(dy)) turnPage(dx < 0 ? 1 : -1);
        }}
      >
        {lines.map(({ key, node }, index) => (
          <div key={key} className="rede" data-dran={index === at} inert={index !== at}>{node}</div>
        ))}
        {lines.length > 1 && (
          <button type="button" className="blaettern" data-takt={at % 2} aria-label={`Weiter, ${at + 1} von ${lines.length}`} onClick={() => turnPage()}>
            {at + 1}/{lines.length}
            <svg aria-hidden="true" width="15" height="13" viewBox="0 0 15 13"><path d="M2.500 1.500H12.500L7.500 10.500Z" /></svg>
          </button>
        )}
      </section>
      <svg className="zipfel" aria-hidden="true" width="44" height="34" viewBox="0 0 44 34">
        <path className="papier" d="M7 0C10 12 10 22 4 31C18 27 30 17 35 0Z" />
        <path className="rand" d="M7 1C10 12 10 22 4 31C18 27 30 17 35 1" />
      </svg>
    </div>
  );
}
