import { bring, holdPad, lay, SIDES, type Look, type Pose } from "@/figur3d/haltung";
import { clamp, ease, type V3 } from "@/figur3d/mathe";
import { trunkOf } from "@/figur3d/rumpf";
import { sitting } from "@/figur3d/taetigkeit";

/**
 * Er spielt: am Rechner mit Maus und Tastatur oder mit dem Controller. Was im
 * Spiel geschieht, kommt als `Play` herein, und wo Tasten, Maus und Schirm sind,
 * als `PlayPlace`. Beides gibt der Aufrufer, hier steht kein Ort fest: So passt
 * dieselbe Haltung an jeden Tisch. Orte wie in `taetigkeit.ts`: in seinen Massen,
 * gerade vor ihm, der Ursprung auf dem Polster.
 *
 * Seine rechte Hand ist die mit der Maus. Von vorn gesehen ist das die linke
 * Seite, deshalb heisst sie hier `-1`.
 */
export type Play = {
  /** Wohin er zieht (-1 nach seinem links, 1 nach rechts), und wie knapp es ist (0 bis 1). */ lane: number; tight: number;
  /** Wo die Maus auf der Unterlage ist (-1 bis 1, nach rechts und zu ihm hin), wie frisch der letzte Klick, und wie weit W A S D unten sind. */ mouse: { x: number; y: number }; click: number; keys: readonly [number, number, number, number];
  /** Jubel, Zusammensacken, Zucken (0 bis 1), und ob er gerade wirklich spielt. */ cheer: number; slump: number; flinch: number; busy: number;
};
export const CALM: Play = { lane: 0, tight: 0, mouse: { x: 0, y: 0 }, click: 0, keys: [0, 0, 0, 0], cheer: 0, slump: 0, flinch: 0, busy: 0 };
export type PlayPlace = {
  /** Die Mitte des Schirms. */ screen: V3; /** Die Oberseite von W A S D, und wo die Maus in Ruhe liegt; fehlt beides, hält er den Controller. */ keys?: V3; mouse?: V3;
  /** So weit lenkt die Maus aus der Mitte aus. */ roam?: number;
};
/** Wie er sich dabei uns zuwendet, wenn man ihn anspricht: `share` 0 bis 1, `side` über welche Schulter (1: seine linke), `gaze` der Zeiger. */
export type Aside = { share: number; side: -1 | 1; gaze?: { x: number; y: number };
  /** So weit macht sein Kopf den Schirm frei, zur Seite und nach hinten: Er lehnt sich aus dem Bild, die Hand geht von den Tasten. */ duck?: { x: number; z: number } };

/** Das Spiel meldet sich zehnmal je Sekunde, sein Körper braucht jedes Bild: Alles geht weich dorthin, der Klick schnell. */
export function follow(now: Play, next: Play, dt: number): Play {
  const near = (from: number, to: number, rate: number) => from + (to - from) * (1 - Math.exp(-dt * rate));
  return {
    lane: near(now.lane, next.lane, 7), tight: near(now.tight, next.tight, 3), mouse: { x: near(now.mouse.x, next.mouse.x, 11), y: near(now.mouse.y, next.mouse.y, 11) }, click: near(now.click, next.click, next.click > now.click ? 40 : 16),
    keys: now.keys.map((key, n) => near(key, next.keys[n], 22)) as unknown as Play["keys"], cheer: near(now.cheer, next.cheer, 9), slump: near(now.slump, next.slump, 5), flinch: near(now.flinch, next.flinch, next.flinch > now.flinch ? 30 : 9), busy: near(now.busy, next.busy, 6),
  };
}

const wave = (time: number, period: number, shift = 0) => Math.sin((time / period + shift) * Math.PI * 2);
const chance = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const bump = (t: number) => Math.sin(Math.PI * clamp(t, 0, 1)) ** 2;

/** So hoch sind seine Augen über dem Polster. */
const EYES = 96;
/** Wo der Schirm für seinen Blick ist: zur Seite und nach unten, im Bogenmass. */
const aimAt = ([x, y, z]: V3) => ({ aside: Math.atan2(x, Math.max(20, z)), down: Math.atan2(EYES - y, Math.hypot(x, z)) });
/** Maus und Tastatur: Das Gelenk liegt so weit über und hinter dem, was die Finger treffen. */
const WRIST = { keys: { above: 8.6, before: 14 }, mouse: { above: 10.2, before: 9 } };
/** Jubel: Beide Fäuste gehen neben dem Kopf hoch, nie davor. */
const UP: V3 = [62, 114, 9];

