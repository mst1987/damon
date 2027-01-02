import { ANKLE, bring, footAt, handFrame, hipOf, holdPad, lay, lookAt, measure, shoulderOf, SIDES, type Hand, type Look, type Pose, wristLine, type Tap } from "@/figur3d/haltung";
import { HOLD } from "@/figur3d/hand";
import { RISE, SEATED } from "@/figur3d/koerper";
import { handsOf, trunkOf } from "@/figur3d/rumpf";
import { add, between, chain, clamp, cross, direction, dot, ease, frame, length, move, multiply, normal, point, stretch, sub, times, turn, undo, type M4, type V3 } from "@/figur3d/mathe";

/**
 * Was er in der Wohnung tut: sitzen, tippen, spielen, nach etwas greifen. Jede
 * Funktion verändert eine Haltung, bevor `bewegung.ts` ihn dorthin bringt, und
 * hängt nur von der Zeit ab. Orte sind in Einheiten der Figur gemeint, gerade
 * vor ihm: x nach rechts, y nach oben, z von ihm weg, der Ursprung am Boden
 * zwischen seinen Füssen.
 */

const wave = (time: number, period: number, shift = 0) => Math.sin((time / period + shift) * Math.PI * 2);
/** Zufall, der für dieselbe Zahl immer gleich ausfällt, und einer, der weich von Wert zu Wert wandert. */
const chance = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const drift = (at: number, seed: number) => { const low = Math.floor(at); return chance(low + seed) + (chance(low + 1 + seed) - chance(low + seed)) * ease(at - low, 0, 1); };
const bump = (t: number) => Math.sin(Math.PI * clamp(t, 0, 1)) ** 2;
const nameOf = (side: -1 | 1) => (side < 0 ? "left" : "right");

/**
 * Legt eine Hand um etwas: Die Stange in der Faust liegt dann bei `at`, die Handfläche
 * schaut nach `palm`, die Finger zeigen nach `ahead`, alles in seinen Massen. Ein paar
 * Mal nachrücken, denn mit dem Arm dreht sich auch die Hand. Gibt zurück, wo das Handgelenk ist.
 */
function grasp(look: Look, side: -1 | 1, at: V3, palm: V3, ahead: V3, hand: Hand, { elbow = 0.6, share = 1, trunk = trunkOf(look.pose) } = {}): V3 {
  const { pose } = look, goal = trunk.back(at), full: Pose = { ...pose }, { chest } = trunk;
  const own = (way: V3): V3 => normal([0, 4, 8].map((axis) => dot(way, [chest[axis], chest[axis + 1], chest[axis + 2]])) as unknown as V3), [inner, fingers] = [own(palm), own(ahead)];
  let wrist = sub(goal, add(times(fingers, HOLD[1]), times(inner, HOLD[2])));
  for (let step = 0; step < 4; step += 1) {
    bring(full, side, [side * wrist[0], wrist[1], wrist[2]], 1, { elbow });
    lay(full, side, inner, fingers);
    if (step < 3) wrist = add(wrist, sub(goal, point(handFrame(full, side, wristLine(full, side)), HOLD)));
  }
  for (const key of side < 0 ? (["lx", "ly", "lz", "lElbow", "lPalm", "lBend", "lw"] as const) : (["rx", "ry", "rz", "rElbow", "rPalm", "rBend", "rw"] as const)) pose[key] += (full[key] - pose[key]) * share;
  measure(pose);
  if (share > 0.4) look[nameOf(side)] = hand;
  return trunk.at(wrist);
}
/** Er schaut dorthin, mit dem Kopf und den Augen. Steht er von uns abgewandt, macht der Kopf weniger davon: Sein Gesicht soll man sehen. */
function watch(pose: Pose, at: V3, share = 1) {
  const aside = Math.atan2(at[0], Math.max(12, at[2] + 6)), down = Math.atan2(EYES - at[1], Math.hypot(at[0], at[2]) + 30);
  const shown = Math.atan2(Math.sin(pose.yaw), Math.cos(pose.yaw)), free = Math.abs(shown) < 2 ? clamp(aside, -0.9, 0.9) * 0.62 - pose.twist * 0.6 : 0, turned = clamp(free, -FACING - shown - pose.twist, FACING - shown - pose.twist);
  pose.turn += (Math.max(free - 0.75, Math.min(free + 0.75, turned)) - pose.turn) * share;
  // Beugt er sich vor und schaut zur Seite, hinge der Kopf schief: Der Hals gleicht das aus.
  pose.tilt -= Math.atan(Math.sin(pose.turn) * Math.tan(pose.lean)) * 0.9 * share; pose.nod += (clamp(down * 0.55, -0.24, 0.36) - pose.lean * 0.7 - pose.nod) * share;
  pose.eyeX += (clamp(aside * 9, -7, 7) - pose.eyeX) * share; pose.eyeY += (clamp(down * 9, -5, 6) - pose.eyeY) * share;
}
/** So hoch sind seine Augen im Stehen. */
const EYES = 142;
/** So weit darf sein Gesicht von uns weg zeigen, im Bogenmass. */
const FACING = 0.85;

/** Worauf er sitzt: Der Ursprung liegt dann auf dem Polster. So weit ist es von dort bis zur Kniekehle, also bis zur Vorderkante, so weit nach hinten bis zur Lehne, und so tief hängen die Sohlen. */
export const SEAT = { ahead: 28, back: 26, hang: 39 };
/** Das Becken, wenn der Saum auf dem Polster liegt. */
const DOWN = -25.6 - RISE;

/**
 * Er sitzt: das Becken auf dem Polster, die Oberschenkel liegen darauf, die
 * Unterschenkel hängen vor der Kante und baumeln aus dem Knie. Ab und zu rückt er
 * sich zurecht. Liegt der Boden nah genug (`floor` Einheiten unter dem Polster),
 * stehen die Füsse flach darauf.
 */
