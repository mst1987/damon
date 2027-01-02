"use client";

import { useState } from "react";

import { Rim } from "@/components/zettel/papier";
import { classes, useDesk, type Look } from "@/components/zettel/pult";
import { tabsOf, type Leaf } from "@/lib/zettel";

/** So weit ragen die Reiter über das Blatt. */
export const TABS = 37;
/** Am PC sind Schrift und Abstände so viel grösser. */
const BIGGER = 1.5;

/** Die Reiter über einer Liste. Einer liegt immer vorn. */
export function Tabs({ leaves, at, width, colorOf, long, label, onPick }: { leaves: readonly Leaf[]; at: number; width: number; colorOf: (leaf: Leaf, on: boolean) => string; /** Der ausgeschriebene Name, zum Vorlesen. */ long?: (leaf: Leaf) => string; label: string; onPick: (n: number) => void }) {
  const { wide } = useDesk();
  return (
    <div className="zt-reiter" role="group" aria-label={label}>
      {tabsOf(leaves, at, wide ? width / BIGGER : width, long).map(({ key, name, count, label: said, to, on }, n) => { const color = colorOf(leaves[to], on); return (
        <button key={key} type="button" className={classes("zt-tab zt-blatt", on && "zt-an", !name && "zt-weiter")} style={{ "--reiter": color } as React.CSSProperties} aria-pressed={on} aria-label={said} onClick={() => onPick(to)}>
          <Rim seed={n * 7 + 2} edge={3.4} color={color} />{name && <b>{name}</b>}{count && <small>{count}</small>}
        </button>
      ); })}
    </div>
  );
}

/** Welcher Teil vorn liegt: am Anfang `start`, sonst der erste, in dem noch etwas offen ist. Gemerkt wird der Stoss und nicht die Nummer, so bleibt er vorn, wenn etwas dazukommt. */
export function useLeaf(leaves: readonly Leaf[], find: Look["find"], start?: string): { at: number; pick: (n: number) => void } {
  const [front, setFront] = useState(() => start ?? leaves.find(({ slips }) => slips.some(({ done }) => !done))?.key), [seen, setSeen] = useState(0);
  if (find && find.n !== seen) { const one = leaves.find(({ slips }) => slips.some(({ id }) => id === find.id)); setSeen(find.n); if (one) setFront(one.key); }
  return { at: Math.max(0, leaves.findIndex(({ key }) => key === front)), pick: (n) => setFront(leaves[n].key) };
}
