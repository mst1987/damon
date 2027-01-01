import { clamp, ease, type V3 } from "@/figur3d/mathe";
import { leafing } from "@/figur3d/taetigkeit";
import { chance } from "@/wohnung/pinsel";

/**
 * Wie sich Zeitungspapier biegt. Ein Blatt hängt am Falz: Dort hat es einen
 * Winkel, bis zum Rand biegt es sich weiter, und oben kippt es nach vorn, weil
 * es niemand hält. Alles hier ist rein. Die Fläche selbst rechnet der
 * Schattierer in `welt.ts` mit derselben Formel wie `onLeaf`; hochgeladen wird
 * dafür nichts, es sind nur ein paar Zahlen je Blatt.
 */
export type Bend = {
  /** Winkel am Falz, im Bogenmass: 0 liegt flach, im Plus kommt das Blatt auf uns zu, bei Pi liegt es auf der anderen Seite. */
  fold: number;
  /** So weit dreht es sich bis zum Rand weiter. */
  bow: number;
  /** So weit kippt der Falz oben nach vorn, zu uns. Er gehört allen Blättern, darum gehen sie dort nie durcheinander. */
  hang: number;
  /** So weit kippt der Rand oben dazu, dorthin, wohin das Blatt schaut. */
  limp: number;
  /** So weit ist der Rand hinaufgezogen; im Minus hängt er durch. */
  rise?: number;
};
export type Leaf = Bend & {
  /** Rechts (1) oder links (-1) vom Falz. */
  side: 1 | -1; /** Der Ausschnitt des Bildes, von links nach rechts. */ part: readonly [number, number];
  /** So weit liegt es vor dem Falz, und so viel grösser ist es an jedem Rand. Mit `ink` ist es die Tusche dahinter. */
  off: number; grow: number; ink?: boolean;
};
/** So breit ist eine Seite, so hoch das Blatt. */
export const PAGE = { wide: 46, high: 60 };
/** Bis hier herauf halten es die Hände gerade, darüber kippt es. */
export const CREASE = 0.42;

/** Sinus durch Winkel, auch bei null. */
const soft = (a: number) => (Math.abs(a) < 1e-3 ? 1 : Math.sin(a) / a);
/** Ein Punkt auf dem Blatt: `u` vom Falz (0) zum Rand (1), `v` von unten (0) nach oben (1), vom unteren Ende des Falzes aus. Dazu, wohin es dort schaut. Das Papier wird dabei weder länger noch kürzer. */
export function onLeaf({ fold, bow, hang, limp, rise = 0 }: Bend, side: 1 | -1, u: number, v: number): { at: V3; facing: V3 } {
  const r = PAGE.wide * u * soft((bow * u) / 2), mid = fold + (bow * u) / 2, angle = fold + bow * u, out: V3 = [-Math.sin(angle) * side, 0, Math.cos(angle)];
  const free = Math.max(0, v - CREASE), h = (hang * free) / (1 - CREASE), l = (limp * u * u * free) / (1 - CREASE), tips = h * Math.cos(angle) + l, far = PAGE.high * free * soft(tips / 2), own = Math.sin(l / 2), x = own * out[0], z = Math.sin(h / 2) + own * out[2];
  return {
    at: [side * r * Math.cos(mid) + far * x, PAGE.high * Math.min(v, CREASE) + far * Math.sqrt(1 - x * x - z * z) + rise * u * u, r * Math.sin(mid) + far * z],
    facing: [Math.cos(tips) * out[0], -Math.sin(tips), Math.cos(tips) * out[2]],
  };
}
/** Wo der Rand ist, wenn er gehalten wird: so weit neben dem Falz und so weit davor. */
export const edgeOf = (bend: Bend): { out: number; ahead: number } => { const { at } = onLeaf(bend, 1, 1, 0); return { out: at[0], ahead: at[2] }; };
export const mixBend = (a: Bend, b: Bend, t: number): Bend => ({ fold: a.fold + (b.fold - a.fold) * t, bow: a.bow + (b.bow - a.bow) * t, hang: a.hang + (b.hang - a.hang) * t, limp: a.limp + (b.limp - a.limp) * t });
/** Dasselbe Blatt, von der anderen Seite des Falzes aus gesehen: seine Rückseite. */
export const backOf = ({ fold, bow, hang, limp, rise }: Bend): Bend => ({ fold: Math.PI - fold, bow: -bow, hang, limp: -limp, rise });