export function sitting(look: Look, time: number, { floor = Infinity }: { floor?: number } = {}) {
  const { pose } = look, shift = 2 * drift(time / 3.4, 5) - 1, lively = 0.3 + 0.7 * drift(time / 2.9, 31);
  Object.assign(pose, { seat: 1, hip: DOWN, hipX: 1.2 * shift, hipZ: 0, hips: 0.03 * shift, sway: 0.05 * shift, twist: pose.twist * 0.5, lean: 0.03 + 0.02 * drift(time / 4.1, 12), breath: 0.016 * wave(time, 3.6), tailUp: 0.8 });
  sit(look, (side) => ({ swing: 0.16 * lively * wave(time, 1.9, side < 0 ? 0 : 0.37), floor }));
  // Die Hände ruhen auf den Oberschenkeln.
  const { back } = trunkOf(pose);
  for (const side of SIDES) {
    const [x, y, z] = back([side * (19 - 1.5 * Number(side > 0)), 22.5, 24 + 2 * side]);
    bring(pose, side, [side * x, y, z], 1, { elbow: 0.2 });
    lay(pose, side, [0, -1, 0.1], [-side * 0.35, -0.15, 1]);
  }
}
/** Setzt die Beine dahin, wo sie beim Sitzen hingehören, ausgehend vom Becken. */
function sit(look: Look, how: (side: -1 | 1) => { swing: number; floor: number }) {
  const { pose } = look;
  for (const side of SIDES) {
    const { swing, floor } = how(side), out = 0.1 * side, [hx, hy, hz] = hipOf({ ...pose, seat: 1 }, side), knee: V3 = [hx + SEATED.thigh * Math.sin(out), hy, hz + SEATED.thigh * Math.cos(out)];
    // Steht der Fuss, sagt der Boden, wie weit vorn er ist. Sonst hängt er, die Spitze nach vorn unten.
    const high = knee[1] + floor - ANKLE, stands = high <= SEATED.shin, angle = stands ? Math.acos(clamp(high / SEATED.shin, 0.2, 1)) : 0.06 + swing;
    const ankle = add(knee, [SEATED.shin * 0.06 * side, -SEATED.shin * Math.cos(angle), SEATED.shin * Math.sin(angle)]);
    footAt(pose, side, ankle, stands ? 0 : 0.34 - 0.8 * angle, 0.24 * side);
  }
  look.free = true;
}

/** Wo sein Kopf beim Liegen ruht: die Mitte des Kissens, von der Mitte des Polsters aus, und wie hoch es unter dem Kopf ist. Liegt er andersherum, im Spiegel. */
export const PILLOW = { x: -60, high: 14 };

/**
 * Ein Nickerchen: Er liegt auf der Seite, das Gesicht zu uns, die Knie angezogen,
 * die Hände vor dem Kinn. Der Ursprung ist die Mitte des Polsters, das Möbel steht
 * quer zu ihm. `head` sagt, an welchem Ende der Kopf liegt. Er legt sich aus dem
 * Sitzen hin und steht über das Sitzen wieder auf; beides dauert gut eine Sekunde.
 */
export function lying(look: Look, time: number, { head = -1 }: { head?: -1 | 1 } = {}) {
  sitting(look, time);
  const { pose } = look, under = head, over = -head as -1 | 1, air = wave(time, 4.6), name = nameOf;
  Object.assign(pose, {
    lie: head, hipX: 0, hips: 0, twist: 0.05 * over, lean: 0.14 + 0.012 * air, sway: 0.05 * head, breath: 0.032 * air, tilt: -0.16 * head, turn: 0, nod: 0.1 + 0.015 * wave(time, 4.6, -0.12), eyeX: 0, eyeY: 0,
    tailSide: 0.25, tailUp: -1.4, tailA: 0.4 * wave(time, 6.1), tailB: 0.4 * wave(time, 6.1, -0.15), drop: 0.45 + 0.4 * wave(time, 4.6, -0.2), cap: 0,
  });
  // Die Beine übereinander: das untere auf dem Polster, das obere ein Stück weiter vorn darauf.
  footAt(pose, under, [6 * under, -11, 13], 0.75, 0.02 * under); footAt(pose, over, [-8 * under, -3, 22], 0.6, 0.08 * under);
  const { back } = trunkOf(pose);
  for (const [side, place] of [[under, [44 * under, 50, 33]], [over, [-10 * under, 54, 36]]] as const) { const [x, y, z] = back(place); bring(pose, side, [side * x, y, z], 1, { elbow: side === over ? 0.7 : 0.5 }); }
  look[name(under)] = "ruht"; look[name(over)] = "ruht"; look.face = "schlaeft"; look.free = true;
}

/** Wo Tasten liegen: wie hoch, wie weit vorn die Mitte ist, und wie steil sie von ihm weg abfallen (im Bogenmass). */
export type Keys = { y: number; z: number; slope: number };
/** Auf dem Schreibtisch. */
export const DESK_KEYS: Keys = { y: 31, z: 41, slope: 0 };
/** Ein Anschlag dauert so lange, und so weit liegen die Handgelenke über und vor der getroffenen Taste. */
const STROKE = 0.17, WRISTS = { above: 8.6, before: 14 };

