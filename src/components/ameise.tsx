"use client";

import { useId, useState } from "react";

import { LABELS, type Trick } from "@/components/damon";
import { ANT, GOLD, INK } from "@/components/kopf";
import { useActivity } from "@/components/laeuft";
import { Ink, Line, Rays, Spark, SPARK, SWIRL } from "@/components/tusche";
import { Product } from "@/components/ware";
import type { Ware } from "@/components/waren";
import type { Mood } from "@/lib/plan";

const THORAX = "M114 120C131 120 139 135 138 152C137 169 127 179 115 179S92 169 92 151C92 135 98 120 114 120Z";
const GASTER = "M-40 0C-39 -20 -20 -32 4 -32C30 -32 46 -17 47 0C46 17 30 32 4 32C-20 32 -39 20 -40 0Z";
const LEAF = "M112 187C114 151 140 127 172 129C192 131 205 147 207 169C209 187 205 203 196 217C168 221 140 220 118 214C113 205 111.5 197 112 187Z";
const PINK = "#ff8fa0", THROAT = "#7a1f33";

// --- Zauberstab --------------------------------------------------------------

/** Ein Stern mit fünf Zacken um den Nullpunkt, eine Zacke nach oben. */
const corner = (index: number) => {
  const angle = ((index * 36 - 90) * Math.PI) / 180, radius = index % 2 ? 8.4 : 17;
  return `${(Math.cos(angle) * radius).toFixed(1)} ${(Math.sin(angle) * radius).toFixed(1)}`;
};
const STAR = `M${Array.from({ length: 10 }, (_, index) => corner(index)).join("L")}Z`;
/** Der harte Schatten auf seiner rechten Seite. */
const STAR_SHADE = `M${[1, 2, 3, 4, 5].map(corner).join("L")}Q6.5 1 ${corner(1)}Z`;

/** Der Zauberstab steht senkrecht, der Griff liegt im Nullpunkt. */
function Wand() {
  return (
    <>
      <Line d="M0 16V-42" w={10.4} /><Line d="M0 16V-42" w={4.8} color="#fff6ee" />
      <Line d="M-1.6 9L1.6 5.5M-1.6 -3L1.6 -6.5M-1.6 -15L1.6 -18.5M-1.6 -27L1.6 -30.5" w={3} color="#b08cf0" />
      <g transform="translate(0 -56)">
        <path d={STAR} fill={GOLD} /><path d={STAR_SHADE} fill="#f3a12f" />
        <Ink d={STAR} fill="none" w={3.4} /><Line d="M-7 -3.4L-3.2 -4.6L-1.8 -9" color="#fff" w={2.6} />
        <g className="glitzer"><Spark className="g1" x={-24} y={-18} size={0.66} /><Spark className="g2" x={22} y={-20} size={0.5} color={GOLD} /><Spark className="g3" x={-27} y={14} size={0.46} color={GOLD} /></g>
        <g className="m arbeitet"><g className="wirbel">
          {[0, 72, 144, 216, 288].map((angle, index) => (
            <g key={angle} transform={`rotate(${angle}) translate(0 -29)`}><Spark x={0} y={0} size={index % 2 ? 0.5 : 0.72} color={index % 2 ? "#fff" : GOLD} /></g>
          ))}
        </g></g>
      </g>
    </>
  );
}

// --- Körper ------------------------------------------------------------------

/** Ein Laufbein. Die Kontur läuft durch, damit das Knie kein Scharnier wird. */
function Leg({ hip, knee, x, back = false, step }: { hip: string; knee: string; x: number; back?: boolean; step: "a" | "b" }) {
  const shin = `M${knee}L${x} 214`, tone = back ? ANT.legDark : ANT.leg;
  return (
    <g className={`lauf ${step}`} style={{ transformOrigin: hip.split(" ").map((value) => `${value}px`).join(" ") }}>
      <Line d={`M${hip}L${knee}L${x} 214`} w={14.6} /><Line d={shin} w={7.6} color={tone} /><Line d={`M${hip}L${knee}`} w={8.4} color={back ? ANT.dark : ANT.base} />
      <Ink d={`M${x - 9} 222C${x - 12} 214.5 ${x - 6} 210 ${x} 210S${x + 11} 214.5 ${x + 9} 222Z`} fill={tone} w={3.3} />
    </g>
  );
}