/** Der Körper beim Spielen: Er schaut auf den Schirm, geht in Kurven mit, beugt sich vor, wenn es knapp wird, reckt sich beim Sieg und sackt bei einer Niederlage in sich zusammen. */
function body(pose: Pose, time: number, play: Play, screen: V3, { share, side, gaze, duck = { x: 0, z: 0 } }: Aside, sways: number) {
  const { lane, tight, cheer, slump, flinch, busy } = play, { aside, down } = aimAt(screen), calm = (1 - cheer) * (1 - share), sunk = slump * (1 - share), here = 1 - share;
  // Ab und zu wandert der Blick an den Rand des Schirms: zur Karte, zum Stand.
  const slot = Math.floor(time / 2.7), glance = calm * busy * bump((time - slot * 2.7 - 1.1 * chance(slot + 3)) / 1.3) * (chance(slot + 11) < 0.55 ? 1 : 0), to = chance(slot + 19) < 0.5 ? -1 : 1;
  const lean = 0.1 + 0.2 * tight * calm - 0.1 * cheer - 0.07 * flinch * calm + 0.15 * sunk - 0.05 * share + duck.z / 82;
  Object.assign(pose, {
    hipX: 1.2 * lane * calm + 0.16 * duck.x, hipZ: -3 - 3 * tight * calm + 3 * sunk, hips: -0.02 * lane * calm, hip: pose.hip - 3 * sunk, sway: sways * lane * calm + 0.02 * wave(time, 5.3) * here - duck.x / 82, twist: -0.09 * lane * calm + 0.5 * side * share, lean,
    tilt: (0.08 * lane + 0.03 * wave(time, 6.1)) * calm + 0.07 * sunk + 0.06 * side * share - duck.x / 150, turn: (clamp(aside, -0.7, 0.7) * 0.8 - 0.07 * lane * calm + 0.05 * glance * to) * here + 0.95 * side * share + 0.2 * (gaze?.x ?? 0) * share,
    nod: (clamp(down, -0.25, 0.5) * 0.62 - 0.7 * Math.max(0, lean - 0.1) + 0.03 * glance) * here - 0.16 * cheer + 0.4 * sunk - 0.05 * flinch * calm - 0.04 * share, eyeX: (-4 * lane * calm + 4 * glance * to) * here + 6 * side * share, eyeY: (clamp(down * 7, -3, 4) + 2 * glance) * here,
    breath: (0.016 + 0.01 * tight) * wave(time, 3.6 - 1.2 * tight) + 0.03 * sunk * wave(time, 2.4),
    // Den Schwanz sieht man von hinten am besten: Er lenkt mit, peitscht beim Jubeln und hängt nach einer Niederlage.
    tailA: 1.15 * lane * calm + 0.25 * wave(time, 3.1) * here + 1.1 * cheer * wave(time, 0.42), tailB: 1.05 * lane * calm + 0.25 * wave(time, 3.1, -0.16) + 1.1 * cheer * wave(time, 0.42, -0.2), tailUp: 0.8 + 0.3 * tight * calm + 0.4 * cheer - 0.9 * sunk,
  });
}
const faceOf = ({ cheer, slump, tight, busy }: Play, time: number): Look["face"] => (cheer > 0.3 ? "freut" : slump > 0.35 ? "bereit" : tight > 0.45 && busy > 0.5 ? "arbeitet" : time % 11 > 8.5 ? "freut" : "bereit");