/** Beide Hände auf den Tasten. `burst` sagt, wie sehr er gerade schreibt: bei 0 ruhen die Finger darauf. */
export function strike(look: Look, time: number, { y, z, slope }: Keys, burst: number, quick = 0) {
  const { pose } = look, trunk = trunkOf(pose), fixed: V3[] = [], taps: Tap[] = [], [s, c] = [Math.sin(slope), Math.cos(slope)];
  for (const [one, side] of SIDES.entries()) {
    // Jede Hand hat ihren Bereich, rechts greift er auch einmal weiter hinaus.
    const roam = drift(time / 0.62 + 0.5 * one, 60 + 9 * one) * 0.65 + drift(time / 1.7, 75 + 9 * one) * 0.35, far = 12.5 + (one ? 15 : 12) * roam * (0.45 + 0.55 * burst);
    const at = time / STROKE + 0.5 * one, slot = Math.floor(at), t = at - slot, which = chance(slot * 3.17 + 41 * one), hits = chance(slot * 7.31 + 13 * one) < 0.74 + 0.22 * quick ? 0.75 + 0.25 * chance(slot * 1.7 + one) : 0;
    // Erst hebt sich der Finger, dann fällt er auf die Taste. Mal ist es die Seite am Daumen, mal die andere, mal der Daumen selbst.
    const raise = burst * hits * bump(t / 0.5), hit = burst * hits * bump((t - 0.34) / 0.66), press = 0.34 * hit - 0.42 * raise, outer = which < 0.42 ? -1 : 1;
    taps.push(which > 0.84 ? { over: 0.35 * (hit - 0.4 * raise), bend: 0.02 * hit } : { base: 0.62 * press, middle: 0.3 * press, roll: outer * 0.75 * press, bend: 0.05 * (hit - raise) });
    const above = WRISTS.above + 0.5 * raise - 0.35 * hit - 0.4 * (1 - burst), before = WRISTS.before - 2.5 * (drift(time / 0.9, 90 + 7 * one) - 0.5), wrist: V3 = [side * far, y + above * c + before * s, z + above * s - before * c], [u, v, w] = trunk.back(wrist);
    fixed.push(wrist);
    bring(pose, side, [side * u, v, w], 1, { elbow: 0.55 });
    lay(pose, side, [0, -c, 0.06 - s], [-side * 0.16, -0.02 - s, c]);
  }
  Object.assign(look, { left: "tippt", right: "tippt", fixed, taps, face: "arbeitet" });
}
/** Mal schreibt er einen ganzen Satz, mal überlegt er kurz: 0 bis 1. */
export const writes = (time: number, quick = 0) => ease(drift(time / 0.75, 3), 0.24 - 0.16 * quick, 0.42 - 0.2 * quick);

/**
 * Er tippt: Die Handgelenke bleiben ruhig, die Anschläge kommen aus den Fingern,
 * in Schüben und mit Pausen. `quick` macht ihn eiliger, mit `up` schaut er auf
 * und hört auf (beides 0 bis 1), und dann sieht er nach `gaze`.
 */
export function typing(look: Look, time: number, { quick = 0, up = 0, gaze = { x: 0, y: 0 } }: { quick?: number; up?: number; gaze?: { x: number; y: number } } = {}) {
  sitting(look, time);
  const { pose } = look, line = (time / 1.9) % 1, read = ease(line, 0, 0.84) - ease(line, 0.86, 1), down = 1 - up;
  const burst = writes(time, quick) * down;
  Object.assign(pose, {
    hipX: 0, hipZ: -5, sway: 0.03 * (drift(time / 2.6, 8) - 0.5), hips: 0, twist: 0.05 * (2 * read - 1) * down + 0.1 * gaze.x * up, lean: 0.15 - 0.08 * up + 0.02 * burst,
    nod: (0.1 + 0.02 * wave(time, 0.9) * burst) * down - 0.06 * up + 0.25 * gaze.y * up, turn: (-0.1 + 0.2 * read) * down + 0.4 * gaze.x * up, tilt: 0.05 * (drift(time / 2.2, 40) - 0.5) + 0.04 * gaze.x * up,
    eyeX: (-4 + 8 * read) * down + 5 * gaze.x * up, eyeY: 3 * down + 3 * gaze.y * up, tailA: 0.8 * wave(time, 2.4), tailB: 0.8 * wave(time, 2.4, -0.16),
  });
  strike(look, time, DESK_KEYS, burst, quick);
}

/** Er spielt: beide Hände am Controller, die Daumen oben, und er lenkt mit dem ganzen Körper. `lane` ist, wohin (-1 bis 1), `cheer`, wie sehr er sich freut (0 bis 1). */
export function playing(look: Look, time: number, { lane = 0, cheer = 0, gaze = { x: 0, y: 0 } }: { lane?: number; cheer?: number; gaze?: { x: number; y: number } } = {}) {
  sitting(look, time);
  const { pose } = look, calm = 1 - cheer, push = (one: number) => { const at = time / 0.24 + 0.37 * one, slot = Math.floor(at); return chance(slot + 51 * one) > 0.35 ? bump(at - slot) : 0; }, thumbs = [push(0), push(1)] as const;
  Object.assign(pose, {
    hipX: -1.5 * lane, sway: -0.02 * lane + 0.13 * -lane * calm, twist: 0.1 * lane * calm, tilt: -0.1 * lane * calm, lean: 0.1 * calm - 0.06 * cheer, nod: (0.06 + 0.02 * wave(time, 0.7)) * calm - 0.16 * cheer,
    turn: 0.1 * lane * calm + 0.3 * gaze.x, eyeX: 4 * lane * calm + 2 * gaze.x, eyeY: 2 * calm, tailA: 1.3 * lane, tailB: 1.2 * lane, tailUp: 0.8 + 0.4 * cheer,
  });
  holdPad(pose, 1, thumbs);
  // Er hält ihn schräg, wenn er in die Kurve geht.
  for (const [one, side] of SIDES.entries()) {
    const key = one ? ("ry" as const) : ("ly" as const);
    pose[key] += -3.2 * side * lane; pose[one ? "rx" : "lx"] += 2.5 * lane;
    bring(pose, side, [57, 105 + 4 * wave(time, 0.34, 0.4 * one), 12], cheer, { elbow: 0.3 });
  }
  Object.assign(look, {
    left: cheer > 0.45 ? "faust" : "spielt", right: "spielt", fixed: undefined, face: cheer > 0.3 ? "fertig" : time % 9 > 6.5 ? "freut" : "bereit",
    taps: thumbs.map((thumb) => ({ tipOver: 0.3 * thumb * calm, over: 0.12 * thumb * calm })),
  });
}