/** Aufgeschlagen zu ihm hin, wie ein Buch: Der Falz ist am weitesten von ihm weg und zeigt zu uns, die Seiten kommen ihm entgegen und werden nach aussen flacher. Dort halten sie die Hände. */
export const OPEN: Bend = { fold: -0.56, bow: 0.44, hang: 0.13, limp: 0.24 };
/** Zusammengeklappt, so wie sie neben ihm liegt: Die Titelseite bleibt oben, die linke Seite klappt innen dahinter. */
export const SHUT = { left: { fold: -3.1, bow: -0.03, hang: 0, limp: 0 }, right: { fold: 0.02, bow: -0.04, hang: 0, limp: 0 } } as const satisfies Record<string, Bend>;

/** Vom Umblättern, `t` läuft von 0 bis 1: dann ist das Blatt unterwegs. Vorher greift die Hand nach seiner Ecke, nachher geht sie an den Rand zurück. */
export const FLIES = { from: 0.14, to: 0.78 };
/**
 * Er blättert innen um, auf seiner Seite: Die Hand zieht den Rand zu sich und
 * hinüber, das Blatt rollt sich dabei, dann geht es am Falz mit und legt sich
 * links wieder glatt hin. Es bleibt immer zwischen ihm und den äusseren Seiten;
 * wir sehen davon nur, was über die Oberkante schaut. Gibt zurück, wie es gebogen
 * ist, oder null, wenn keines unterwegs ist.
 */
export function flying(t: number, right: Bend, left: Bend): Bend | null {
  if (t <= FLIES.from || t >= FLIES.to) return null;
  const s = (t - FLIES.from) / (FLIES.to - FLIES.from), base = ease(s, 0.3, 0.95), rolls = ease(s, 0, 0.5) * (1 - ease(s, 0.46, 0.88)), mix = (from: number, to: number) => from + (to - from) * base;
  return { fold: mix(right.fold, -Math.PI - left.fold), bow: mix(right.bow, -left.bow) - 3.6 * rolls, hang: right.hang, limp: mix(right.limp, -left.limp) + 0.25 * rolls, rise: -5 * ease(s, 0, 0.3) * (1 - ease(s, 0.66, 1)) };
}
/** So fest hält die Hand dabei die Ecke: Erst geht sie hin, dann mit, dann lässt sie los. */
export const guides = (t: number) => ease(t, 0.02, FLIES.from) * (1 - ease(t, 0.5, 0.68));

/** Eine Feder, die nachschwingt, bis sie am Ziel ist. `stiff` sagt, wie schnell, `damp` unter 1, wie lange. */
export type Swing = { at: number; v: number };
export function swing(one: Swing, goal: number, dt: number, stiff: number, damp: number) {
  const parts = Math.max(1, Math.ceil(dt * 120)), part = dt / parts;
  for (let n = 0; n < parts; n += 1) { one.v += ((goal - one.at) * stiff * stiff - 2 * damp * stiff * one.v) * part; one.at += one.v * part; }
}

/** Seine Zeit beim Lesen. Sie läuft für sich: Umgeblättert wird, wenn es etwas Neues gibt, sonst alle 20 bis 40 Sekunden. */
export type Reading = { at: number; /** Nach dem letzten Umblättern. */ from: number; /** So lange liest er diese Seite schon, in echten Sekunden. */ since: number; page: number };
/** Er liest gemächlicher, als er blättert. */
const READS = 0.7, LEAFS = 0.82;
const turnAt = (time: number) => leafing(time, "zeitung").turn;
/** Wann er von hier aus das nächste Mal umblättert. */
function nextTurn(from: number): number { let at = from; while (turnAt(at) === 0) at += 1 / 60; return at; }
export function startReading(): Reading { let at = nextTurn(0); while (turnAt(at) > 0) at += 1 / 60; return { at, from: at, since: 0, page: 0 }; }
/** So lange bleibt er auf einer Seite, wenn nichts Neues kommt. */
export const patience = (page: number) => 20 + 20 * chance(page * 3.7 + 2);
/** Ein Stück weiter. `fresh`: Es gibt etwas Neues. `waits`: Jetzt nicht blättern, er redet gerade mit uns. */
export function readOn(now: Reading, dt: number, { fresh = false, waits = false } = {}): Reading {
  if (turnAt(now.at) > 0) { const at = now.at + dt * LEAFS; return turnAt(at) > 0 ? { ...now, at } : { at, from: at, since: 0, page: now.page + 1 }; }
  const since = now.since + dt, at = now.at + dt * READS;
  if (!waits && (fresh || since > patience(now.page))) return { ...now, at: nextTurn(now.at), since };
  // Er ist unten angekommen und fängt oben wieder an.
  return { ...now, at: turnAt(at) > 0 ? now.from : at, since };
}
/** Wie weit er mit dem Umblättern ist, 0 bis 1. */
export const turnOf = ({ at }: Reading) => turnAt(at);
export const limit = (value: number, most: number) => clamp(value, -most, most);