const Paw = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <Ink d="M0 -9.8C6.4 -9.8 10 -5.4 10 0S6.4 9.8 0 9.8S-10 5.8 -10 0S-6.4 -9.8 0 -9.8Z" fill={ANT.leg} /><Line d="M-7.5 -2.8H1M-7.5 2.2H0.5" w={1.8} />
  </g>
);

function Feeler({ second = false }: { second?: boolean }) {
  return (
    <g className={second ? "fuehler zwei" : "fuehler"}><g className="takt">
      <Line d={ANT.shaft} w={11.6} />
      <g className="geissel"><g className="takt">
        <Line d={ANT.whip} w={11.6} /><Line d={ANT.club} w={14} /><Line d={ANT.whip} w={5.4} color={ANT.base} /><Line d={ANT.club} w={7.8} color={ANT.leg} />
      </g></g>
      <Line d={ANT.shaft} w={5.4} color={ANT.base} />
      <ellipse cx="83" cy="39" rx="5.4" ry="3.8" fill={ANT.dark} />
    </g></g>
  );
}

// --- Gesicht -----------------------------------------------------------------

/** Ein Knopfauge mit Glanz, aussen eine Wimper. `magic` leuchtet vor Freude. */
function Eye({ x, magic = false }: { x: number; magic?: boolean }) {
  return (
    <g transform={`translate(${x} 84)`}>
      <Line d="M-12 -8Q-17 -10 -18.5 -15" w={3.2} transform={x > 100 ? "scale(-1 1)" : undefined} />
      <ellipse rx="13.8" ry="17.8" fill={INK} /><path d="M-10.8 5A11 13.8 0 0 0 10.8 5Q0 11.5 -10.8 5Z" fill={ANT.eye} />
      {magic
        ? <><path d={SPARK} fill="#fff" transform="translate(-2.5 -4.5) scale(.86)" /><path d={SPARK} fill={GOLD} transform="translate(5.5 8) scale(.42)" /></>
        : <><ellipse cx="-4" cy="-7" rx="5.6" ry="6.8" fill="#fff" /><circle cx="5.2" cy="7" r="2.8" fill="#fff" /><circle cx="5.5" cy="-9" r="1.7" fill="#fff" /></>}
    </g>
  );
}
/** Beide Augen; zum Blinzeln schliesst sich ein Lid, statt dass sie platt werden. */
const Eyes = ({ magic }: { magic?: boolean }) => (
  <>
    <g className="offen"><Eye x={71} magic={magic} /><Eye x={129} magic={magic} /></g>
    <Line className="lid" d="M58 86Q71 96 84 86M116 86Q129 96 142 86" w={4.8} />
  </>
);

/** Offener Mund mit Zunge. */
const Mouth = ({ size = 1 }: { size?: number }) => (
  <g transform={`translate(100 102) scale(${size})`}>
    <Ink d="M-10 -1.5H10C12 -1.5 12.6 0 12 2C10.3 9.5 6 13.5 0 13.5S-10.3 9.5 -12 2C-12.6 0 -12 -1.5 -10 -1.5Z" fill={THROAT} w={3} />
    <path d="M-7.5 9.2Q0 3.5 7.5 9.2Q4.8 12 0 12T-7.5 9.2Z" fill={PINK} />
  </g>
);
const HAPPY = "M57 89Q71 71 85 89M115 89Q129 71 143 89";

// --- Zaubern -----------------------------------------------------------------

/** Was sie herbeizaubert, kommt aus dem Einkaufsregal. */
const MAGIC: readonly Ware[] = ["blumen", "erdbeere", "keks", "eis", "geschenk", "kaffee"];