/** Er greift nach `at`. Ist es weit weg, beugt und dreht er sich hin; `amount` führt ihn von der Ruhe (0) bis dorthin (1). */
export function reaching(look: Look, side: -1 | 1, at: V3, amount: number) {
  if (amount <= 0) return;
  const { pose } = look, name = side < 0 ? "left" : "right", share = ease(amount, 0, 1), near = (goal: number) => share * goal;
  // Erst der Blick, dann die Schulter, dann die Hand.
  const face = sub(at, [0, 128 + RISE, 0]);
  pose.turn += (clamp(Math.atan2(face[0], Math.max(8, face[2])), -0.8, 0.8) * 0.7 - pose.turn) * share; 
  const miss = () => length(sub(at, trunkOf(pose).at(shoulderOf(side)))) - 50;
  const short = clamp(miss(), 0, 40) / 40, low = clamp((62 - at[1]) / 45, 0, 1);
  const bow = 0.46 * short * clamp(at[2] / 45, 0, 1) + 0.14 * low;
  // Beugt er sich vor, geht das Becken zurück, und der Kopf bleibt oben.
  pose.lean += near(bow); pose.nod += (clamp(-face[1] / 150, -0.2, 0.34) - 0.75 * bow - pose.nod) * share; pose.twist += near(-side * (0.14 + 0.42 * short)); pose.hips += near(-side * 0.12 * short);
  pose.sway += near(-side * 0.2 * short * clamp((side * at[0] - 20) / 30, 0, 1)); pose.hipZ += near(-14 * bow); pose.hip += near(-6 * low - 2 * short);
  if (pose.nod > -0.2 && at[1] > 100 && !look.free) for (const key of ["lfp", "rfp"] as const) pose[key] += near(0.35 * clamp((at[1] - 105) / 25, 0, 1));
  const goal = trunkOf(pose).back(at), full = { ...pose };
  // Was er fasst, liegt in der Handfläche, nicht am Gelenk: ein paar Mal nachrücken, bis es dort ist.
  let wrist = sub(goal, times(normal(sub(goal, shoulderOf(side))), 9));
  for (let step = 0; step < 5; step += 1) {
    bring(full, side, [side * wrist[0], wrist[1], wrist[2]], 1, { elbow: 0.55 });
    wrist = add(wrist, times(sub(goal, point(handFrame(full, side, wristLine(full, side)), HOLD)), 0.8));
  }
  bring(pose, side, [side * wrist[0], wrist[1], wrist[2]], share, { elbow: 0.55 });
  const hand: V3 = side < 0 ? [pose.lx, pose.ly, pose.lz] : [pose.rx, pose.ry, pose.rz], held = trunkOf(pose).at(hand);
  look.fixed = side < 0 ? [held, look.fixed?.[1] ?? null] : [look.fixed?.[0] ?? null, held];
  if (share > 0.5) look[name] = amount > 0.92 ? "haelt" : "winkt";
}

// --- Lesen ---------------------------------------------------------------------------------------

/** So gross sind Buch und Zeitung aufgeschlagen. */
export const PAGES = { buch: { wide: 54, high: 36 }, zeitung: { wide: 92, high: 60 } } as const;
export type Print = keyof typeof PAGES;
/** Wo es beim Lesen vor ihm ist (die Mitte), wie weit es oben von ihm weg kippt, und wo er es anfasst: von der Mitte aus. */
const READ = {
  buch: { at: [0, 47, 44] as V3, tilt: 0.58, hold: [24.5, -14] as const, turns: 1.6 },
  zeitung: { at: [0, 43, 45] as V3, tilt: 0.2, hold: [45, -8] as const, turns: 1.9 },
};
/** Alle 8 bis 14 Sekunden blättert er um. Wie weit er gerade damit ist (0 bis 1), und wie weit er die Seiten davor gelesen hat. */
export function leafing(time: number, what: Print): { turn: number; read: number } {
  const at = (slot: number) => slot * 11 + 3 * (chance(slot + 17) - 0.5), lasts = READ[what].turns;
  let slot = Math.floor(time / 11);
  if (time >= at(slot + 1)) slot += 1; else if (time < at(slot)) slot -= 1;
  const since = time - at(slot);
  return { turn: since < lasts ? since / lasts : 0, read: clamp((since - lasts) / (at(slot + 1) - at(slot) - lasts), 0, 1) };
}
/** Dann ist die Hand beim Umblättern wieder am Rand; der Rest ist zum Zufassen. */
const LANDS = 0.84;
/** Wohin die Hand beim Umblättern geht, von der Mitte der Seiten aus: an den Rand, mit dem Blatt hinüber, zurück an ihre Ecke. */
function leafHand(what: Print, turned: number): V3 {
  const t = Math.min(1, turned / LANDS), [out, low] = READ[what].hold, over = ease(t, 0.18, 0.62), back = ease(t, 0.6, 0.9), round = bump(t / 0.2) + bump((t - 0.8) / 0.2);
  // Von hinten um den Rand herum nach vorn, und am Ende wieder dahinter.
  return [out - (out + 7) * over * (1 - back) + 7 * round, low + 12 * ease(t, 0, 0.18) * (1 - back), -5 * ease(t, 0.06, 0.18) * (1 - ease(t, 0.82, 0.96)) - 8 * Math.sin(Math.PI * over) - 5 * Math.sin(Math.PI * back)];
}
/** Die Seiten in seinen Massen: x nach rechts, y die Seite hinauf, z von ihm weg. */
const pagesAt = (what: Print, up: number): M4 => { const { at, tilt } = READ[what]; return chain(move(at[0], at[1] - (what === "buch" ? 7 : 13) * up, at[2] - 3 * up), turn(tilt + 0.25 * up, 0, 0)); };

