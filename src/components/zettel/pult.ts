import { createContext, useContext, type CSSProperties } from "react";

import type { Kept } from "@/lib/zettel";
import type { Now } from "@/lib/zeit";
import type { HomeState, Slip, Tray, TrayView } from "@/wohnung/vertrag";

/**
 * Was Verhalten und Aussehen der Zettel voneinander wissen.
 *
 * Verhalten: `ablage.tsx`, `eintrag.tsx`, `wischen.ts`. Aussehen: `formen.tsx`
 * (welches Zimmer welche Form hat), die Formen selbst, `bausteine.tsx`,
 * `beilage.tsx`, `papier.tsx` und `zettel.css`. Wer neu gestaltet, lässt das
 * Verhalten stehen und behält dafür diese Namen im HTML:
 * - `data-zettel` und `data-offen` setzt `Entry`: antippen, wischen, Hinweise.
 * - `zt-kachel`: das Bild. Von dort fliegen die Funken, und dort hakt man ab.
 * - `zt-blatt`: eine Fläche, die etwas verdeckt. Darauf steht kein Zeichen des Zimmers.
 * - `zt-lauf`: was sich hoch und runter schieben lässt. Daraus wird „noch 5“.
 * - `zt-strich` mit `--zug` von 0 bis 1: der rote Strich unter dem Finger, `zt-zieht` am Zettel, solange er zieht.
 */
export type Desk = { tray: Tray; now: Now; wide: boolean; tick: (slip: Slip, tile: Element) => void; open: (id: string) => void };
export const DeskContext = createContext<Desk | null>(null);
export const useDesk = (): Desk => useContext(DeskContext)!;

/** Was eine Form bekommt: den Stand, was gerade erledigt wurde, und wie viel Platz sie hat. */
export type Look = { state: HomeState; kept: Kept; wide: boolean; width: number; high: number; /** Dieser Zettel soll zu sehen sein. */ find: TrayView["focus"] };

export const style = (values: Record<`--${string}`, string | number>): CSSProperties => values as CSSProperties;
export const classes = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");
export const tickable = ({ can, done }: Slip) => can.includes(done ? "reopen" : "done");
