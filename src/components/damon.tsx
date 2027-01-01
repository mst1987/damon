"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import {
  GLASS, GLASS_DARK, GLASS_LIGHT, GLOW, GOLD, HORN, HORN_SHADE, HOT, INK, PLATE, RED, RED_DARK, RED_LIGHT, SCREEN, SKIN,
  SKIN_DARK, SKIN_LIGHT, SKIN_SIDE,
} from "@/components/kopf";
import { useActivity } from "@/components/laeuft";
import { TRICK_MS, type Trick } from "@/components/nummern";
import type { Mood } from "@/lib/plan";

const LABELS: Record<Mood, string> = {
  bereit: "Damon steht bereit",
  arbeitet: "Damon tippt",
  erinnert: "Damon ruft, etwas ist fällig",
  fertig: "Damon jubelt, alles ist geschafft",
  schlaeft: "Damon schläft",
};

const VIEWBOX = "-6 -10 232 246";
const PLUM = "#5b3164", PLUM_DARK = "#3c1c45";

const BODY = "M86 133H130C138.5 136.5 141.5 146 142 158L144 184C144.5 191.5 141 195 134 195H82C75 195 71.5 191.5 72 184L74 158C74.5 146 77.5 136.5 86 133Z";
const POCKET = "M94 165.5H122L131.5 185H84.5Z";
const CAP = "M72 44C78 10 112 -4 142 7C170 17 190 38 193 68C180 52 162 45 144 45Z";
const SPARK = "M0 -12C1.6 -3.4 3.4 -1.6 12 0C3.4 1.6 1.6 3.4 0 12C-1.6 3.4 -3.4 1.6 -12 0C-3.4 -1.6 -1.6 -3.4 0 -12Z";

/** Eine Fläche mit Kontur. */
function Ink({ d, fill, w = 3.2, ...rest }: { d: string; fill: string; w?: number } & React.SVGProps<SVGPathElement>) {
  return <path d={d} fill={fill} stroke={INK} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" {...rest} />;
}

/** Ein Strich, von Haus aus in Tusche. */
function Line({ d, color = INK, w = 2.2, ...rest }: { d: string; color?: string; w?: number } & React.SVGProps<SVGPathElement>) {
  return <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" {...rest} />;
}

/** Ein Schlauch mit Kontur: Ärmel, Schweif. */
function Tube({ d, color, w }: { d: string; color: string; w: number }) {
  return <><Line d={d} w={w + 6} /><Line d={d} w={w} color={color} /></>;
}

function Spark({ x, y, size = 1, color = "#fff", className }: { x: number; y: number; size?: number; color?: string; className?: string }) {
  return <g transform={`translate(${x} ${y}) scale(${size})`}><Ink className={className} d={SPARK} fill={color} w={2.6} /></g>;
}

/** Eine Schnecke für schwindlige Augen. */
const SWIRL = `M0 0${Array.from({ length: 34 }, (_, step) => {
  const angle = step * 0.48;
  return `L${(Math.cos(angle) * angle * 0.92).toFixed(1)} ${(Math.sin(angle) * angle * 0.92).toFixed(1)}`;
}).join("")}`;

/** Ein grosses Auge, wie es auf dem Schirm leuchtet. */
function Eye({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 82)`}>
      <ellipse rx="14" ry="18.5" fill={GLOW} />
      <ellipse cy="1.5" rx="10.2" ry="14.5" fill={HOT} />
      <path d="M-10.2 1.5A10.2 14.5 0 0 1 10.2 1.5Q0 -3 -10.2 1.5Z" fill="#b92c12" />
      <ellipse cy="1" rx="5" ry="8" fill={GLASS_DARK} />
      <ellipse cx="-4" cy="-6.5" rx="4.6" ry="5.6" fill="#fff" />
      <circle cx="4.6" cy="8.6" r="2.5" fill="#fff" />
    </g>
  );
}

/** Schräge Striche auf den Wangen. */
const Blush = ({ x }: { x: number }) => <Line d={`M${x} 106l3.4 -6M${x + 6} 106l3.4 -6M${x + 12} 106l3.4 -6`} color={HOT} w={2.6} />;

function Horn({ right = false }: { right?: boolean }) {
  const id = useId();
  return (
    <g transform={right ? "translate(214 0) scale(-1 1)" : undefined}>
      <clipPath id={id}><path d={HORN} /></clipPath>
      <path d={HORN} fill={RED} />
      <g clipPath={`url(#${id})`}>
        <path d={HORN_SHADE} fill={RED_DARK} />
      </g>
      <Ink d={HORN} fill="none" w={3.6} />
    </g>
  );
}