/**
 * Er sitzt und liest, Zeile für Zeile, erst links, dann rechts, und blättert um
 * (`leafing`). Das Buch hält er unten an den Ecken, die Zeitung mit ausgestreckten
 * Armen an den Rändern; er schaut gerade darüber. Mit `up` (0 bis 1) lässt er sie
 * sinken und sieht nach `gaze`. Wo sie ist, sagt `propsOf`.
 */
export function reading(look: Look, time: number, { what, up = 0, gaze = { x: 0, y: 0 }, floor }: { what: Print; up?: number; gaze?: { x: number; y: number }; floor?: number }) {
  sitting(look, time, { floor });
  const { pose } = look, { turn: leaf, read } = leafing(time, what), down = 1 - up, page = read < 0.5 ? 0 : 1, along = (read * 2) % 1, lines = what === "buch" ? 4 : 3, line = (along * lines) % 1;
  // Die Augen gehen die Zeile entlang und springen zurück, der Kopf geht ein kleines Stück mit.
  const sweep = leaf ? 0.5 : ease(line, 0.02, 0.86) - ease(line, 0.88, 1), row = leaf ? 0 : Math.floor(along * lines) / lines, side = leaf ? 1 - 2 * ease(leaf, 0.15, 0.7) : page * 2 - 1, low = what === "buch" ? 1 : 0.55;
  Object.assign(pose, {
    hipX: 0.6 * pose.hipX, sway: 0.5 * pose.sway, hips: 0, twist: 0.03 * side * down + 0.1 * gaze.x * up, lean: -0.03 + 0.01 * wave(time, 6.7),
    nod: (0.16 * low + 0.05 * row) * down + (0.22 * gaze.y - 0.03) * up, turn: (0.05 * side + 0.05 * (sweep - 0.5)) * down + 0.4 * gaze.x * up, tilt: (0.05 * (drift(time / 5.3, 40) - 0.5) + 0.03) * down + 0.04 * gaze.x * up,
    eyeX: (2.4 * side + 4.4 * (sweep - 0.5)) * down + 5 * gaze.x * up, eyeY: (4.2 * low + 1.6 * row) * down + 3 * gaze.y * up, tailA: 0.7 * wave(time, 3.7), tailB: 0.7 * wave(time, 3.7, -0.16),
  });
  const pages = pagesAt(what, up), { hold } = READ[what], away = direction(pages, [0, 0, 1]);
  for (const one of SIDES) {
    const leafs = one > 0 && leaf > 0, place = leafs ? leafHand(what, leaf) : ([one * hold[0], hold[1], 0] as V3), lifted = leafs ? ease(leaf, 0, 0.18 * LANDS) * (1 - ease(leaf, 0.8 * LANDS, LANDS)) : 0, toPage = (palm: V3, fingers: V3): readonly [V3, V3] => [direction(pages, between(palm, [-0.5, -0.1, 1], lifted)), direction(pages, between(fingers, [-0.7, 0.75, 0.2], lifted))];
    // Das Buch liegt auf den Fingern, der Daumen vorn. Die Zeitung fasst er von der Seite, die Finger greifen um den Rand.
    if (what === "buch") grasp(look, one, add(point(pages, place), times(away, 1.5 * (1 - lifted))), ...toPage([-one * 0.25, 0, -1], [-one * 0.75, 0.65, 0]), "blatt", { elbow: 0.75 - 0.5 * lifted });
    else grasp(look, one, point(pages, place), ...toPage([-one, 0.1, -0.25], [-one * 0.3, 0.25, 0.9]), lifted > 0.5 ? "blatt" : "spielt", { elbow: 0.5 });
  }
  look.face = "bereit";
}

// --- Malen ---------------------------------------------------------------------------------------

/** So weit ist es vom Griff bis zur Spitze des Pinsels. */
export const BRUSH = 46;
/** Der wievielte Blick auf das Bild das ist, und wie weit er schon zurückgenommen ist, 0 bis 1. */
function glance(time: number): { slot: number; share: number } {
  const at = (slot: number) => slot * 30 + 10 * (chance(slot + 5) - 0.5) + 16;
  let slot = Math.floor((time - 16) / 30);
  if (time >= at(slot + 1)) slot += 1; else if (time < at(slot)) slot -= 1;
  const since = time - at(slot);
  return { slot, share: ease(since, 0, 0.9) * (1 - ease(since, 4.6, 5.7)) };
}
/** Alle 20 bis 40 Sekunden nimmt er sich zurück und betrachtet, was er gemalt hat: 0 er malt, 1 er schaut. Solange es über 0 ist, liegt der Pinsel nicht auf. */
export const steppedBack = (time: number): number => glance(time).share;

/** So lange bleibt er wenigstens stehen, bevor er sich einen neuen Stand sucht, und so weit reicht er von einem aus, Arm und Pinsel zusammen. */
const SETTLED = 24, REACH = 94;
/**
 * Wo er beim Malen steht. Den Ort merkt er sich: Nur was er von dort wirklich
 * nicht erreicht, oder wo ihm der eigene Kopf im Weg wäre, lässt ihn umtreten, und
 * dann nur so weit wie nötig. Gleich danach noch einmal tut er es nur, wenn es gar nicht anders geht.
 */
