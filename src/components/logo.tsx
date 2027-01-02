import { useId } from "react";

import {
  GLASS, GLASS_DARK, GLASS_LIGHT, GLOW, HEAD_BOX, HORN, HORN_MIRROR, HORN_SHADE, HOT, INK, LOGO_EYES, PLATE, RED, RED_DARK,
  SCREEN, SKIN, SKIN_DARK, SKIN_SIDE,
} from "@/components/kopf";

const BOX = `${HEAD_BOX.x} ${HEAD_BOX.y} ${HEAD_BOX.size} ${HEAD_BOX.size}`;
const round = { strokeLinecap: "round", strokeLinejoin: "round" } as const;

/**
 * Der Kopf: ein Terminal mit Hörnern, auf dem Schirm die Eingabezeile. Klein
 * bleiben nur Kontur und Flächen stehen, gross kommen Schatten und Glanz dazu.
 */
export function Logo({ size = 32 }: { size?: number }) {
  const id = useId();
  if (size < 40) {
    return (
      <svg className="logo" aria-hidden="true" width={size} height={size} viewBox={BOX}>
        <g fill={RED} stroke={INK} strokeWidth="6.6" strokeLinejoin="round"><path d={HORN} /><path d={HORN} transform={HORN_MIRROR} /></g>
        <path d={PLATE} fill={SKIN} stroke={INK} strokeWidth="6.6" />
        <path d={SCREEN} fill={GLASS_DARK} />
        <g transform={LOGO_EYES}>
          <path d="M78 69L97 86L78 103" fill="none" stroke={GLOW} strokeWidth="13" {...round} />
          <rect className="cursor" x="114" y="65" width="24" height="42" rx="4" fill={HOT} />
        </g>
      </svg>
    );
  }
  const clip = (name: string) => ({ clipPath: `url(#${id}${name})` });
  return (
    <svg className="logo" aria-hidden="true" width={size} height={size} viewBox={BOX}>
      <clipPath id={`${id}h`}><path d={HORN} /></clipPath>
      <clipPath id={`${id}p`}><path d={PLATE} /></clipPath>
      <clipPath id={`${id}s`}><path d={SCREEN} /></clipPath>
      {[undefined, HORN_MIRROR].map((transform) => (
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
      <g transform={LOGO_EYES}>
        <path d="M79 69L98 86L79 103" fill="none" stroke={GLOW} strokeWidth="10.5" {...round} />
        <g className="cursor">
          <rect x="115" y="65" width="22" height="42" rx="4.5" fill={HOT} />
          <rect x="118.5" y="69" width="6.5" height="12" rx="2.8" fill="#fff" />
        </g>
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