/** Faust oder offene Hand am Ende des linken Unterarms; rechts gespiegelt. */
function Hand({ open }: { open?: boolean }) {
  const palm = "M62 184.5C70 184.5 72.5 190 71.5 196C70.5 202 66 204 61 203.5C55 203 51.5 199.5 52 193.5C52.4 188 56 184.5 62 184.5Z";
  if (!open) {
    return (
      <>
        <Ink d={palm} fill={SKIN} w={3} />
        <path d="M54 197.5C57 202 65 203.5 70.3 198C69.5 202 66 204 61 203.5C57 203.2 54 201 54 197.5Z" fill={SKIN_DARK} transform="translate(0 -1.3)" />
        <Line d="M57.6 198.5v3.4M62.4 199.3v3.2" w={1.9} />
        <Ink d="M68.5 186C73 187 74.5 191.5 72 195C69.5 196 66.5 194 66 191Z" fill={SKIN} w={2.4} />
      </>
    );
  }
  const fingers = "M57 197L50.5 207M60.5 199L58 211.5M65 199L67 211M69 196.5L75 205.5M56 192L47.5 192";
  return (
    <>
      <Line d={fingers} w={12} />
      <Line d={fingers} w={6.4} color={SKIN} />
      <Ink d={palm} fill={SKIN} w={3} />
      <circle cx="62" cy="195" r="8.2" fill={SKIN} />
      <Line d="M57.5 191.5Q61.5 195 66.5 192.5" w={1.8} color={SKIN_DARK} />
    </>
  );
}

const SLEEVE = 12.5;

/** Auf der rechten Seite dasselbe im Spiegel. Gedreht wird innen, die Klassen gelten also für beide gleich. */
function Side({ side, children }: { side: "links" | "rechts"; children: React.ReactNode }) {
  const arm = <g className={`arm ${side}`}>{children}</g>;
  return side === "links" ? arm : <g transform="translate(216 0) scale(-1 1)">{arm}</g>;
}

/** Der Oberarm kommt hinter dem Pulli aus der Schulter … */
function UpperArm({ side }: { side: "links" | "rechts" }) {
  return (
    <Side side={side}>
      <Tube d="M82 147L68 170" color={RED} w={SLEEVE} />
      <Line d="M86.8 150L72.8 173" color={RED_DARK} w={3.4} />
    </Side>
  );
}

/** … und der Unterarm liegt davor. Beide drehen sich gemeinsam, weil sie dieselben Klassen tragen. */
function Forearm({ side }: { side: "links" | "rechts" }) {
  return (
    <Side side={side}>
      <g className="unterarm"><g className="takt">
        <g transform="translate(3 1.5)">
          {/* Beim Reden zeigt er mit dem Finger nach oben, zur Sprechblase. */}
          {side === "links" && <g className="n redet"><Line d="M58 198L56.500 213" w={12.4} /><Line d="M58 198L56.500 213" w={6.800} color={SKIN} /></g>}
          <g className="m erinnert">{side === "links" ? <Hand open /> : <Hand />}</g>
          <g className="m bereit arbeitet fertig schlaeft"><Hand /></g>
        </g>
        <Tube d="M68 170L66.2 182.5" color={RED} w={SLEEVE} />
        <Line d="M58.9 183.6Q65.4 188.4 73 185.6" w={8.4} /><Line d="M59.2 183.4Q65.4 188 72.6 185.4" w={3.8} color={RED_DARK} />
      </g></g>
      {/* Deckt die Naht am Ellbogen, damit der Ärmel ein Stück bleibt. */}
      <path d="M72.9 162L68 170" stroke={RED} strokeWidth={SLEEVE} />
      <circle cx="68" cy="170" r={SLEEVE / 2} fill={RED} />
      <Line d="M63.2 167.2Q66.4 168.4 67.8 172" w={1.9} />
    </Side>
  );
}