function standFor(look: Look, at: V3, side: -1 | 1, time: number, on: number): V3 {
  const old = look.keeps?.stand, comes = !old || Math.abs(time - old.seen) >= 1.5, stand = comes ? { x: 0, z: 0, since: time, seen: time } : old;
  const out = side * (at[0] - stand.x), near = at[2] - stand.z, high = ease(at[1], 100, 134);
  // Neben dem Kopf braucht der Pinsel Platz, davor nicht. Und von der Schulter aus bleibt hoch oben und tief unten nach vorn weniger übrig.
  const beside = (44 + 22 * high) * Math.max(0, 1 - Math.abs(near / (38 + 14 * high)) ** 4) ** 0.25, far = Math.hypot(out - 30, near - 6), free = Math.sqrt(REACH ** 2 - (at[1] - clamp(at[1], 82, 106)) ** 2);
  const go: readonly [number, number] = out < beside ? [side * (out - beside), 0] : far > free ? [(side * (out - 30) * (far - free)) / far, ((near - 6) * (far - free)) / far] : near < -16 ? [0, near + 16] : [0, 0], lack = Math.hypot(...go);
  // Kommt er eben erst an, stellt er sich gleich richtig hin. Danach darf viel fehlen, solange der Pinsel in der Luft ist: Dafür hebt er keinen Fuss.
  if (lack > (comes ? 2.5 : on > 0.5 ? 4 : 12) && (comes || time - stand.since > SETTLED || lack > 18)) { const more = 1 + 3 / lack; stand.x += go[0] * more; stand.z += go[1] * more; stand.since = time; }
  stand.seen = time;
  if (look.keeps) look.keeps.stand = stand;
  return [stand.x, 0, stand.z];
}
/** Eine Richtung, um den Anteil `share` zur anderen hin gedreht, immer gleich schnell. */
function swung(from: V3, to: V3, share: number): V3 {
  const angle = Math.acos(clamp(dot(from, to), -1, 1)), whole = Math.sin(angle);
  return whole < 0.001 ? from : normal(add(times(from, Math.sin((1 - share) * angle) / whole), times(to, Math.sin(share * angle) / whole)));
}
/** Wo er den Pinsel fasst, damit die Spitze dort liegt: unter der Stelle und vom Bild weg, oben steiler als unten, und nie weiter, als der Arm reicht. */
function gripFor(tip: V3, shoulder: V3, side: -1 | 1): V3 {
  const high = tip[1], up = 0.35 + 0.5 * ease(high, 68, 96) + 0.65 * ease(high, 110, 160), back = normal([-side, -up, 0.25 - 0.6 * ease(tip[2], -10, 65)]), way = sub(shoulder, tip), far = length(way), to = times(way, 1 / far);
  // So weit muss er den Pinsel auf die Schulter zu drehen, dass der Arm gerade reicht: der Kosinussatz.
  const least = (BRUSH ** 2 + far ** 2 - 50.5 ** 2) / (2 * BRUSH * far), has = dot(back, to);
  if (has >= least) return add(tip, times(back, BRUSH));
  const near = Math.min(1, least), aside = normal(sub(back, times(to, has)));
  return add(tip, times(add(times(to, near), times(aside, Math.sqrt(1 - near * near))), BRUSH));
}
/**
 * Er malt im Stehen, und seine Füsse bleiben, wo sie sind: Das Gewicht geht von
 * einem Bein aufs andere, der Rumpf dreht und neigt sich, für oben geht er auf die
 * Ballen, für unten in die Knie. In der anderen Hand liegt die Palette. `at` ist,
 * wo die Spitze hingehört, `on`, ob sie aufliegt, `dips`, ob er gerade Farbe holt,
 * `rests`, ob er zuhört und den Pinsel sinken lässt (alle 0 bis 1). Es malt der Arm,
 * auf dessen Seite die Leinwand ist (`side`), so kommt der Pinsel nie vor das Gesicht.
 */