/** Nur da, solange der Trick läuft; jedes Mal etwas anderes. */
function Conjured() {
  const [ware] = useState(() => MAGIC[Math.floor(Math.random() * MAGIC.length)]);
  return (
    <g className="gezaubert">
      <g className="funkenspur">
        {[[-6, 150, 0.5], [-12, 128, 0.66], [-10, 104, 0.5], [0, 82, 0.8]].map(([x, y, size], index) => (
          <g key={index} style={{ animationDelay: `${0.62 + index * 0.07}s` }}><Spark x={x} y={y} size={size} color={index % 2 ? "#fff" : GOLD} /></g>
        ))}
      </g>
      <Line className="paff" d="M8 -20V-31M28 -10L37 -18M33 14H45M26 33L34 42M-10 33L-18 42M-17 14H-29M-12 -10L-21 -18" color={GOLD} w={4.6} />
      <g className="herbei"><g className="takt"><g transform="translate(-20 -14)"><Product ware={ware} size={56} /></g></g></g>
    </g>
  );
}

/**
 * Die Ameise: Kopf, Brust und Hinterleib, sechs Beine, geknickte Fühler. Auf vier
 * Beinen steht sie, die vorderen zwei sind frei; links hält sie den Zauberstab.
 *
 * Aufgebaut wie Damon: Die Klasse aussen nennt die Stimmung (`.m`) und die Nummer
 * (`.n`), Haltung und Bewegung stehen in `ameise.css`.
 */
