"use client";

import { useLayoutEffect, useRef } from "react";

import { PAPER, Rim } from "@/components/zettel/papier";
import { classes, useDesk } from "@/components/zettel/pult";
import type { HomeState } from "@/wohnung/vertrag";
import { picture, type Shown } from "@/wohnung/essensplan-bilder";

/** So viel Höhe geht dafür vom Einkauf darunter ab. */
export const mealHeight = (wide: boolean) => (wide ? 68 : 70);

/** Dasselbe Bild wie auf den Karten im Essensplan. */
function Dish({ what }: { what: Shown }) {
  const place = useRef<HTMLSpanElement>(null), key = JSON.stringify(what);
  useLayoutEffect(() => { place.current?.replaceChildren(picture(JSON.parse(key) as Shown)); }, [key]);
  return <span ref={place} className="zt-gericht" />;
}

/** Küche: was es heute und die Woche über gibt, ein Feld je Tag. Von dort geht es zum Rezept, an einem freien Tag zu den Vorschlägen, und am Ende zu dem, was fehlt. */
export function MealStrip({ state: { week = [] } }: { state: HomeState }) {
  const { tray, wide } = useDesk(); if (week.length === 0) return null;
  return (
    <section className="zt-essen zt-blatt" aria-label="Essensplan">
      <Rim seed={33} edge={3.4} color={PAPER} />
      {week.map(({ day, name, meal }, n) => (
        <button key={day} type="button" className={classes(n === 0 && "zt-heute", !meal && "zt-frei")} aria-label={`${name}: ${meal?.name ?? "noch frei"}`} title={meal?.name} onClick={() => tray.meals(meal ? { view: "gericht", day } : { view: "ideen", day })}>
          <b>{name}</b><Dish what={meal?.picture ?? { kind: "gericht", name: "teller" }} />{wide && <span className="zt-was">{meal?.name ?? "noch frei"}</span>}
        </button>
      ))}
      <button type="button" aria-label="Was fehlt für die Woche?" onClick={() => tray.meals({ view: "schrank" })}><b>Fehlt</b><Dish what={{ kind: "ding", name: "kuehlschrank" }} />{wide && <span className="zt-was">zum Kochen</span>}</button>
    </section>
  );
}