export function painting(look: Look, time: number, { at, on, dips = 0, rests = 0, side = at[0] >= 0 ? 1 : -1 }: { at: V3; on: number; dips?: number; rests?: number; side?: -1 | 1 }) {
  const { pose } = look, other = -side as -1 | 1, { slot, share } = glance(time), back = share * (1 - rests), idle = Math.max(back, rests), dip = clamp(dips, 0, 1) * (1 - idle), paints = (1 - idle) * (1 - dip), press = on * paints;
  const go = standFor(look, at, side, time, on), [s, c] = [Math.sin(pose.yaw), Math.cos(pose.yaw)], spot = sub(at, go);
  pose.x += c * go[0] + s * go[2]; pose.z += -s * go[0] + c * go[2];
  // Wie weit die Stelle von der Schulter weg ist und wohin: Dorthin geht sein Gewicht, und ist sie zu nah, geht es von ihr weg.
  const out = side * spot[0] - 25, near = spot[2], flat = Math.hypot(out, near, 14), need = clamp((Math.hypot(out, near, spot[1] - 91) - 70) / 22, -0.8, 1) * paints, [aside, ahead] = [out / flat, near / flat];
  const top = ease(spot[1], 128, 160) * paints, low = (1 - ease(spot[1], 66, 100)) * paints, front = ease(near, -4, 74) * paints, toes = top * ease(need, 0.2, 1), slow = wave(time, 7.3) + 0.5 * wave(time, 4.1);
  // Jeder dritte Blick braucht mehr Abstand: Dann geht ein Fuss zurück, der andere bleibt.
  const away = slot % 3 === 1 ? back : 0, sets = ease(away, 0, 0.3), off = Math.hypot(spot[0], near) || 1, [ax, az] = [-spot[0] / off, -near / off];
  const put = (foot: -1 | 1, x: number, z: number, turned: number) => Object.assign(pose, foot < 0 ? { lfx: x, lfz: z, lfw: -turned } : { rfx: x, rfz: z, rfw: turned });
  put(side, side * 15, 9, 0.24); put(other, other * 17 + 15 * ax * sets, -8 + 15 * az * sets, 0.55);
  Object.assign(pose, {
    hip: -2.4 - 7.5 * low + 6.5 * toes - 1.2 * away, hipX: side * (6 * need * aside - 2 * (1 - paints)) + 0.7 * slow + 5.5 * ax * back, hipZ: 6 * need * ahead + 0.5 * wave(time, 5.7) + 4.5 * az * back,
    hips: side * (0.06 - 0.16 * front) * paints, twist: side * ((0.1 - 0.35 * front - 0.15 * front * top) * paints - 0.1 * idle), lean: 0.01 + 0.08 * front + 0.09 * front * top + (0.13 - 0.05 * front) * low - 0.06 * back, sway: side * (0.15 * top * (1 - 0.6 * front) - 0.07 * low + 0.04 * back),
    tilt: side * (0.07 * top + 0.17 * back - 0.03 * paints) + 0.03 * wave(time, 6.3), breath: 0.015 * wave(time, 3.8), tailUp: 0.5, tailA: 0.7 * wave(time, 3.3), tailB: 0.7 * wave(time, 3.3, -0.16),
  });
  for (const key of ["lfp", "rfp"] as const) pose[key] += 0.36 * toes;
  // Die Palette liegt auf der anderen Hand, der Arm ist angewinkelt.
  const trunk = trunkOf(pose), plate: V3 = [other * 27 + 0.6 * pose.hipX, 70 + 1.2 * wave(time, 4.3) + 0.6 * pose.hip, 33 + 0.6 * pose.hipZ], ridge: V3 = normal([side * 0.12, 0.92, -0.36]);
  grasp(look, other, sub(plate, times(ridge, 3)), ridge, [side * 0.35, 0.3, 0.9], "steckt", { elbow: 0.85, trunk });
  // Drei Orte für die Spitze: auf der Leinwand, in der Farbe, und aufrecht neben ihm. Dahinter jeweils der Griff.
  const from = (tip: V3, way: V3): readonly [V3, V3] => [tip, sub(tip, times(normal(way), BRUSH))], canvas = [spot, gripFor(spot, trunk.at(shoulderOf(side)), side)] as const, color = from(add(plate, [side * 6, 1.5, 3]), [-side * 0.84, -0.42, 0.34]), rest = from([side * 42, 93, 47], [side * 0.2, 0.8, 0.5]);
  // Die Hand geht in einem Bogen vom einen zum andern, und der Pinsel dreht sich dabei gleichmässig mit.
  const along = ([tip, held]: readonly [V3, V3]) => normal(sub(tip, held)), arc = 7 * Math.sin(Math.PI * dip), wide = 8 * top * Math.sin(Math.PI * Math.max(dip, idle)) * side;
  const way = swung(swung(along(canvas), along(color), dip), along(rest), idle), grip = add(between(between(canvas[1], color[1], dip), rest[1], idle), [wide, arc * (0.7 - 1.1 * top), arc * 0.8]), tip = add(grip, times(way, BRUSH));
  // Er hält ihn wie einen Stift: schräg durch die Faust, die Handfläche nach innen. Hoch oben liegt er flacher in der Hand.
  const inner = normal(sub([-side, -0.25, 0], times(way, dot([-side, -0.25, 0], way)))), beside = cross(way, inner), under = times(beside, beside[1] > 0 ? -1 : 1), slant = 0.88 - 0.35 * top;
  const wrist = grasp(look, side, grip, inner, add(times(way, Math.cos(slant)), times(under, Math.sin(slant))), "haelt", { elbow: 0.7, trunk });
  look.fixed = side < 0 ? [wrist, null] : [null, wrist];
  look.aim = { side, at: add(tip, go), on: press };
  watch(pose, between(spot, plate, 0.8 * dip), 1 - rests);
  if (back > 0) pose.tilt += 0.02 * back * wave(time, 2.6);
  look.face = back > 0.6 ? "freut" : "bereit";
}

// --- Giessen -------------------------------------------------------------------------------------

/** Die Spitze der Tülle, vom Griff der Kanne aus, und so weit kippt er sie. */
export const SPOUT: V3 = [0, -2, 52];
const TIPS = 0.44;
/** Ab diesem `pour` läuft Wasser aus der Tülle. */
export const FLOWS = 0.72;
/**
 * Er giesst: Er beugt sich aus der Hüfte vor, und die Tülle geht erst über die
 * Erde (`at`), dann erst kippt die Kanne. `pour` führt ihn von der gehaltenen
 * Kanne (0) bis zum Giessen (1). Er hält sie oben am Henkel.
 */
export function watering(look: Look, time: number, { at, pour, side = at[0] >= 0 ? 1 : -1 }: { at: V3; pour: number; side?: -1 | 1 }) {
  const { pose } = look, other = -side as -1 | 1, over = ease(pour, 0, 0.5), tips = ease(pour, 0.56, 1), pitch = -0.2 * (1 - over) + TIPS * tips, sways = 0.8 * wave(time, 2.3) * tips;
  const put = (foot: -1 | 1, x: number, z: number, aside: number) => Object.assign(pose, foot < 0 ? { lfx: -x, lfz: z, lfw: -aside } : { rfx: x, rfz: z, rfw: aside });
  put(side, 14.5, 8, 0.2); put(other, 16, -7, 0.55);
  Object.assign(pose, {
    hip: -2.6 - 1.8 * over, hipX: side * 1.5 * over, hipZ: -5.5 * over, hips: -0.06 * side, twist: -side * (0.08 + 0.2 * over), lean: 0.05 + 0.24 * over + 0.05 * tips, sway: 0.02 * side * over, tilt: -0.05 * side * over,
    breath: 0.015 * wave(time, 3.8), tailUp: 0.5 + 0.5 * over, tailA: 0.5 * wave(time, 3.1), tailB: 0.5 * wave(time, 3.1, -0.16),
  });
  // Wo die Spitze ist, und von dort zurück zum Griff.
  const tip = between([side * 27, 76, 80], add(at, [0, 6 + sways * 0.4, -2 + sways]), over), x = side * 23, aside = Math.asin(clamp((tip[0] - x) / 52, -0.7, 0.7)), can = turn(pitch, aside, 0), grip = sub(tip, direction(can, SPOUT));
  const wrist = grasp(look, side, grip, direction(can, [-side, 0, 0]), direction(can, [0, -1, 0]), "haelt", { elbow: 0.45 + 0.15 * (1 - tips) });
  bring(pose, other, [43, 46 + 4 * over, 2 - 7 * over], 1, { elbow: -0.1 });
  look.fixed = side < 0 ? [wrist, null] : [null, wrist];
  look.aim = { side, at: tip, on: over }; look[nameOf(other)] = "ruht";
  watch(pose, between(tip, at, over));
  look.face = tips > 0.5 ? "freut" : "bereit";
}