export function Ant({ mood, trick = null }: { mood: Mood; trick?: Trick | null }) {
  const activity = useActivity();
  const shown = activity ?? mood;
  const now = activity ? null : trick;
  const id = useId();
  const at = (name: string) => `${id}${name}`;
  const clip = (name: string) => `url(#${at(name)})`;
  return (
    <svg className={`damon ameise ${shown}${now ? ` ${now}` : ""}`} role="img" aria-label={LABELS[shown]} viewBox="-6 -10 232 246">
      <clipPath id={at("k")}><path d={ANT.head} /></clipPath>
      <clipPath id={at("b")}><path d={THORAX} /></clipPath>
      <clipPath id={at("h")}><path d={GASTER} /></clipPath>
      <clipPath id={at("d")}><path d={LEAF} /></clipPath>

      <Rays />
      <ellipse className="schatten" cx="116" cy="223" rx="72" ry="7" fill="#1a0a1e" opacity=".32" />
      <g className="all">
        <g className="laeufe"><Leg back step="a" hip="110 168" knee="105 190" x={100} /><Leg back step="b" hip="126 168" knee="148 186" x={155} /></g>

        <g className="leib"><g className="takt">
          <Ink d="M143 158a8 8 0 1 1 0 16a8 8 0 1 1 0 -16Z" fill={ANT.base} w={3.4} />
          <g transform="translate(178 156) rotate(-22)">
            <path d={GASTER} fill={ANT.back} />
            <g clipPath={clip("h")}>
              <path d="M-44 36V12C-22 26 26 26 52 -8V36Z" fill={ANT.backDark} />
              {/* Feine Nähte statt Streifen, sonst wäre sie eine Biene. */}
              <Line d="M-12 -36Q-2 0 -12 36M14 -36Q24 0 14 36" w={2.8} />
              <Line d="M-28 -14C-25 -19 -21 -22 -17 -23.5M-4 -26H3" color="#fff" w={4} /><Line d="M23 -22C27 -20 30 -18 32 -15" color={ANT.backLight} w={4} />
            </g>
            <Ink d={GASTER} fill="none" w={3.8} />
          </g>
        </g></g>

        <g className="laeufe"><Leg step="b" hip="103 166" knee="82 184" x={72} /><Leg step="a" hip="121 172" knee="128 194" x={129} /></g>

        {/* Die Oberarme kommen hinter der Brust hervor, die Unterarme liegen davor. */}
        <g className="vorn rechts"><Line d="M130 142L152 156" w={14.6} /><Line d="M130 142L152 156" w={8.4} color={ANT.dark} /></g>
        <g className="vorn links"><Line d="M100 142L69 158" w={14.6} /><Line d="M100 142L69 158" w={8.4} color={ANT.base} /></g>

        <g className="brust"><g className="takt">
          <path d={THORAX} fill={ANT.base} />
          <g clipPath={clip("b")}><path d="M127 118C133 140 130 162 114 181H145V118Z" fill={ANT.dark} /></g>
          <Ink d={THORAX} fill="none" w={3.6} />
        </g></g>

        {/* Zum Schlafen nimmt sie ein Blatt als Decke. */}
        <g className="m schlaeft decke"><g className="takt">
          <path d={LEAF} fill="#7cc47b" />
          <g clipPath={clip("d")}>
            <path d="M106 226V205C134 216 180 212 212 166V228Z" fill="#54a060" />
            <Line d="M110 182C138 172 172 184 198 219M143 177C143 163 148 149 157 138M168 186C173 174 183 163 198 157M128 179C129 192 134 204 142 214M153 181C154 194 160 206 170 216" color="#3f8450" w={2.8} />
            <Line d="M122 162C128 150 138 142 150 138.5" color="#d6f2c8" w={4} />
          </g>
          <Ink d={LEAF} fill="none" w={3.6} />
        </g></g>

        <g className="haupt"><g className="takt">
          <path d={ANT.head} fill={ANT.dark} /><g clipPath={clip("k")}><path d={ANT.head} fill={ANT.base} transform="translate(-4 -7)" /></g>
          <Line d={ANT.shine} color="#fff" w={4.2} />
          <Ink d={ANT.head} fill="none" w={3.8} />
          <Feeler /><g transform="translate(200 0) scale(-1 1)"><Feeler second /></g>

          <ellipse cx="61" cy="106" rx="9" ry="5.8" fill={ANT.blush} /><ellipse cx="139" cy="106" rx="9" ry="5.8" fill={ANT.blush} />
          <g className="gesicht">
            <g className="m bereit"><Eyes /><g className="mund"><Line d="M91 101.5Q100 111.5 109 101.5" w={3.4} /></g></g>
            <g className="n redet"><g className="plappern"><Mouth size={0.86} /></g></g>
            <g className="m arbeitet">
              <Eyes /><Line d="M59 61L82 66M141 61L118 66" w={4.2} />
              <path d="M100 105C100 113 109.5 113 108.8 102.5Z" fill={PINK} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" /><Line d="M90 103.5Q100 109 110 102" w={3.4} />
            </g>
            <g className="m erinnert"><Eyes /><Line d="M59 59Q69 52 81 57M141 59Q131 52 119 57" w={3.8} /><Mouth size={1.04} /></g>
            <g className="m fertig"><Line d={HAPPY} w={6.4} /><Mouth size={1.3} /></g>
            <g className="m schlaeft">
              <Line d="M58 84Q71 96 84 84M116 84Q129 96 142 84" w={5} /><Line d="M62 90.5L58.5 95M71 93.5V98.5M138 90.5L141.5 95M129 93.5V98.5" w={3} />
              <ellipse className="atem" cx="100" cy="107" rx="4.8" ry="3.8" fill={THROAT} />
            </g>

            <g className="n gaehnen">
              <Line d="M58 80Q71 91 84 82M142 80Q129 91 116 82" w={5} />
              <path className="traene" d="M52 86C55 91 56.5 93 56.5 95.4A4.5 4.5 0 0 1 47.5 95.4C47.5 93 49 91 52 86Z" fill="#c9ecff" />
              <g className="maul"><Ink d="M100 92C109 92 114 97.5 114 104S109 118 100 118S86 111 86 104S91 92 100 92Z" fill={THROAT} w={3} /><path d="M90 112.5Q100 104 110 112.5Q106 116.5 100 116.5T90 112.5Z" fill={PINK} /></g>
            </g>
            <g className="n musik tanzen krabbeln"><Line d={HAPPY} w={6.2} /><Line d="M90 102Q100 112 110 102" w={3.8} /></g>
            <g className="n putzen"><Eye x={71} /><Line d="M116 86Q129 75 142 86" w={6} /><ellipse cx="99" cy="106" rx="4.6" ry="5" fill={THROAT} stroke={INK} strokeWidth="2.8" /></g>
            <g className="n niesen"><Line d="M59 73L82 84L59 95M141 73L118 84L141 95" w={6.2} /><Line d="M86 107Q93 100.5 100 107T114 107" w={4} /></g>
            <g className="n schwindlig">
              {[71, 129].map((x) => <g key={x} transform={`translate(${x} 84)`}><Line className="schnecke" d={SWIRL} w={3.4} /></g>)}
              <Line d="M84 108Q89.3 102 94.6 108T105.2 108T116 108" w={3.8} />
            </g>
            <g className="n zaubern"><Eyes magic /><Mouth size={1.12} /></g>
            <g className="n platzt"><ellipse cx="71" cy="86" rx="9" ry="10.5" fill={INK} /><circle cx="68.5" cy="82.5" r="3.2" fill="#fff" /></g>
          </g>

          <g className="m schlaeft"><g className="blase">
            <circle cx="117" cy="117" r="14.5" fill="#dff3ff" opacity=".82" /><circle cx="117" cy="117" r="14.5" fill="none" stroke={INK} strokeWidth="2.6" />
            <Line d="M108.5 114Q109.5 108.5 114.5 107.5" color="#fff" w={3.4} /><circle cx="124" cy="123.5" r="1.9" fill="#fff" />
          </g></g>
          <Line className="n platzt knall" d="M117 98V89M130 104L137 97M135 117H145M130 130L137 137M104 130L98 137" color="#dff3ff" w={4} />
          <g className="n schwindlig sterne">
            {[0, 1, 2].map((index) => <path key={index} d={SPARK} fill={GOLD} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" style={{ animationDelay: `${index * -0.5}s` }} />)}
          </g>
        </g></g>

        <g className="vorn rechts">
          <g className="unten"><g className="takt"><Line d="M152 156L133 165" w={14} /><Line d="M152 156L133 165" w={7.6} color={ANT.leg} /><Paw x={129} y={166} /></g></g>
          <circle cx="152" cy="156" r="4.2" fill={ANT.dark} />
        </g>
        <g className="vorn links">
          <g className="unten"><g className="takt">
            <Line d="M69 158L39 148" w={14} /><Line d="M69 158L39 148" w={7.6} color={ANT.leg} />
            <g className="stab"><g className="takt"><g transform="translate(35 146) rotate(-19)"><Wand /></g></g></g>
            <Paw x={35} y={146} />
          </g></g>
          <circle cx="69" cy="158" r="4.2" fill={ANT.base} />
        </g>
        <g className="m schlaeft"><Paw x={70} y={210} /><g transform="translate(260 0) scale(-1 1)"><Paw x={128} y={210} /></g></g>
      </g>

      <Line className="n niesen spritzer" d="M84 134L76 149M100 138V155M116 134L124 149" color="#fff" w={4} />
      <g className="n musik noten" fill="#fff" stroke={INK} strokeWidth="2.6" strokeLinejoin="round">
        <path className="z1" d="M6 38L22 34V55A6 5 0 1 1 17.5 50.5V42L10.5 43.8V59A6 5 0 1 1 6 54.5Z" />
        <path className="z2" d="M194 40V58A6 5 0 1 1 189.5 53.5V30L201 36V42Z" />
      </g>
      <g className="m erinnert rufen">
        <Ink d="M196 8L210 11L203.5 41L197 40Z" fill={GOLD} /><Ink d="M199.5 46C203.5 46 206 48.6 205.6 52C205.2 55.4 202.6 57.6 199 57.2C195.8 56.8 193.6 54.4 194 51C194.4 48 196.6 46 199.5 46Z" fill={GOLD} />
      </g>
      <g className="m fertig funken"><Spark className="f2" x={208} y={96} size={1.1} /><Spark className="f3" x={100} y={-14} size={0.9} /></g>
      <g className="m schlaeft nachtlicht"><g transform="translate(14 206) rotate(-5)"><Wand /></g></g>
      <g className="m schlaeft zzz" transform="translate(5 6)">
        <Ink className="z1" d="M12 70H31V75L20.5 87H31.5V93.5H11V88.5L21.5 76.5H12Z" fill="#fff" w={2.8} />
        <Ink className="z2" d="M-1 44H13V48L5.5 56.5H13.5V61.5H-1.5V57.5L6 49H-1Z" fill="#fff" w={2.6} />
      </g>
      {now === "zaubern" && <Conjured />}
    </svg>
  );
}
