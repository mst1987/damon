"use client";

import { useRunning } from "@/components/laeuft";
import type { Mood } from "@/lib/plan";

const LABELS: Record<Mood, string> = {
  bereit: "Damon steht bereit",
  arbeitet: "Damon arbeitet",
  erinnert: "Damon winkt, etwas ist fällig",
  fertig: "Damon freut sich, alles ist geschafft",
  schlaeft: "Damon schläft",
};

/**
 * Damon als Figur. Alle Stimmungen stecken in einer Zeichnung; welche zu sehen
 * ist, entscheidet die Klasse (`.p-*` in `globals.css`), die Bewegung ebenso.
 */
export function Damon({ mood, time }: { mood: Mood; time?: string | null }) {
  const shown = useRunning() ? "arbeitet" : mood;
  const line = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

  return (
    <svg className={`damon ${shown}`} role="img" aria-label={LABELS[shown]} viewBox="-20 -10 260 236">
      <ellipse className="schatten" cx="100" cy="217" rx="50" ry="6" />
      <g className="all">
        <g className="schwanz">
          <path d="M124 178C146 190 160 176 163 156" {...line} stroke="#f0573a" strokeWidth="7" />
          <path d="M164 134L178 158L165 155L155 163Z" fill="#f0573a" stroke="#f0573a" strokeWidth="4" strokeLinejoin="round" />
        </g>
        <path d="M87 182V205M113 182V205" {...line} stroke="#ffc9a3" strokeWidth="13" />
        <path d="M76 210H90M110 210H124" {...line} stroke="#b52c14" strokeWidth="13" />
        <path className="p p-bereit p-schlaeft p-erinnert" d="M76 146Q56 154 56 174" {...line} stroke="#ffc9a3" strokeWidth="12" />
        <path className="p p-bereit p-schlaeft" d="M124 146Q144 154 144 174" {...line} stroke="#ffc9a3" strokeWidth="12" />
        <g className="p p-erinnert">
          <path className="arm" d="M126 148Q164 154 177 116" {...line} stroke="#ffc9a3" strokeWidth="12" />
        </g>
        <path className="p p-fertig" d="M126 148Q164 154 177 112M74 148Q36 154 23 112" {...line} stroke="#ffc9a3" strokeWidth="12" />
        <rect x="68" y="124" width="64" height="68" rx="24" fill="#f0573a" />
        <path d="M92 158L100 166L112 151" {...line} stroke="#ffffff" strokeWidth="5" />
        <g className="kopf">
          <g transform="translate(25 -2) scale(1.5)">
            <path d="M14 40C8 28 9 14 16 6C19 18 26 24 38 26Z" fill="#f0573a" />
            <path d="M86 40C92 28 91 14 84 6C81 18 74 24 62 26Z" fill="#f0573a" />
            <rect x="10" y="24" width="80" height="68" rx="20" fill="#ffc9a3" />
            <path className="p p-bereit p-arbeitet" d="M29 46L42 58L29 70" {...line} stroke="#3a1d3f" strokeWidth="8" />
            <g className="p p-bereit">
              <rect className="cursor" x="54" y="43" width="16" height="31" rx="4" fill="#b52c14" />
            </g>
            <g className="p p-arbeitet" fill="#b52c14">
              <rect className="d1" x="50" y="64" width="8" height="8" rx="2" />
              <rect className="d2" x="62" y="64" width="8" height="8" rx="2" />
              <rect className="d3" x="74" y="64" width="8" height="8" rx="2" />
            </g>
            <g className="p p-erinnert">
              <rect x="28" y="40" width="11" height="22" rx="4" fill="#3a1d3f" />
              <rect x="61" y="40" width="11" height="22" rx="4" fill="#3a1d3f" />
              <ellipse cx="50" cy="75" rx="7" ry="8" fill="#b52c14" />
            </g>
            <g className="p p-fertig">
              <path d="M24 57L33 46L42 57M58 57L67 46L76 57" {...line} stroke="#3a1d3f" strokeWidth="7" />
              <path d="M39 69Q50 81 61 69" {...line} stroke="#b52c14" strokeWidth="7" />
            </g>
            <g className="p p-schlaeft">
              <path d="M25 58H41M59 58H75" {...line} stroke="#3a1d3f" strokeWidth="7" />
              <path d="M46 74H54" {...line} stroke="#b52c14" strokeWidth="6" />
            </g>
          </g>
        </g>
        <g className="p p-arbeitet">
          <rect x="58" y="150" width="84" height="48" rx="7" fill="#ffffff" />
          <rect x="48" y="196" width="104" height="9" rx="4.5" fill="#d9c3dc" />
          <path d="M92 165L101 174L92 183M106 183H114" {...line} stroke="#3a1d3f" strokeWidth="5" />
          <circle className="tipp" cx="54" cy="191" r="8" fill="#ffc9a3" />
          <circle className="tipp b" cx="146" cy="191" r="8" fill="#ffc9a3" />
        </g>
      </g>
      {time && (
        <g className="p p-erinnert">
          <path d="M178 12H226A8 8 0 0 1 234 20V46A8 8 0 0 1 226 54H192L178 66V54A8 8 0 0 1 170 46V20A8 8 0 0 1 178 12Z" fill="#ffffff" />
          <text x="202" y="39" textAnchor="middle" className="uhr">{time}</text>
        </g>
      )}
      <g className="p p-schlaeft uhr z">
        <text className="zz" x="174" y="44" fontSize="26">z</text>
        <text className="zz b" x="196" y="22" fontSize="18">z</text>
      </g>
    </svg>
  );
}