// --- Was er dabei in den Händen hat --------------------------------------------------------------

export type Prop = { name: "buch" | "zeitung" | "pinsel" | "palette" | "kanne"; model: M4 };
/**
 * Was er gerade hält und wo es ist, aus dem fertigen Look nach `Motion.update`, in
 * denselben Massen wie `handsOf` und `padFrame`. `what` ist, was er tut. So müssen
 * die Dinge gebaut sein:
 * - buch, zeitung: aufgeschlagen, die Mitte im Ursprung, x nach rechts, y die Seite
 *   hinauf, die Seiten schauen nach -z (zu ihm). Grösse: `PAGES`.
 * - pinsel: längs der z-Achse, gehalten im Ursprung, die Spitze bei z = `BRUSH`.
 * - palette: die Mitte im Ursprung, die Farben oben (+y), z von ihm weg; gut 38 breit und 28 tief.
 * - kanne: der Henkel im Ursprung, längs der z-Achse, die Spitze der Tülle bei `SPOUT`.
 */
export function propsOf(look: Look, time: number, what: "liest" | "zeitung" | "malt" | "giesst", hands = handsOf(look)): Prop[] {
  if (what === "liest" || what === "zeitung") { const print = what === "liest" ? "buch" : "zeitung"; return [{ name: print, model: pagesIn(hands, print, leafing(time, print).turn) }]; }
  const { aim, pose } = look;
  if (!aim) return [];
  const hand = hands[aim.side < 0 ? 0 : 1], held = hands[aim.side < 0 ? 1 : 0], grip = point(hand, HOLD), to = direction(turn(0, pose.yaw, 0), aim.at), way = sub(to, grip), far = length(way), flat = Math.hypot(way[0], way[2]);
  const pointed = (lift: number) => chain(move(grip[0], grip[1], grip[2]), turn(lift - Math.atan2(way[1], flat), Math.atan2(way[0], way[2]), 0));
  if (what === "giesst") return [{ name: "kanne", model: pointed(Math.atan2(SPOUT[1], SPOUT[2])) }];
  // Liegt die Spitze auf, dann genau dort: Den Rest gleicht die Länge aus.
  const long = 1 + (far / BRUSH - 1) * ease(aim.on, 0.5, 1);
  return [{ name: "pinsel", model: multiply(pointed(0), stretch(1, 1, long)) }, { name: "palette", model: chain(held, frame([0, HOLD[1] + 5, HOLD[2] + 1], [0, 0, 1], [0, 1, 0])) }];
}
/** Das Blatt, das er gerade umschlägt: gebaut vom Falz (x = 0) bis zum rechten Rand, die Seite nach -z. Sonst null. */
export function leafOf(look: Look, time: number, what: Print, hands = handsOf(look)): M4 | null {
  const { turn: t } = leafing(time, what);
  if (t < 0.12 * LANDS || t > 0.66 * LANDS) return null;
  const [x, , z] = leafHand(what, t), pages = pagesIn(hands, what, t);
  return chain(pages, move(0, 0, -1.6), turn(0, Math.atan2(-z, x), 0), stretch(Math.hypot(x, z) / (PAGES[what].wide / 2), 1, 1));
}
/** Zwischen beiden Händen. Blättert die rechte um, bleibt es so in der linken liegen. */
function pagesIn([left, right]: readonly [M4, M4], what: Print, leaf: number): M4 {
  const { both, alone } = (fits[what] ??= fit(what)), free = ease(leaf, 0, 0.1) * (1 - ease(leaf, 0.92, 1)), together = multiply(betweenHands(left, right, what), both);
  if (free === 0) return together;
  const own = multiply(left, alone), mix = (axis: number): V3 => between([together[axis], together[axis + 1], together[axis + 2]], [own[axis], own[axis + 1], own[axis + 2]], free);
  return frame(mix(12), mix(4), mix(8));
}
function betweenHands(left: M4, right: M4, what: Print): M4 {
  // Beim Buch schauen die Handflächen zu ihm, bei der Zeitung zeigen die Finger von ihm weg.
  const axis: V3 = what === "buch" ? [0, 0, -1] : [0, 1, 0], [a, b] = [point(left, HOLD), point(right, HOLD)], ahead = add(direction(left, axis), direction(right, axis));
  return frame(between(a, b, 0.5), cross(ahead, sub(b, a)), ahead);
}
/** Wie die Seiten zu den Händen liegen, einmal nachgerechnet, wenn er still hält. */
const fits: Partial<Record<Print, { both: M4; alone: M4 }>> = {};
function fit(what: Print): { both: M4; alone: M4 } {
  const look = lookAt({ mood: "bereit", trick: null, since: 0, lasts: 1, time: 0, walk: 0, step: 0, pace: 0, facing: 1, gaze: { x: 0, y: 0 } });
  let time = 0;
  while (leafing(time, what).turn > 0) time += 0.5;
  Object.assign(look.pose, { yaw: 0, x: 0, y: 0, z: 0 });
  reading(look, time, { what });
  const pages = pagesAt(what, 0), [left, right] = handsOf(look), inside = (m: M4): M4 => { const axis = (from: number) => undo(m, [pages[from] + m[12], pages[from + 1] + m[13], pages[from + 2] + m[14]]); return frame(undo(m, [pages[12], pages[13], pages[14]]), axis(4), axis(8)); };
  return { both: inside(betweenHands(left, right, what)), alone: inside(left) };
}