function Leg() {
  return (
    <>
      <Ink d="M80 187H105L103.5 209H81Z" fill={PLUM} />
      <path d="M97 189H103.4L102 207.4H95.5Z" fill={PLUM_DARK} />
      <Ink d="M84 203.5H102C105.5 203.5 107.5 206 107.5 209.5V217H71.5C70.5 210.5 75.5 207 84 203.5Z" fill="#fff" />
      <path d="M98 205H102C104.5 205 105.9 207 105.9 209.5V215.4H95C98 212.5 99 208.5 98 205Z" fill="#dcc8e2" />
      <path d="M73.2 215.4C73 212 74.8 209.8 78.5 208C81.5 209.5 82.8 212.5 82.4 215.4Z" fill={RED} />
      <Line d="M86.5 206.5L91.5 211M91.5 204.8L96.5 209.3" w={2} />
      <Ink d="M71 216.5H108V219.5Q108 224 103.5 224H75.5Q71 224 71 219.5Z" fill={SKIN_LIGHT} />
    </>
  );
}

const Sole = ({ x }: { x: number }) => (
  <g transform={`translate(${x} 0)`}>
    <Ink d="M91 198C100 198 107 204 107 212S100 225 91 225S75 220 75 212S82 198 91 198Z" fill="#fff" />
    <path d="M91 201.8C98 201.8 103.4 206 103.4 212S98 221.6 91 221.6S78.6 218 78.6 212S84 201.8 91 201.8Z" fill="#dcc8e2" />
    <Line d="M85.5 207.5H96.5M83.5 212H98.5M85.5 216.5H96.5" w={2} />
  </g>
);

type Life = typeof import("@/figur3d/leben");
type Wish = Parameters<Life["want"]>[0];
/** Der Körper aus `figur3d/`. Er wird erst geladen, wenn Damon zu sehen ist, und dann behalten. */
let life: Life | null = null;
const useSoon = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Gibt Damon einen Körper, sobald er geladen ist. Bis dahin, ohne WebGL und für
 * alle, die weniger Bewegung wollen, bleibt es bei der Zeichnung.
 */
function useBody(place: React.RefObject<HTMLElement | null>, { mood, trick, round, lasts, facing }: Wish): boolean {
  const [solid, setSolid] = useState(() => life?.isAwake() ?? false);
  useSoon(() => {
    life?.want({ mood, trick, round, lasts, facing });
  }, [mood, trick, round, lasts, facing]);
  const wish = useRef<Wish>(undefined);
  useSoon(() => {
    wish.current = { mood, trick, round, lasts, facing };
  });

  useSoon(() => {
    const spot = place.current;
    if (!spot || matchMedia("(prefers-reduced-motion: reduce)").matches) return setSolid(false);
    let leave: (() => void) | null = null, gone = false;
    const enter = (loaded: Life) => {
      life = loaded;
      if (gone) return;
      loaded.want(wish.current!);
      leave = loaded.enter(spot);
      setSolid(leave !== null);
    };
    const lost = () => setSolid(false), found = () => setSolid(true);
    spot.addEventListener("damon-weg", lost);
    spot.addEventListener("damon-da", found);
    if (life) enter(life);
    else void import("@/figur3d/leben").then(enter, () => undefined);
    return () => {
      gone = true;
      leave?.();
      spot.removeEventListener("damon-weg", lost);
      spot.removeEventListener("damon-da", found);
    };
  }, [place]);
  return solid;
}

/**
 * Damon als Figur: Terminalkopf mit Hörnern, Kapuzenpulli, Turnschuhe, ein
 * Schweif in zwei Gliedern. Sein Gesicht im Ruhezustand ist das Zeichen der App:
 * `>` zwinkert, der Cursor ist das offene Auge.
 *
 * Hier steht die Zeichnung. Kann das Gerät es, tritt an ihre Stelle der Körper
 * aus `figur3d/` (`plastisch`); Ausrufezeichen, Noten und Strahlen bleiben gezeichnet.
 *
 * Alle Stimmungen stecken in einer Zeichnung. Die Klasse aussen sagt, welche
 * Gesichter und Beigaben zu sehen sind (`.m`) und wie Arme, Kopf und Schweif
 * stehen; Haltung und Bewegung liegen in `figur.css`. Eine Nummer (`trick`) legt
 * sich darüber und bringt ihre eigenen Teile mit (`.n`).
 */
