"use client";

import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";

import { PAPER, Rim } from "@/components/zettel/papier";
import { signOf } from "@/wohnung/antwortzeichen";
import { shadeOf, type Meaning, type Shade } from "@/wohnung/sinn";

/** Womit im Arbeitszimmer alles gemacht ist: Papier mit Tuschekante, die Zeichen, die Knöpfe und das grosse Blatt. */
export const YELLOW = "#ffd04d", GREEN = "#a9d3a0", BLUE = "#c3cbd9", COAL = "#3a435c", SAND = "#f1e2b4", PALE = "#dcd8cc", LIGHT = "#dcead5", CREAM = "#f7f2e4";
const TONES: Record<Shade, string> = { gut: GREEN, zeit: YELLOW, kueche: SAND, reden: BLUE, weg: "#f0a891", still: "#e6e1d5" };
export const toneOf = (sign: Meaning) => TONES[shadeOf(sign)];
export const classes = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

/** Dieselben Zeichen wie auf Damons Antworten. */
export function Sign({ meaning, color = PAPER, size = 26 }: { meaning: Meaning; color?: string; size?: number }) {
  const { fill, ink, number } = signOf(meaning);
  return <svg className="az-zeichen" width={size} height={size} viewBox="0 0 25 25" aria-hidden="true">{fill && <path fill={color} d={fill} />}<path fill="currentColor" d={ink} />{number && <text x="12" y="17.6">{number}</text>}</svg>;
}

type Plain = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & { seed?: number };
/** Ein Zettel zum Antippen: links sein Zeichen auf Farbe, daneben das Wort. Das Naheliegende ist ganz gelb. */
export function Press({ sign, main, small, seed = 3, children, className, ...rest }: Plain & { sign?: Meaning; main?: boolean; small?: boolean; children: ReactNode }) {
  return (
    <button type="button" className={classes("az-knopf", "az-blatt", main && "az-haupt", small && "az-klein", className)} {...rest}>
      <Rim seed={seed} edge={small ? 3.2 : 4} color={main ? YELLOW : PAPER} />
      {sign && <span className="az-reiter" style={{ background: main ? "none" : toneOf(sign) }}><Sign meaning={sign} size={small ? 22 : 26} /></span>}
      <span className="az-wort">{children}</span>
    </button>
  );
}

/** Das grosse Blatt über dem Zimmer. Escape und der Tipp daneben legen es weg. */
export function Sheet({ title, aside, wide, onClose, children }: { title: string; /** Steht daneben. */ aside?: ReactNode; wide?: boolean; onClose: () => void; children: ReactNode }) {
  const place = useRef<HTMLDialogElement>(null);
  useEffect(() => { const one = place.current!; if (!one.open) one.showModal(); return () => one.close(); }, []);
  return (
    <dialog ref={place} className={classes("az", "az-bogen", wide && "az-breit")} aria-label={title} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="az-bogen-papier az-blatt">
        <Rim seed={21} edge={6} color={CREAM} />
        <header><h2 tabIndex={-1}>{title}</h2>{aside}<Press sign={{ sense: "back" }} small onClick={onClose} className="az-zu">Zurück</Press></header>
        <div className="az-bogen-inhalt">{children}</div>
      </div>
    </dialog>
  );
}
