import { POST } from "@/wohnung/moebel-post";
import { PROJEKTE } from "@/wohnung/moebel-projekte";
import type { RoomName } from "@/wohnung/vertrag";

/**
 * Was Damon von sich aus tut. Er bleibt lange bei einer Sache: Er malt sein
 * Bild fertig, liest dann im Sessel, schläft auf dem Sofa ein oder liest
 * Zeitung, und irgendwann spannt er eine neue Leinwand auf. Reine Regeln, der
 * Zufall wird hineingegeben.
 */
export type SpotName =
  | "platz" | "fenster" | "sofa" | "zeitung" | "nickerchen" | "sessel" | "staffelei" | "pflanze"
  | "fernseher" | "kuehlschrank" | "herd" | "tisch" | "tafel" | "kaffee" | "sack" | "anpfiff" | "regal" | "matte";
export type Plan = { spot: SpotName; /** So viele Sekunden bleibt er dabei. */ seconds: number };
type Situation = {
  room: RoomName; hour: number;
  /** Ist das Bild auf der Staffelei fertig? */
  painted: boolean;
  /** Spielt gerade der Lieblingsverein, oder geht es gleich los? */
  match?: boolean;
  /** Was er zuletzt getan hat, das Neueste zuerst. */
  before: readonly SpotName[];
  random: () => number;
};

const MINUTE = 60;
/** Mindestens und höchstens so viele Minuten, und wie gern er es tut. */
export type Wish = readonly [spot: SpotName, from: number, to: number, weight: number];

const isNight = (hour: number) => hour >= 22.5 || hour < 6.5;
const near = (hour: number, ...times: number[]) => times.some((time) => Math.abs(hour - time) < 1.5);

function wishes({ room, hour, painted, match, before }: Situation): readonly Wish[] {
  switch (room) {
    case "heute":
      if (isNight(hour)) return [["nickerchen", 30, 60, 1]];
      // Ein angefangenes Bild malt er weiter. Zwischendurch gießt er die Pflanze oder schaut hinaus.
      if (!painted) return before[0] === "staffelei" ? [["fenster", 0.4, 0.8, 1], ["pflanze", 0.4, 0.6, 1]] : [["staffelei", 5, 9, 1]];
      // Ist es fertig, ruht er sich aus. Danach fängt er ein neues an.
      if (before.slice(0, 2).some((spot) => spot === "sessel" || spot === "nickerchen" || spot === "zeitung" || spot === "fernseher")) return [["staffelei", 5, 9, 3], ["pflanze", 0.4, 0.6, 1]];
      return [["sessel", 6, 12, 3], ["nickerchen", 5, 10, hour > 12 && hour < 17 ? 3 : 1], ["zeitung", 5, 9, hour < 12 ? 4 : 2], ...(hour >= 18 ? [["fernseher", 12, 22, 4] as const] : [])];
    case "kueche":
      return [["herd", 3, 6, near(hour, 12.5, 18.5) ? 5 : 1], ["tisch", 4, 8, near(hour, 8, 15.5) ? 4 : 2], ["platz", 0.3, 0.8, 1]];
    case "post": return POST.wishes;
    case "projekte": return PROJEKTE.wishes;
    case "arbeit":
      return [["platz", 6, 15, 5], ["kaffee", 1.5, 3, 1], ["tafel", 0.5, 1, 1]];
    case "gaming":
      if (match) return [["anpfiff", 20, 30, 1]];
      // Beim Spielen bleibt er lange: Darunter lohnt sich keine Partie.
      return [["platz", 18, 35, 6], ["sack", 15, 28, 4], ["regal", 0.5, 1, 1], ["matte", 1, 2, hour < 12 ? 2 : 0.6]];
  }
}

/** Was er als Nächstes tut. Dasselbe zweimal hintereinander kommt nur, wenn es nichts anderes gibt. */
export function nextPlan(situation: Situation): Plan {
  const { before, random } = situation, all = wishes(situation), fresh = all.filter(([spot]) => spot !== before[0]), list = fresh.length > 0 ? fresh : all;
  let ticket = random() * list.reduce((sum, [, , , weight]) => sum + weight, 0);
  const [spot, from, to] = list.find(([, , , weight]) => (ticket -= weight) < 0) ?? list[list.length - 1];
  return { spot, seconds: (from + (to - from) * random()) * MINUTE };
}
/** Spannt er eine neue Leinwand auf, wenn er an die Staffelei geht? */
export const startsNew = (plan: Plan, painted: boolean) => plan.spot === "staffelei" && painted;

/** Was er tut, wenn man hereinkommt: Er ist schon mitten in etwas. */
export function planOnEntry(situation: Omit<Situation, "before">): Plan {
  const { room, hour, painted, random } = situation;
  if (room === "heute" && !isNight(hour)) return painted ? { spot: random() < 0.6 ? "sessel" : "zeitung", seconds: (4 + 5 * random()) * MINUTE } : { spot: "staffelei", seconds: (5 + 4 * random()) * MINUTE };
  return nextPlan({ ...situation, before: [] });
}
