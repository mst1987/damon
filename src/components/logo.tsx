"use client";

import { useId } from "react";

import { useFigure } from "@/components/haut";
import {
  ANT, GLASS, GLASS_DARK, GLASS_LIGHT, GLOW, HEAD_BOX, HORN, HORN_SHADE, HOT, INK, PLATE, RED, RED_DARK, SCREEN, SKIN, SKIN_DARK,
  SKIN_SIDE, type FigureName,
} from "@/components/kopf";

const MIRROR = "translate(214 0) scale(-1 1)";
const BOX = `${HEAD_BOX.x} ${HEAD_BOX.y} ${HEAD_BOX.size} ${HEAD_BOX.size}`;
const round = { strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Der Kopf der gewählten Figur. Klein bleiben nur Kontur und Flächen stehen, gross kommen Schatten und Glanz dazu. */
export function Logo({ size = 32, figure }: { size?: number; figure?: FigureName }) {
  const chosen = useFigure();
  return (figure ?? chosen) === "ameise" ? <AntHead size={size} /> : <DamonHead size={size} />;
}

function AntHead({ size }: { size: number }) {
  const id = useId();
  const small = size < 40, w = small ? 6.6 : 4.4;
  const feeler = `${ANT.shaft}${ANT.whip}`;
  return (
    <svg className="logo" aria-hidden="true" width={size} height={size} viewBox={`${ANT.box.x} ${ANT.box.y} ${ANT.box.size} ${ANT.box.size}`}>
      <clipPath id={id}><path d={ANT.head} /></clipPath>
      <path d={ANT.head} fill={ANT.dark} />
      <g clipPath={`url(#${id})`}><path d={ANT.head} fill={ANT.base} transform={small ? undefined : "translate(-4 -7)"} /></g>
      {!small && <path d={ANT.shine} fill="none" stroke="#fff" strokeWidth="4.4" {...round} />}
      <path d={ANT.head} fill="none" stroke={INK} strokeWidth={w} />
      {[undefined, "translate(200 0) scale(-1 1)"].map((transform) => (
        <g key={transform ?? "links"} transform={transform} fill="none" {...round}>
          <path d={feeler} stroke={INK} strokeWidth={6 + 1.6 * w} /><path d={ANT.club} stroke={INK} strokeWidth={9 + 1.6 * w} />
          <path d={feeler} stroke={ANT.base} strokeWidth="6" /><path d={ANT.club} stroke={ANT.leg} strokeWidth="9" />
        </g>
      ))}
      {[70, 130].map((x) => (
        <g key={x} transform={`translate(${x} 85)`}>
          <ellipse rx={small ? 16 : 14.5} ry={small ? 20 : 18.5} fill={INK} />
          {!small && <path d="M-10.8 5A11 13.8 0 0 0 10.8 5Q0 11.5 -10.8 5Z" fill={ANT.eye} />}
          <ellipse cx="-4" cy="-7" rx={small ? 7 : 6} ry={small ? 8 : 7} fill="#fff" />{!small && <circle cx="5.4" cy="7.4" r="3" fill="#fff" />}
        </g>
      ))}
      <ellipse cx="60.5" cy="107.5" rx="9" ry="6.2" fill={ANT.blush} /><ellipse cx="139.5" cy="107.5" rx="9" ry="6.2" fill={ANT.blush} />
      <path d="M90 104Q100 114 110 104" fill="none" stroke={INK} strokeWidth={small ? 6 : 4} {...round} />
    </svg>
  );
}

/** Ein Terminal mit Hörnern, auf dem Schirm die Eingabezeile. */
function DamonHead({ size }: { size: number }) {
  const id = useId();
  if (size < 40) {
    return (
      <svg className="logo" aria-hidden="true" width={size} height={size} viewBox={BOX}>
        <g fill={RED} stroke={INK} strokeWidth="6.6" strokeLinejoin="round"><path d={HORN} /><path d={HORN} transform={MIRROR} /></g>
        <path d={PLATE} fill={SKIN} stroke={INK} strokeWidth="6.6" />
        <path d={SCREEN} fill={GLASS_DARK} />
        <path d="M78 69L97 86L78 103" fill="none" stroke={GLOW} strokeWidth="13" {...round} />
        <rect className="cursor" x="114" y="65" width="24" height="42" rx="4" fill={HOT} />
      </svg>
    );
  }
  const clip = (name: string) => ({ clipPath: `url(#${id}${name})` });
  return (
    <svg className="logo" aria-hidden="true" width={size} height={size} viewBox={BOX}>
      <clipPath id={`${id}h`}><path d={HORN} /></clipPath>
      <clipPath id={`${id}p`}><path d={PLATE} /></clipPath>
      <clipPath id={`${id}s`}><path d={SCREEN} /></clipPath>
      {[undefined, MIRROR].map((transform) => (
        <g key={transform ?? "links"} transform={transform}>
          <path d={HORN} fill={RED} />
          <g {...clip("h")}><path d={HORN_SHADE} fill={RED_DARK} /></g>
          <path d={HORN} fill="none" stroke={INK} strokeWidth="4.4" {...round} />
        </g>
      ))}
      <path d={PLATE} transform="translate(8 3.5)" fill={SKIN_SIDE} stroke={INK} strokeWidth="4.4" />
      <path d={PLATE} fill={SKIN_DARK} />
      <g {...clip("p")}><path d={PLATE} fill={SKIN} transform="translate(-4.5 -6)" /></g>
      <path d="M52.5 72C53.6 57 60 49.5 74 47.8M83 46.7L92 46" fill="none" stroke="#fff" strokeWidth="4" {...round} />
      <path d={PLATE} fill="none" stroke={INK} strokeWidth="4.4" />
      <path d={SCREEN} fill={GLASS_DARK} />
      <g {...clip("s")}>
        <path d={SCREEN} fill={GLASS} transform="translate(3.5 5)" />
        <path d="M118 44H141L97 128H74ZM148 44H154L110 128H104Z" fill={GLASS_LIGHT} opacity=".55" />
      </g>
      <path d={SCREEN} fill="none" stroke={INK} strokeWidth="3.8" />
      <path d="M79 69L98 86L79 103" fill="none" stroke={GLOW} strokeWidth="10.5" {...round} />
      <g className="cursor">
        <rect x="115" y="65" width="22" height="42" rx="4.5" fill={HOT} />
        <rect x="118.5" y="69" width="6.5" height="12" rx="2.8" fill="#fff" />
      </g>
    </svg>
  );
}

/**
 * Der Schriftzug: Das e von Daemon ist gelöscht, der Cursor steht noch da. Mit
 * `typed` sieht man einmal zu, wie es verschwindet.
 */
export function Wordmark({ typed = false }: { typed?: boolean }) {
  return (
    <span className={typed ? "wordmark getippt" : "wordmark"} role="img" aria-label="Damon">
      <span>Da</span>
      <b aria-hidden="true">{typed && <s>e</s>}<i className="cursor" /></b>
      <span>mon</span>
    </span>
  );
}
