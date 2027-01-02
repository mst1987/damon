"use client";

import type { CSSProperties, ReactNode } from "react";

import { Stroke, Tile } from "@/components/zettel/bausteine";
import { Rim, seedOf } from "@/components/zettel/papier";
import { classes, tickable, useDesk } from "@/components/zettel/pult";
import type { Slip } from "@/wohnung/vertrag";

/**
 * Was alle Formen gemeinsam haben, damit man es nur einmal lernt: links das Bild
 * mit dem Kästchen, antippen erledigt; daneben die Worte, antippen zeigt die
 * Einzelheiten; quer wischen zieht den roten Strich. Gelb heisst überfällig.
 * Wie das aussieht, steht in `bausteine.tsx` und `zettel.css`.
 */

/** Ein Eintrag. `children` sind die Worte; `size` ist die Kantenlänge des Bilds. Mit `paper` liegt er auf seinem eigenen Zettel. */
export function Entry({ slip, size, children, extra, paper, late = slip.late, className, css }: { slip: Slip; size: number; children: ReactNode; extra?: ReactNode; paper?: string; late?: boolean; className?: string; css?: CSSProperties }) {
  const { tick, open } = useDesk(), { id, title, done } = slip, seed = seedOf(id), can = tickable(slip);
  return (
    <div className={classes("zt-eintrag", paper && "zt-blatt", done && "zt-fertig", late && !done && "zt-faellig", className)} data-zettel={id} data-offen={(can && !done) || undefined} style={css}>
      {paper && <Rim seed={seed} edge={3.4} color={paper} />}
      <button type="button" className="zt-haken" aria-pressed={done} aria-label={`${title}: ${done ? "wieder offen" : "erledigt"}`} disabled={!can} onClick={(event) => tick(slip, event.currentTarget)}>
        <Tile slip={slip} size={size} />
      </button>
      <button type="button" className="zt-worte" title={`${title}: Einzelheiten`} onClick={() => open(id)}>{children}</button>
      {extra}
      <Stroke seed={seed} />
    </div>
  );
}