export function Damon({ mood, trick = null, round = 0, facing = -1 }: {
  mood: Mood;
  trick?: Trick | null;
  /** Eine neue Runde startet die Bewegung von vorn, auch wenn es dieselbe ist. */
  round?: number;
  /** Wohin er sich wendet: -1 nach links, 1 nach rechts. */
  facing?: -1 | 1;
}) {
  const activity = useActivity();
  const shown = activity ?? mood, playing = activity ? null : trick;
  const id = useId();
  const at = (name: string) => `${id}${name}`;
  const clip = (name: string) => `url(#${at(name)})`;
  const place = useRef<HTMLSpanElement>(null);
  const solid = useBody(place, { mood: shown, trick: playing, round, lasts: playing ? TRICK_MS[playing] / 1000 : 1, facing });
  return (
    <span className={`damon ${shown}${playing ? ` ${playing}` : ""}${solid ? " plastisch" : ""}`} role="img" aria-label={LABELS[shown]}>
      <svg className="kranz" viewBox={VIEWBOX} aria-hidden="true">
        <g className="m fertig strahlen">
          {Array.from({ length: 16 }, (_, index) => (
            <path key={index} d={index % 2 ? "M-3.4 -152L3.4 -152L0 -112Z" : "M-5 -166L5 -166L0 -108Z"} fill={index % 2 ? "#fff" : GOLD} transform={`translate(108 108) rotate(${index * 22.5 + 8})`} />
          ))}
        </g>
      </svg>
      <span ref={place} className="leib" />
      <svg key={round} viewBox={VIEWBOX} aria-hidden="true">
        <clipPath id={at("s")}><path d={SCREEN} /></clipPath>
        <clipPath id={at("p")}><path d={PLATE} /></clipPath>
        <clipPath id={at("b")}><path d={BODY} /></clipPath>
        <clipPath id={at("m")}><path d={CAP} /></clipPath>

        <g className="gezeichnet">
          <ellipse className="schatten" cx="108" cy="223" rx="58" ry="6.5" fill="#1a0a1e" opacity=".34" />
          <g className="all">
            <g className="schweif"><g className="takt">
              <Tube d="M134 187C156 199 175 189 174.5 166" color={RED} w={6.6} />
              <g className="schweif2"><g className="takt">
                <Tube d="M174.5 166C174 152 180 142 191 139" color={RED} w={6} />
                <g transform="translate(190 140) rotate(26)">
                  <Ink d="M0 5C-3 -3 -17 -1 -18 -13C-18 -23 -6 -26 0 -42C6 -26 18 -23 18 -13C17 -1 3 -3 0 5Z" fill={RED} />
                  <path d="M2 -35C5.5 -25 16 -22 16.2 -13C15.5 -3.5 6 -4 1.5 0.5C7 -9 7 -22 2 -35Z" fill={RED_DARK} />
                  <Line d="M-12.5 -12C-12 -17.5 -7.5 -19.5 -4.5 -25" color={RED_LIGHT} w={2.8} />
                </g>
              </g></g>
              <circle cx="174.5" cy="166" r="3.4" fill={RED} />
            </g></g>

            <g className="beine">
              <g className="bein"><Leg /></g>
              <g transform="translate(216 0) scale(-1 1)"><g className="bein b"><Leg /></g></g>
            </g>

            <UpperArm side="links" /><UpperArm side="rechts" />

            <g className="rumpf"><g className="takt">
              <path d={BODY} fill={RED} />
              <g clipPath={clip("b")}>
                <path d="M131 136C135.5 150 136.5 172 131.5 197H150V136Z" fill={RED_DARK} />
                <path d="M66 184.5H150V196H66Z" fill={RED_DARK} />
                <Line d="M67 184.5H149" />
                <Line d="M80 188.5v5M87 189v5M94 189v5M101 189v5M108 189v5M115 189v5M122 189v5M129 189v5M136 188.5v5" w={1.7} />
                <Line d="M94 165.5L85.5 183M122 165.5L130.5 183M94 165.5H122" w={2.4} />
              </g>
              <Ink d={BODY} fill="none" w={3.6} />
              <Ink d="M68 137C67 148.5 86 156.5 108 156.5S149 148.5 148 137L140 130H76Z" fill={RED} w={3.4} />
              <path d="M71 135C71 143.5 89 149.5 108 149.5S145 143.5 145 135Z" fill={RED_DARK} />
              <Line d="M99.5 157V170M117 157V167" w={6} /><Line d="M99.5 157V170M117 157V167" w={2.4} color={SKIN_LIGHT} />
              <Line d="M99.5 169.5v2.6M117 166.5v2.6" w={5.4} /><Line d="M99.5 170v1.6M117 167v1.6" w={1.8} color={GOLD} />
            </g></g>

            <g className="kopf"><g className="takt">
              <Horn /><Horn right />
              <path d={PLATE} transform="translate(8 3.5)" fill={SKIN_SIDE} stroke={INK} strokeWidth="3.8" strokeLinejoin="round" />
              <path d={PLATE} fill={SKIN_DARK} />
              <g clipPath={clip("p")}><path d={PLATE} fill={SKIN} transform="translate(-4.5 -6)" /></g>
              <Line d="M52.5 72C53.6 57 60 49.5 74 47.8" color="#fff" w={4} /><Line d="M83 46.7L92 46" color="#fff" w={4} />
              <Ink d={PLATE} fill="none" w={3.8} />

              <path d={SCREEN} fill={GLASS_DARK} />
              <g clipPath={clip("s")}>
                <path d={SCREEN} fill={GLASS} transform="translate(3.5 5)" />
                <path d="M118 44H141L97 128H74ZM148 44H154L110 128H104Z" fill={GLASS_LIGHT} opacity=".55" />
                <rect className="standby" x="50" y="44" width="112" height="84" fill="#150619" />

                <g className="gesicht">
                  <g className="m bereit">
                    <Line d="M78 71L96 85L78 99" color={GLOW} w={9.5} />
                    <g className="cursor">
                      <rect x="119" y="64" width="20" height="36" rx="4.5" fill={HOT} />
                      <path d="M119 68.5Q119 64 123.5 64H134.5Q139 64 139 68.5V74Q129 70.5 119 74Z" fill="#c22f13" />
                      <rect x="122" y="67.5" width="7" height="11" rx="3" fill="#fff" /><rect x="132" y="91" width="4" height="4.6" rx="1.8" fill="#fff" />
                    </g>
                    <Line className="braue" d="M116.5 58.5Q129 51.5 142.5 58" color={GLOW} w={4.6} />
                    <g className="mund"><Line d="M96 107Q106 114.5 118.5 106" color={GLOW} w={4.4} /><path d="M109.5 111L113 118L117 107.5Z" fill="#fff" /></g>
                  </g>
                  <g className="n redet"><g className="plappern">
                    <path d="M94 103.5H119C121.5 103.5 122 105 121.5 107.5C119.5 116.5 114 121 106.5 121S93.500 116.5 91.5 107.5C91 105 91.5 103.5 94 103.5Z" fill="#a8260f" stroke={GLOW} strokeWidth="2.4" />
                    <path d="M97 117Q106.500 109 116 117Q112 121 106.500 121T97 117Z" fill="#ff9d87" /><path d="M111 104.500H117.500L114.400 111Z" fill="#fff" />
                  </g></g>

                  <g className="m arbeitet">
                    <Line d="M66 65L96 71M144 65L114 71" color={GLOW} w={4.8} />
                    <clipPath id={at("l")}><rect x="66" y="76" width="33" height="24" rx="6" /><rect x="111" y="76" width="33" height="24" rx="6" /></clipPath>
                    <g clipPath={clip("l")}>
                      <rect x="60" y="74" width="90" height="28" fill={GLOW} />
                      <g className="zeilen">
                        {[0, 1, 2, 3, 4, 5, 6, 7].map((row) => (
                          <Line key={row} d={`M71 ${80 + row * 6}h${[14, 21, 9, 18][row % 4]}M116 ${80 + row * 6}h${[20, 10, 17, 13][row % 4]}`} color={row % 3 ? "#e8b493" : HOT} w={2.6} />
                        ))}
                      </g>
                      <path className="blitz" d="M60 104L78 72H88L70 104Z" fill="#fff" />
                    </g>
                    <Line d="M72 76H93Q99 76 99 82V94Q99 100 93 100H72Q66 100 66 94V82Q66 76 72 76ZM117 76H138Q144 76 144 82V94Q144 100 138 100H117Q111 100 111 94V82Q111 76 117 76ZM99 85Q105 81.5 111 85" color="#fff" w={3} />
                    <Line d="M97 111Q101 107.5 105 111T113 111" color={GLOW} w={3.8} />
                  </g>

                  <g className="m erinnert">
                    <Eye x={81} /><Eye x={129} />
                    <Line d="M66 60Q78 52 92 57M144 60Q132 52 118 57" color={GLOW} w={4.8} />
                    <path d="M94.5 103.5H115.5C117.5 103.5 118 105 117.5 107C115.5 116 111.5 120.5 105 120.5S94.5 116 92.5 107C92 105 92.5 103.5 94.5 103.5Z" fill="#a8260f" />
                    <path d="M97.5 116.5Q105 109.5 112.5 116.5Q109.5 120.5 105 120.5T97.5 116.5Z" fill="#ff9d87" />
                    <path d="M110 103.5H116.5L113.4 110Z" fill="#fff" />
                  </g>

                  <g className="m fertig">
                    <Line d="M69 68L88 80L69 92M141 68L122 80L141 92" color={GLOW} w={8.4} />
                    <path d="M88 96.5H122C124.5 96.5 125 98 124.5 100.5C122 113.5 115.5 120 105 120S88 113.5 85.5 100.5C85 98 85.5 96.5 88 96.5Z" fill="#a8260f" />
                    <path d="M92.5 114Q105 103.5 117.5 114Q112.5 120 105 120T92.5 114Z" fill="#ff9d87" />
                    <path d="M90 96.5H98L94 104.5ZM112 96.5H120L116 104.5Z" fill="#fff" />
                    <Blush x={62} /><Blush x={133} />
                  </g>

                  <g className="m schlaeft">
                    <Line d="M68 84Q80 95 92 84M118 84Q130 95 142 84" color="#e3b9c4" w={5} />
                    <Line d="M72.5 90L69.5 94.5M80 92.5V97.5M137.5 90L140.5 94.5M130 92.5V97.5" color="#e3b9c4" w={3} />
                    <ellipse className="atem" cx="105" cy="107" rx="5.5" ry="4.2" fill="#8f2a1a" />
                  </g>

                  <g className="n gaehnen">
                    <Line d="M69 80Q81 89 94 82M141 80Q129 89 116 82" color={GLOW} w={5} />
                    <path className="traene" d="M66 86C69 91 70.5 93 70.5 95.4A4.5 4.5 0 0 1 61.5 95.4C61.5 93 63 91 66 86Z" fill="#c9ecff" />
                    <g className="maul">
                      <path d="M105 88C117 88 123 96 123 104S116 120 105 120S87 112 87 104S93 88 105 88Z" fill="#a8260f" />
                      <path d="M92 113Q105 103 118 113Q113 120 105 120T92 113Z" fill="#ff9d87" /><path d="M96 90H104L100 98Z" fill="#fff" />
                    </g>
                  </g>
                  <g className="n kaugummi">
                    <g className="staunt"><Eye x={81} /><Eye x={129} /></g>
                    <ellipse className="kauen" cx="105" cy="111" rx="8" ry="4.6" fill="#a8260f" stroke={GLOW} strokeWidth="2.6" />
                  </g>
                  <g className="n musik tanzen">
                    <Line d="M69 86Q81 70 93 86M117 86Q129 70 141 86" color={GLOW} w={7.4} />
                    <Line d="M93 102Q105 113 117 102" color={GLOW} w={4.8} /><Blush x={59} /><Blush x={136} />
                  </g>
                  <g className="n niesen">
                    <Line d="M69 71L88 82L69 93M141 71L122 82L141 93" color={GLOW} w={7.8} />
                    <Line d="M91 108Q98 101.5 105 108T119 108" color={GLOW} w={4.6} />
                  </g>
                  <g className="n schwindlig">
                    {[80, 130].map((x) => <g key={x} transform={`translate(${x} 83)`}><Line className="schnecke" d={SWIRL} color={GLOW} w={3.4} /></g>)}
                    <Line d="M88 110Q93.7 104 99.3 110T110.6 110T122 110" color={GLOW} w={4.4} />
                  </g>
                  <g className="n schoner">
                    <rect x="50" y="44" width="112" height="84" fill="#150619" />
                    <g className="quer"><g className="hoch">
                      <Line d="M60 58L69 65.5L60 73" color="currentColor" w={5} /><rect x="75" y="57" width="10" height="17" rx="2.4" fill="currentColor" />
                    </g></g>
                  </g>
                  <g className="n platzt">
                    <ellipse cx="80" cy="86" rx="9" ry="11" fill={GLOW} /><circle cx="80" cy="87" r="4.6" fill={GLASS_DARK} />
                  </g>
                </g>
              </g>
              <Ink d={SCREEN} fill="none" w={3.4} />
              <Line d="M64 128.4H70M75 129H81M86 129.4H92" w={2.4} />
              <circle className="led" cx="145" cy="127.6" r="2.6" fill={HOT} stroke={INK} strokeWidth="1.6" />

              <g className="m schlaeft">
                <path d={CAP} fill="#a08ce6" />
                <g clipPath={clip("m")}>
                  <path d="M118 -4C150 4 186 30 196 70L146 50C146 32 134 13 118 -4Z" fill="#7a63c8" />
                  <Line d="M104 -2C120 10 130 26 132.5 46M146 4C162 18 174 36 179 56" color="#fff" w={6} opacity=".5" />
                  <Line d="M83 34C90 18.5 102 10 116 8.5" color="#e0d6ff" w={3.4} />
                </g>
                <Ink d={CAP} fill="none" w={3.6} />
                <Ink d="M71 37.5H143Q150.5 37.5 150.5 44.5T143 51.5H71Q63.5 51.5 63.5 44.5T71 37.5Z" fill="#fff" w={3.4} />
                <Line d="M74 47.4H141" color="#cbb9e6" w={3} />
                <Ink d="M193 60C200 60 204 65 203.6 71C203 77.5 198.5 81 193 81S182.6 77 182.4 71C182.2 64.5 186.5 60 193 60Z" fill="#fff" w={3.4} />
                <path d="M185.5 75Q193 80.5 200.8 74.5Q198.5 79.2 193 79.2T185.5 75Z" fill="#cbb9e6" />
                <g className="blase">
                  <circle cx="122" cy="117" r="14.5" fill="#dff3ff" opacity=".82" /><circle cx="122" cy="117" r="14.5" fill="none" stroke={INK} strokeWidth="2.6" />
                  <Line d="M113.5 114Q114.5 108.5 119.5 107.5" color="#fff" w={3.4} /><circle cx="129" cy="123.5" r="1.9" fill="#fff" />
                </g>
              </g>
              <g className="n musik">
                <Line d="M41 82C36 32 70 28 107 28S178 32 173 82" w={12.4} /><Line d="M41 82C36 32 70 28 107 28S178 32 173 82" color="#a08ce6" w={6} />
                <Ink d="M38 66H46C49 66 51 68 51 71V101C51 104 49 106 46 106H38C31.5 106 29 97 29 86S31.5 66 38 66Z" fill="#7a63c8" />
                <Ink d="M177 66H169C166 66 164 68 164 71V101C164 104 166 106 169 106H177C183.5 106 186 97 186 86S183.5 66 177 66Z" fill="#7a63c8" />
                <Line d="M35 76C33.5 82 33.5 89 35 95M180 76C181.5 82 181.5 89 180 95" color="#e0d6ff" w={2.6} />
              </g>
              <g className="n kaugummi">
                <g className="gummi">
                  <circle cx="105" cy="130" r="23" fill="#ff9ec4" stroke={INK} strokeWidth="3.2" />
                  <path d="M124 121A23 23 0 0 1 90 147.500A25 25 0 0 0 124 121Z" fill="#e8709f" /><Line d="M91 126Q93 117 101.5 114" color="#fff" w={4} />
                </g>
              </g>
              <g className="n schwindlig sterne">
                {[0, 1, 2].map((index) => <path key={index} d={SPARK} fill={GOLD} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" style={{ animationDelay: `${index * -0.5}s` }} />)}
              </g>
            </g></g>

            <g className="m arbeitet tastatur">
              <Ink d="M71 170H145C147.5 170 149 171 149.8 173.4L156.5 192.5C157.6 196 156 198.5 152.5 198.5H63.5C60 198.5 58.4 196 59.5 192.5L66.2 173.4C67 171 68.5 170 71 170Z" fill="#dcefff" w={3.2} />
              <path d="M60.5 193.5H155.5C156 196 154.8 197 152.5 197H63.5C61.2 197 60 196 60.5 193.5Z" fill="#9dbfe4" />
              <Line d="M75 176.5h4M84 176.5h4M93 176.5h4M102 176.5h4M111 176.5h4M120 176.5h4M129 176.5h4M138 176.5h4M72.5 183h4M82 183h4M91.5 183h4M101 183h4M110.5 183h4M120 183h4M129.5 183h4M139 183h4M71 189.5h7M86 189.5h44M138 189.5h7" color="#6f97c9" w={4} />
              <Line className="d1" d="M93 176.5h4" color={HOT} w={4} /><Line className="d2" d="M129.5 183h4" color={HOT} w={4} /><Line className="d3" d="M82 183h4" color={HOT} w={4} />
            </g>

            <Forearm side="links" /><Forearm side="rechts" />
            {/* Die Bauchtasche noch einmal obenauf: Darin stecken die Hände. */}
            <g className="tasche"><path d={POCKET} fill={RED} /><Line d="M94 165.5L84.5 185M122 165.5L131.5 185M94 165.5H122" w={2.4} /><Line d="M84.5 184.6H131.5" /></g>

            <g className="m schlaeft"><Sole x={-6} /><Sole x={40} /></g>
          </g>

          <g className="n jojo">
            <Line className="faden" d="M44 176V214" w={1.8} /><Line className="faden" d="M44 176V214" w={0.9} color="#fff" />
            <g className="scheibe">
              <circle cx="44" cy="182" r="10" fill="#5b9bf0" stroke={INK} strokeWidth="3" /><path d="M52.5 178A9 9 0 0 1 37 188.500A11 11 0 0 0 52.5 178Z" fill="#3a74c4" /><circle cx="44" cy="182" r="3" fill="#fff" />
            </g>
          </g>
        </g>

        <g className="n kaugummi"><Line className="knall" d="M105 100V88M127 108L136 99M135 130H148M127 152L136 161M83 108L74 99M75 130H62M83 152L74 161" color="#ff9ec4" w={5} /></g>
        <Line className="n platzt knall" d="M122 98V89M135 104L142 97M140 117H150M135 130L142 137M109 130L103 137" color="#dff3ff" w={4} />
        <Ink className="m arbeitet tropfen" d="M174 52C179 60 181.5 64 181.5 68.5A7.5 7.5 0 0 1 166.5 68.5C166.5 64 169 60 174 52Z" fill="#c9ecff" w={2.8} />
        <g className="n klopfen" transform={facing === 1 ? "translate(216 0) scale(-1 1)" : undefined}>
          <Line className="poch" d="M44 96L35 87M38 112L25 110M40 130L29 137M60 88L57 76M78 90L84 79" color="#fff" w={4} />
        </g>
        <g className="n musik noten" fill="#fff" stroke={INK} strokeWidth="2.6" strokeLinejoin="round">
          <path className="z1" d="M14 58L30 54V75A6 5 0 1 1 25.5 70.500V62L18.5 63.800V79A6 5 0 1 1 14 74.500Z" />
          <path className="z2" d="M198 40V58A6 5 0 1 1 193.5 53.500V30L205 36V42Z" />
        </g>
        <Line className="n niesen spritzer" d="M36 118L18 122M40 130L26 142M52 140L46 156M34 104L20 100M66 146L66 160" color="#fff" w={4} />
        <g className="m bereit"><Spark className="kira" x={33} y={72} size={0.9} /></g>
        <g className="m erinnert rufen">
          <Ink d="M196 8L210 11L203.5 41L197 40Z" fill={GOLD} /><Ink d="M199.5 46C203.5 46 206 48.6 205.6 52C205.2 55.4 202.6 57.6 199 57.2C195.8 56.8 193.6 54.4 194 51C194.4 48 196.6 46 199.5 46Z" fill={GOLD} />
          <path d="M22 84L30 92L10 97ZM17 106L27 110L9 118Z" fill={GOLD} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
        </g>
        <g className="m arbeitet klack">
          <Line d="M38 168H22M42 178H18M38 188H26M180 168H196M176 178H200M180 188H192" color="#fff" w={3} />
        </g>
        <g className="m fertig funken">
          <Spark className="f1" x={22} y={70} size={1.35} color={GOLD} /><Spark className="f2" x={205} y={92} size={1.1} /><Spark className="f3" x={108} y={-4} size={0.9} />
        </g>
        <g className="m schlaeft zzz">
          <Ink className="z1" d="M12 70H31V75L20.5 87H31.5V93.5H11V88.5L21.5 76.5H12Z" fill="#fff" w={2.8} />
          <Ink className="z2" d="M-1 44H13V48L5.5 56.5H13.5V61.5H-1.5V57.5L6 49H-1Z" fill="#fff" w={2.6} />
        </g>
      </svg>
    </span>
  );
}