/** Maus und Tastatur. Gibt zurück, wo die Maus gerade liegt (ihre Mitte auf der Unterlage), damit sie mit der Hand geht. */
export function mousing(look: Look, time: number, play: Play, place: PlayPlace, away: Aside = { share: 0, side: 1 }): V3 {
  sitting(look, time); const { pose } = look, { screen, keys = [19, 28, 42], mouse: rest = [-20, 28, 41], roam = 6 } = place, { mouse, click, cheer, slump, busy } = play, [w, a, s, d] = play.keys;
  body(pose, time, play, screen, away, 0.06);
  const at: V3 = [rest[0] - roam * clamp(mouse.x, -1, 1), rest[1], rest[2] - 0.7 * roam * clamp(mouse.y, -1, 1)], trunk = trunkOf(pose), fixed: (V3 | null)[] = [null, null];
  const puts = (side: -1 | 1, wrist: V3, palm: V3, ahead: V3, elbow: number) => { const [x, y, z] = trunk.back(wrist); bring(pose, side, [side * x, y, z], 1, { elbow }); lay(pose, side, palm, ahead); fixed[side < 0 ? 0 : 1] = wrist; };
  const { x: dx, z: dz } = away.duck ?? { x: 0, z: 0 }, gone = ease(Math.hypot(dx, dz), 0, 18);
  // Die Maushand liegt rund auf der Maus und geht mit ihr, der Zeigefinger klickt.
  puts(-1, [at[0] - 1, at[1] + WRIST.mouse.above, at[2] - WRIST.mouse.before], [0.1, -1, 0.05], [0.06, -0.3, 1], 0.5);
  // Die andere wohnt auf W A S D: Nach vorn streckt sie sich, zurück krümmt sie sich, zur Seite rollt sie. Dazwischen drückt sie mal eine der Zahlen darüber.
  const slot = Math.floor(time / 0.9), reach = busy * (chance(slot + 71) < 0.4 ? bump((time / 0.9 - slot) / 0.4) : 0), side = d - a;
  puts(1, [keys[0] - 0.8 * side, keys[1] + WRIST.keys.above - 0.4 * (w + s) + 0.5 * reach, keys[2] - WRIST.keys.before + 1.1 * w - 1.1 * s + 2.4 * reach], [0, -1, 0.06], [-0.14, -0.04, 1], 0.55);
  // Macht er den Schirm frei, legt er sie auf den Oberschenkel.
  if (gone > 0.02) { const [x, y, z] = trunk.back([17, 23.5, 25]); fixed[1] = null; bring(pose, 1, [x, y, z], gone, { elbow: 0.25 }); }
  const pushes = Math.max(w, a, s, d, reach * 0.9) * (1 - gone);
  Object.assign(look, { left: "tippt", right: "tippt", fixed, face: faceOf(play, time), taps: [{ base: 0.4 * click, middle: 0.22 * click, roll: 0.5 * click, bend: 0.03 * click }, { base: 0.5 * pushes - 0.25 * reach, middle: 0.25 * s - 0.2 * w, roll: 0.6 * side, over: 0.25 * bump((time % 3.1) / 0.3) * busy, bend: 0.05 * pushes }] });
  lifts(look, time, cheer, slump); return at;
}

/** Der Controller: beide Hände daran, die Daumen arbeiten, und er lenkt mit dem ganzen Oberkörper. */
export function padding(look: Look, time: number, play: Play, place: PlayPlace, away: Aside = { share: 0, side: 1 }) {
  sitting(look, time); const { pose } = look, { lane, tight, click, cheer, slump, busy } = play;
  body(pose, time, play, place.screen, away, 0.15);
  // Links lenkt der Daumen, rechts drückt er, und zwar dann, wenn im Spiel etwas geschieht.
  const slot = Math.floor(time / 0.31), taps = busy * (chance(slot + 51) > 0.62 - 0.3 * tight ? bump(time / 0.31 - slot) : 0), push = Math.max(click, 0.7 * taps), steer = busy * (0.35 + 0.3 * Math.abs(lane));
  holdPad(pose, 1, [push, steer]); for (const [one, side] of SIDES.entries()) { pose[one ? "ry" : "ly"] += 3.4 * side * lane * (1 - cheer) + 2.5 * tight - 4.5 * slump; pose[one ? "rx" : "lx"] -= 2.4 * lane * (1 - cheer); pose[one ? "rz" : "lz"] += 1.5 * tight; }
  Object.assign(look, { left: cheer > 0.45 ? "faust" : "spielt", right: "spielt", fixed: undefined, face: faceOf(play, time), taps: [{ tipOver: 0.34 * push, over: 0.14 * push }, { tipOver: 0.22 * steer * wave(time, 0.9), over: 0.16 * lane * busy }] });
  lifts(look, time, cheer, 0);
}

/** Arme hoch: Erst lösen sich die Hände, dann gehen sie aussen am Kopf vorbei nach oben. Nach einer Niederlage rutschen sie an die Tischkante. */
function lifts(look: Look, time: number, cheer: number, slump: number) {
  const { pose } = look; if (cheer > 0.01) { if (look.fixed && cheer > 0.04) look.fixed = undefined; const wide = bump(cheer) * 8; for (const [one, side] of SIDES.entries()) bring(pose, side, [UP[0] + wide, UP[1] + 5 * wave(time, 0.36, 0.45 * one), UP[2]], ease(cheer, 0, 1), { elbow: 0.35 }); pose.hip += 2.6 * cheer * Math.abs(wave(time, 0.72)); if (cheer > 0.45 && look.left !== "spielt" && look.right !== "spielt") look.left = look.right = "faust"; }
  else if (slump > 0.3 && look.fixed) for (const [one] of SIDES.entries()) { const tap = look.taps?.[one]; if (tap) Object.assign(tap, { base: 0, middle: 0 }); }
}
