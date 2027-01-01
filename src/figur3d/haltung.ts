import type { Trick } from "@/components/nummern";
import { BONES, HEAD, JOINTS } from "@/figur3d/koerper";
import { add, between, chain, clamp, dot, ease, length, move, normal, pivot, point, sub, times, turn, undo, type M4, type V3 } from "@/figur3d/mathe";
import type { Mood } from "@/lib/plan";

/**
 * Wie Damon stehen will: aus Stimmung, Nummer und Uhrzeit werden Zahlen für
 * jedes Gelenk. Wie er dort hinkommt, steht in `bewegung.ts`. Links ist vom
 * Betrachter aus gemeint. Winkel in Bogenmass: Nicken geht nach unten, Drehen
 * nach rechts.
 */

export const REST = {
  // Die ganze Figur: Ort, Drehung um ihre Mitte, gestaucht oder gestreckt.
  x: 0, y: 0, z: 0, yaw: -0.24, pitch: 0, roll: 0, squash: 0,
  // Becken: tiefer heisst in die Knie, seitlich heisst aufs Standbein. Darüber der Oberkörper.
  hip: 0, hipX: 0, hipZ: 0, lean: 0, sway: 0, twist: 0, breath: 0,
  // Kopf, und wie weit das Lid zu ist.
  nod: 0, turn: 0, tilt: 0, lid: 0,
  // Handgelenke, wie weit die Hand seitlich kippt und wie weit sie von der Schulter weg ist.
  // In Ruhe stecken sie in der Bauchtasche.
  lx: -15, ly: 49, lz: 20, lw: 0, lFar: 0, rx: 15, ry: 49, rz: 20, rw: 0, rFar: 0,
  // Wohin die Ellbogen ausweichen: 0 nach aussen, 1 nach unten. Und wie gross die Hand ist: Was auf uns zukommt, wird grösser.
  lElbow: 0, rElbow: 0, lBig: 1, rBig: 1,
  // Füsse: seitlich, Höhe der Sohle über dem Boden, nach vorn, wie weit die Spitze sich senkt, wohin sie zeigt.
  lfx: -17.5, lfy: 0, lfz: 0, lfp: 0, lfw: -0.16, rfx: 17.5, rfy: 0, rfz: 0, rfp: 0, rfw: 0.16,
  // Der Schweif: Ansatz, Spitze, angehoben, auf welcher Seite er liegt, und wie weit er dem Körper nachhängt.
  tailA: 0, tailB: 0, tailUp: 0, tailSide: 1, tailLag: 0, tailDrop: 0,
  // Blick auf dem Schirm, in Einheiten der Zeichnung.
  eyeX: 0, eyeY: 0,
  // Beigaben, von 0 (weg) bis 1 (da). Das Jo-Jo hängt an der linken Hand, unter 0 an der rechten.
  cap: 0, phones: 0, keys: 0, gum: 0, drop: 0, yoyo: 0, stars: 0,
};
export type Pose = typeof REST;
export type Hand = "fist" | "open" | "point";
export type Face = Mood | "redet" | "gaehnen" | "kaugummi" | "freut" | "niesen" | "schwindlig" | "schoner" | "blinzelt" | "staunt";

export type Moment = {
  mood: Mood;
  trick: Trick | null;
  /** Sekunden, seit die Nummer oder die Stimmung läuft. */
  since: number;
  /** Wie lange die Nummer dauert. */
  lasts: number;
  time: number;
  /** Läuft er gerade? 1 nach rechts, -1 nach links, 0 steht er. */
  walk: -1 | 0 | 1;
  /** Wie viele Doppelschritte er dabei schon gemacht hat, und wie eilig er es hat (0 bis 1). */
  step: number;
  pace: number;
  /** Wohin er sich in Ruhe wendet: -1 nach links, 1 nach rechts. */
  facing: -1 | 1;
  /** Wohin er schaut, von -1 bis 1; nach unten ist positiv. */
  gaze: { x: number; y: number };
};
export type Look = {
  pose: Pose; face: Face; left: Hand; right: Hand;
  /** Mitten im Sprung: Höhe und Knie gehorchen der Schwerkraft, nicht den Federn. */
  leap?: boolean;
  /** Die Füsse hängen am Körper statt am Boden: im Sitzen, im Salto. */
  free?: boolean;
  /** Er dreht sich auf dem Ballen, ohne umzutreten. */
  spin?: boolean;
  /** Wohin die Ellbogen zeigen, links und rechts. Ohne Angabe folgen sie der Haltung. */
  elbows?: readonly [V3, V3];
};

const wave = (time: number, period: number, shift = 0) => Math.sin((time / period + shift) * Math.PI * 2);
/** Hinauf und wieder herunter, zwischen `from` und `to`. */
const hump = (t: number, from: number, rise: number, fall: number, to: number) => Math.min(ease(t, from, rise), 1 - ease(t, fall, to));
/** Zufall, der für dieselbe Zahl immer gleich ausfällt. */
const chance = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// --- Springen --------------------------------------------------------------------
/** Fallbeschleunigung in Einheiten je Sekunde²: etwas leichter als auf der Erde, er ist ja klein. */
const FALL = 1500;
/** So lange ist er in der Luft, wenn er so hoch springt. */
export const airtime = (height: number) => Math.sqrt((8 * height) / FALL);
type Leap = { y: number; /** 1 tief in den Knien, unter 0 gestreckt. */ knees: number; toes: number; /** Arme: -1 hinten, 1 oben. */ swing: number };

/** Ein Sprung wie in echt: in die Knie, über die Zehen hinaus, freier Fall, abfedern. */
export function leapAt(since: number, height: number, down = 0.24): Leap {
  const fly = airtime(height), out = since - down, back = out - fly, deep = clamp(height / 33, 0.6, 1.3);
  if (out < 0) {
    // Je höher hinaus, desto tiefer geht er vorher hinunter. Die Beine strecken sich immer schneller, bis er abhebt.
    const t = clamp(since / down, 0, 1), push = clamp((t - 0.6) / 0.4, 0, 1) ** 2;
    return { y: 0, knees: deep * ease(t, 0, 0.6) - (deep + 0.25) * push, toes: ease(t, 0.74, 1), swing: 2 * ease(t, 0.56, 1) - ease(t, 0, 0.52) };
  }
  if (back < 0) {
    const t = out / fly;
    return { y: 4 * height * t * (1 - t), knees: 0.5 * Math.sin(Math.PI * t) - 0.25 * (1 - t), toes: 1 - 0.65 * ease(t, 0.15, 0.95), swing: 1 - 0.3 * ease(t, 0.55, 1) };
  }
  // Die Beine fangen ihn ab, am tiefsten kurz nach dem Aufkommen.
  const soft = back / 0.085;
  return { y: 0, knees: deep * soft * Math.exp(1 - soft), toes: 0.35 * (1 - ease(back, 0, 0.07)), swing: 0.7 * (1 - ease(back, 0.02, 0.42)) };
}

/** Die Arme beim Schwungholen: hinten, seitlich oder oben. */
function swingArms(pose: Pose, swing: number, share = 1) {
  const at = (from: V3, to: V3) => between(from, to, Math.abs(swing));
  const [x, y, z] = at([42, 50, 10], swing < 0 ? [37, 52, -24] : [68, 99, 12]);
  const mix = (value: number, goal: number) => value + (goal - value) * share;
  Object.assign(pose, { lx: mix(pose.lx, -x), ly: mix(pose.ly, y), lz: mix(pose.lz, z), rx: mix(pose.rx, x), ry: mix(pose.ry, y), rz: mix(pose.rz, z), lElbow: mix(pose.lElbow, 0.4), rElbow: mix(pose.rElbow, 0.4) });
}
function jump(pose: Pose, { y, knees, toes, swing }: Leap, arms = 1) {
  const bent = Math.max(0, knees);
  Object.assign(pose, { y, hip: -11 * knees, lean: pose.lean + 0.3 * bent, nod: pose.nod - 0.2 * bent + 0.06 * swing, lfp: 0.6 * toes, rfp: 0.6 * toes });
  swingArms(pose, swing, arms);
}

// --- Stimmungen -------------------------------------------------------------------
/** Wer steht, steht nie ganz still: Er atmet, verlagert das Gewicht und schaut mal hierhin, mal dorthin. */
function stand({ time, gaze }: Moment): Pose {
  const pose: Pose = { ...REST }, slot = Math.floor(time / 2.6 + 0.35 * Math.sin(time * 0.8));
  const idle = gaze.x === 0 && gaze.y === 0 && chance(slot) > 0.42;
  const x = idle ? (chance(slot + 0.3) - 0.5) * 0.7 : gaze.x, y = idle ? (chance(slot + 0.7) - 0.6) * 0.4 : gaze.y;
  // Standbein und Spielbein: lange auf dem einen, dann auf dem anderen.
  const on = Math.tanh(2.8 * Math.sin((time / 15 + 0.22 * Math.sin(time / 6)) * Math.PI * 2));
  Object.assign(pose, {
    breath: 0.013 * wave(time, 3.6), tailA: wave(time, 3.4), tailB: wave(time, 3.4, -0.16),
    turn: 0.5 * x, nod: 0.3 * y + 0.02 * wave(time, 3.6, -0.1), twist: 0.15 * x, eyeX: 5.5 * x, eyeY: 4.5 * y,
    hipX: 3.8 * on, sway: 0.042 * on, tilt: -0.035 * on + 0.06 * x, hip: -0.7 * Math.abs(on),
    lfp: 0.3 * Math.max(0, on), lfz: 2.5 * Math.max(0, on), rfp: 0.3 * Math.max(0, -on), rfz: 2.5 * Math.max(0, -on),
    ly: 49 + 0.7 * wave(time, 3.6), ry: 49 + 0.7 * wave(time, 3.6),
  });
  return pose;
}

/** Die Haltung zur Stimmung, ohne Nummer. */
function moodPose(moment: Moment): Look {
  const pose = stand(moment), { mood, time, since } = moment;
  switch (mood) {
    case "bereit":
      return { pose, face: "bereit", left: "fist", right: "fist" };
    case "arbeitet": {
      // Die Hände tippen im Wechsel auf der schwebenden Tastatur, der Blick wandert Zeile für Zeile mit.
      const line = (time / 1.3) % 1;
      Object.assign(pose, { lx: -17, ly: 59 + 4.5 * wave(time, 0.2), lz: 33, rx: 17, ry: 59 + 4.5 * wave(time, 0.2, 0.5), rz: 33, keys: 1, lean: 0.09, nod: 0.14 + 0.02 * wave(time, 0.4), yaw: -0.16, turn: -0.07 + 0.15 * ease(line, 0, 0.85), hipX: 0, sway: 0, tilt: 0, eyeX: 0, eyeY: 0 });
      return { pose, face: "arbeitet", left: "fist", right: "fist" };
    }
    case "erinnert":
      // Er ruft und winkt mit links; das Gewicht liegt auf dem anderen Bein.
      Object.assign(pose, { lx: -67 + 5 * wave(time, 0.7), ly: 93, lz: 14, lw: -0.34 + 0.5 * wave(time, 0.7, -0.12), lElbow: 0.75, tilt: 0.09, hipX: 4.5, sway: 0.075, hip: -1.2 - 1.2 * wave(time, 0.7), nod: pose.nod - 0.05 + 0.045 * wave(time, 0.7, 0.1), lfp: 0.3, lfz: 2, rfp: 0, rfz: 0, tailUp: 0.6, tailA: 1.3 * wave(time, 1.4), tailB: 1.3 * wave(time, 1.4, -0.16) });
      return { pose, face: "erinnert", left: "open", right: "fist" };
    case "fertig": {
      // Er springt vor Freude, mal eine Spur nach links, mal nach rechts.
      const beat = 1.12, at = since % beat, side = Math.floor(since / beat) % 2 ? 1 : -1, leap = leapAt(at, 31, 0.24), air = leap.y / 31;
      Object.assign(pose, { hipX: 0, sway: 0, tilt: 0.07 * side * air, lfz: 0, rfz: 0, nod: -0.1, turn: 0, twist: 0.12 * side * air, yaw: -0.1 + 0.14 * side, tailUp: 1, eyeX: 0, eyeY: 0 });
      // Die Arme bleiben oben und gehen nur zum Schwungholen herunter.
      jump(pose, { ...leap, swing: 0.45 + 0.55 * leap.swing });
      const [near, far] = side < 0 ? (["lfz", "rfz"] as const) : (["rfz", "lfz"] as const);
      pose[near] = -5 * air;
      pose[far] = -15 * air;
      pose[side < 0 ? "rfy" : "lfy"] = 8 * air;
      Object.assign(pose, { lw: -0.22 + 0.25 * wave(time, 0.45), rw: 0.22 - 0.25 * wave(time, 0.45) });
      return { pose, face: "fertig", left: "open", right: "open", leap: true };
    }
    case "schlaeft":
      // Er sitzt, die Beine ausgestreckt, und nickt mit dem Atem.
      Object.assign(pose, { hip: -18.5, hipX: 0, sway: 0, lfx: -21, lfz: 50, lfp: -1.16, rfx: 21, rfz: 53, rfp: -1.24, lean: 0.05, nod: 0.2 + 0.05 * wave(time, 4.4), turn: 0, twist: 0, tilt: -0.1, breath: 0.022 * wave(time, 4.4), cap: 1, drop: 0.55 + 0.45 * wave(time, 4.4, -0.2), yaw: -0.2, tailA: 0.5 * wave(time, 7), tailB: 0.5 * wave(time, 7, -0.1), tailUp: -1.1, eyeX: 0, eyeY: 0 });
      return { pose, face: "schlaeft", left: "fist", right: "fist", free: true };
  }
}

// --- Nummern -------------------------------------------------------------------------
/** Wann die Faust die Scheibe trifft, in Sekunden. */
export const KNOCKS = [0.96, 1.2, 1.44, 2.04, 2.28];
const SALTO = { height: 84, down: 0.3 };

/** Je enger er sich zusammenrollt, desto schneller dreht er sich: der Winkel über die Flugzeit, von 0 bis 1. */
const ROLL = (() => {
  const steps = 40, sums = [0];
  for (let step = 0; step < steps; step += 1) sums.push(sums[step] + 1 / (1 - 0.68 * tuckAt((step + 0.5) / steps)));
  return sums.map((sum) => sum / sums[steps]);
})();
function tuckAt(t: number) { return hump(t, 0.06, 0.34, 0.6, 0.9); }
const rollAt = (t: number) => { const at = clamp(t, 0, 1) * (ROLL.length - 1), low = Math.min(Math.floor(at), ROLL.length - 2); return ROLL[low] + (ROLL[low + 1] - ROLL[low]) * (at - low); };

/** Was eine Nummer daran ändert. `t` läuft von 0 bis 1. */
const TRICKS: Record<Trick, (pose: Pose, t: number, moment: Moment) => Partial<Omit<Look, "pose">> | void> = {
  umsehen(pose, t, { time }) {
    // Erst gehen die Augen, dann der Kopf, zuletzt die Schultern. Auf dem weiten Weg nach rechts sinkt das Kinn.
    const eyes = -hump(t, 0, 0.03, 0.4, 0.43) + hump(t, 0.42, 0.45, 0.88, 0.91), head = -hump(t, 0.03, 0.1, 0.42, 0.48) + hump(t, 0.45, 0.54, 0.9, 0.97), body = -hump(t, 0.07, 0.17, 0.45, 0.52) + hump(t, 0.48, 0.6, 0.92, 1);
    const peek = 0.1 * hump(t, 0.22, 0.25, 0.4, 0.43) * -1 + 0.1 * hump(t, 0.68, 0.71, 0.88, 0.91);
    Object.assign(pose, { eyeX: 9 * eyes, eyeY: -2 * Math.abs(eyes), turn: (head < 0 ? 0.56 : 0.78) * head + peek, twist: 0.26 * body, nod: -0.07 * Math.abs(head) + 0.16 * hump(t, 0.43, 0.47, 0.5, 0.56), tilt: -0.07 * head + 0.02 * wave(time, 2.3), hipX: 4 * body, sway: 0.03 * body });
  },
  dom(pose, t, { time }) {
    // Er tritt um, schaut zum Dom hinauf, zeigt hin und sieht über die Schulter, ob wir auch schauen. Von dort dreht er sich ganz zurück: Der Kopf ist schon da, der Körper kommt nach.
    const away = t > 0.02 && t < 0.69, there = hump(t, 0.25, 0.34, 0.64, 0.72), show = hump(t, 0.38, 0.45, 0.6, 0.67), back = away ? ease(t, 0.47, 0.52) : 0;
    Object.assign(pose, { yaw: away ? pose.yaw + 2.8 : pose.yaw, turn: away ? 0.12 * there * wave(time, 2.4) * (1 - back) - 1.34 * back : pose.turn, nod: -0.2 * there * (1 - back) + 0.02 * back, tilt: -0.1 * back, twist: -0.24 * back, lx: -15 - 42 * show, ly: 49 + 49 * show, lz: 20 + 23 * show, lElbow: 0.5 * show, lw: 0, hipX: 4 * there, sway: 0.05 * there, lfp: 0.3 * there, tailA: pose.tailA + 1.2 * there * wave(time, 0.95), tailB: pose.tailB + 1.2 * there * wave(time, 0.95, -0.16) });
    return { left: show > 0.3 ? "point" : "fist", face: t > 0.5 && t < 0.9 ? "freut" : "bereit" };
  },
  gaehnen(pose, t, { time }) {
    // Tief Luft holen, strecken bis in die Zehen, zittern, und dann fällt alles zusammen.
    const left = hump(t, 0.04, 0.3, 0.68, 0.84), right = hump(t, 0.1, 0.36, 0.7, 0.86), far = (left + right) / 2, full = hump(t, 0.34, 0.44, 0.62, 0.68), slump = hump(t, 0.72, 0.82, 0.88, 1), shake = full * Math.sin(time * 52);
    Object.assign(pose, {
      lx: -15 - 54 * left + 0.5 * shake, ly: 49 + 56 * left + 5 * full, lz: 20 - 24 * left, rx: 15 + 54 * right - 0.5 * shake, ry: 49 + 56 * right + 1 * full, rz: 20 - 24 * right, lElbow: -0.25 * left, rElbow: -0.25 * right,
      nod: -0.34 * far + 0.16 * slump, lean: -0.13 * far + 0.09 * slump, sway: 0.1 * hump(t, 0.3, 0.44, 0.5, 0.62) - 0.06 * hump(t, 0.5, 0.58, 0.64, 0.7), hipX: 4 * full, hip: 1.5 * full - 3.5 * slump, tilt: 0.08 * full, turn: 0, breath: 0.05 * hump(t, 0, 0.3, 0.55, 0.78),
      lfp: 0.42 * full, rfp: 0.42 * full, lfz: 0, rfz: 0, tailUp: 1.2 * far,
    });
    return { face: "gaehnen", left: left > 0.5 ? "open" : "fist", right: right > 0.5 ? "open" : "fist" };
  },
  kaugummi(pose, t, { time }) {
    const size = t < 0.84 ? 0.36 * ease(t, 0.3, 0.46) - 0.05 * ease(t, 0.46, 0.52) + 0.44 * ease(t, 0.52, 0.66) - 0.07 * ease(t, 0.66, 0.72) + 0.42 * ease(t, 0.72, 0.84) : 0;
    const shock = hump(t, 0.84, 0.855, 0.88, 0.97), blow = hump(t, 0.3, 0.4, 0.8, 0.84);
    // Beim Pusten hebt er sich auf die Zehen; platzt sie, fährt er zusammen.
    Object.assign(pose, { gum: size, nod: 0.03 * wave(time, 0.72) * (t < 0.3 ? 1 : 0) - 0.05 * blow - 0.3 * shock, lean: 0.03 * blow - 0.13 * shock, hip: 1.2 * blow - 4.5 * shock, lfp: 0.3 * blow, rfp: 0.3 * blow, lfz: 0, rfz: 0, lx: -15 - 26 * shock, ly: 49 + 20 * shock, rx: 15 + 26 * shock, ry: 49 + 20 * shock, eyeX: 0, eyeY: 2 + 4 * ease(t, 0.3, 0.6), turn: 0.1 * ease(t, 0.2, 0.5), twist: 0 });
    return { face: shock > 0.05 ? "staunt" : "kaugummi", left: shock > 0.2 ? "open" : "fist", right: shock > 0.2 ? "open" : "fist" };
  },
  musik(pose, t, { time }) {
    // Der Takt sitzt in den Knien, der Kopf nickt eine Spur später.
    const beat = wave(time, 0.52), late = wave(time, 0.52, -0.1), side = Math.tanh(2 * wave(time, 2.08)), on = hump(t, 0.02, 0.1, 0.93, 1);
    Object.assign(pose, { phones: hump(t, 0, 0.06, 0.94, 1), hip: on * (-2.2 - 2 * beat), hipX: 5 * side * on, sway: 0.05 * side * on, nod: on * (0.1 + 0.13 * late), tilt: 0.1 * side * on, twist: 0.1 * side * on, turn: 0.12 * side * on, rx: 15 + 54 * on, ry: 49 + (47 + 2 * beat) * on, rz: 20 - 5 * on, rw: (0.1 + 0.14 * late) * on, rElbow: 0.6 * on, lx: -15 - 24 * on, ly: 49 - 3 * on + 2.5 * late * on, lz: 20 - 4 * on, rfp: on * (-0.16 - 0.16 * beat), lfp: 0, lfz: 0, rfz: 2 * on, eyeX: 0, eyeY: 0, tailA: 1.3 * wave(time, 1.04), tailB: 1.3 * wave(time, 1.04, -0.15) });
    return { face: "freut", right: on > 0.4 ? "point" : "fist" };
  },
  jojo(pose, t) {
    // Es fällt immer schneller, kehrt unten um und steigt immer langsamer. Kurz vorher zupft die Hand.
    const on = hump(t, 0, 0.08, 0.92, 1), at = (t * 5) % 1, down = at < 0.5 ? (2 * at) ** 2 : (2 - 2 * at) ** 2, tug = hump(at, 0.34, 0.5, 0.56, 0.8);
    Object.assign(pose, { lx: -15 - 35 * on, ly: 49 + (13 + 7 * tug) * on, lz: 20 + 6 * on, lw: (0.2 - 0.25 * tug) * on, lElbow: 0.3 * on, yoyo: on * (0.1 + 0.9 * down), turn: -0.3 * on, nod: (0.14 + 0.13 * down) * on, twist: -0.1 * on, eyeX: -5 * on, eyeY: (3 + 4 * down) * on, hipX: 3.5 * on, sway: 0.04 * on, hip: -1.5 * tug * on });
  },
  schoner(pose, t, { time }) {
    // Im Ruhezustand sackt er nach und nach zusammen. Dann fährt er hoch.
    const since = clamp((t - 0.87) * 6.8, 0, 1), leap = leapAt(since + 0.16, 13, 0.16), slack = ease(t, 0, 0.12) * (1 - ease(t, 0.865, 0.875)), startled = t > 0.87 ? 1 - ease(t, 0.95, 1) : 0;
    Object.assign(pose, { lx: -36, ly: 34, lz: 4 + 3 * wave(time, 2.6), rx: 36, ry: 34, rz: 4 - 3 * wave(time, 2.6), nod: 0.24 * slack, tilt: -0.1 * slack, turn: 0, twist: 0, lean: 0.1 * slack, hip: -2 * slack, hipX: 2.5 * wave(time, 5.2), sway: 0.03 * wave(time, 5.2), eyeX: 0, eyeY: 0 });
    if (startled > 0) { Object.assign(pose, { lfz: 0, rfz: 0, hipX: 0, sway: 0 }); jump(pose, { ...leap, swing: 0.62 * startled }); }
    return { face: startled > 0 ? "staunt" : "schoner", left: startled > 0.3 ? "open" : "fist", right: startled > 0.3 ? "open" : "fist", leap: startled > 0 };
  },
  niesen(pose, t) {
    // Ha… ha… hatschi! Der ganze Körper schnellt nach vorn, es wirft ihn einen Schritt zurück, danach schüttelt er sich.
    const back = 0.5 * hump(t, 0.05, 0.15, 0.22, 0.28) + hump(t, 0.28, 0.44, 0.575, 0.6), out = hump(t, 0.585, 0.612, 0.66, 0.79), shake = hump(t, 0.8, 0.83, 0.92, 0.97) * Math.sin((t - 0.8) * 100);
    Object.assign(pose, { nod: -0.42 * back + 0.5 * out, lean: -0.16 * back + 0.42 * out, hip: 1.5 * back - 7 * out, z: -9 * ease(t, 0.6, 0.66) + 9 * ease(t, 0.9, 1), turn: 0.3 * shake, twist: 0.08 * shake, tilt: 0.05 * shake, lx: -15 - 24 * back - 27 * out, ly: 49 + 15 * back + 3 * out, lz: 20 - 2 * back - 50 * out, rx: 15 + 24 * back + 27 * out, ry: 49 + 15 * back + 3 * out, rz: 20 - 2 * back - 50 * out, lElbow: 0.3 * back, rElbow: 0.3 * back, lfp: 0.35 * back, rfp: 0.35 * back, lfz: 0, rfz: 0, hipX: 0, sway: 0, breath: 0.045 * back, eyeX: 0, eyeY: 0, tailUp: 1.4 * out + 0.5 * back });
    return { face: t > 0.8 ? "bereit" : "niesen", left: out > 0.3 ? "open" : "fist", right: out > 0.3 ? "open" : "fist" };
  },
  klopfen(pose, t, { since }) {
    // Er tritt heran, beugt sich vor und klopft von innen an die Scheibe: dreimal, und noch zweimal.
    const near = hump(t, 0.02, 0.2, 0.84, 0.98), knock = Math.max(...KNOCKS.map((at) => 1 - clamp(Math.abs(since - at) / 0.1, 0, 1)));
    Object.assign(pose, { lean: 0.1 * near, nod: -0.11 * near + 0.05 * knock, yaw: pose.yaw * (1 - 0.7 * near), z: 26 * ease(t, 0, 0.16) * (1 - ease(t, 0.84, 1)), lx: -15 - 13 * near, ly: 49 + 57 * near, lz: 20 + (12 + 34 * knock) * near, lw: 0, lElbow: 0.55 * near, lBig: 1 + (0.26 + 0.6 * knock) * near, tilt: 0.07 * near, hip: 0, hipX: 3 * near, sway: 0, eyeX: 0, eyeY: 2 * near, lfp: 0, rfp: 0, lfz: 0, rfz: 0, tailUp: 0.9 * near, tailA: 1.4 * wave(since, 0.5) });
    return { left: "fist" };
  },
  winken(pose, t, { time }) {
    const on = hump(t, 0, 0.14, 0.86, 1);
    Object.assign(pose, { lx: -15 + (-52 + 5 * wave(time, 0.6)) * on, ly: 49 + 45 * on, lz: 20 - 6 * on, lw: (-0.34 + 0.5 * wave(time, 0.6, -0.12)) * on, lElbow: 0.75 * on, tilt: 0.08 * on, hipX: 4.5 * on, sway: 0.07 * on, hip: (-1 - wave(time, 0.6)) * on, nod: pose.nod - 0.05 * on, lfp: 0.3 * on, tailA: 1.3 * wave(time, 0.9), tailB: 1.3 * wave(time, 0.9, -0.15) });
    return { left: on > 0.35 ? "open" : "fist" };
  },
  draengeln(pose, t, { time }) {
    // Von einem Fuss auf den anderen, die Fäuste gehen mit: Nun komm schon!
    const on = hump(t, 0, 0.1, 0.92, 1), tread = wave(time, 0.5), up = (side: number) => Math.max(0, side * tread) ** 1.3;
    Object.assign(pose, { lfy: 10.5 * up(1) * on, rfy: 10.5 * up(-1) * on, lfp: 0.4 * up(1) * on, rfp: 0.4 * up(-1) * on, lfz: 0, rfz: 0, hipX: 6 * tread * on, sway: 0.05 * tread * on, hip: -1.5 * on, lx: -38, ly: 66 + 8 * tread, lz: 29, rx: 38, ry: 66 - 8 * tread, rz: 29, lElbow: 0.7, rElbow: 0.7, lw: 0, turn: 0.1 * wave(time, 1), tilt: 0.06 * tread * on, nod: -0.06 * on + 0.05 * wave(time, 0.25) * on });
    return { left: "fist", right: "fist" };
  },
  salto(pose, t, { since }) {
    const { height, down } = SALTO, fly = airtime(height), leap = leapAt(since, height, down), at = (since - down) / fly, air = at > 0 && at < 1, tuck = air ? tuckAt(at) : 0;
    Object.assign(pose, { hipX: 0, sway: 0, tilt: 0, turn: 0, twist: 0, lfz: 0, rfz: 0, nod: 0, yaw: pose.yaw - 0.3 * hump(at, 0, 0.3, 0.7, 1), tailUp: 1, eyeX: 0, eyeY: 0 });
    jump(pose, { ...leap, swing: leap.swing * (1 - tuck) });
    // Eingerollt: Knie an die Brust, die Hände halten die Schienbeine.
    Object.assign(pose, { pitch: -Math.PI * 2 * (at >= 1 ? 1 : air ? rollAt(at) : 0), hip: pose.hip * (1 - tuck), lean: pose.lean + 0.48 * tuck, nod: pose.nod + 0.3 * tuck, lfy: 3 * tuck, rfy: 3 * tuck, lfz: 29 * tuck, rfz: 29 * tuck, lfp: pose.lfp * (1 - tuck), rfp: pose.rfp * (1 - tuck), lz: pose.lz + 30 * tuck, rz: pose.rz + 30 * tuck, ly: pose.ly - 6 * tuck, ry: pose.ry - 6 * tuck, lx: pose.lx + 10 * tuck, rx: pose.rx - 10 * tuck });
    return { face: "fertig", left: "fist", right: "fist", leap: true, free: air, spin: air };
  },
  tanzen(pose, t, { time, since }) {
    // Zwei Takte Hüfte, eine Drehung auf dem Ballen, zwei Takte Hüfte.
    const side = wave(since, 0.84), turnAt = ease(t, 0.42, 0.63), whirl = hump(t, 0.38, 0.44, 0.6, 0.67), sways = 1 - whirl;
    Object.assign(pose, { hipX: 7 * side * sways - 5 * whirl, sway: 0.1 * side * sways, hip: -2.5 - 2.5 * wave(since, 0.42, 0.25) * sways + 3 * whirl, twist: -0.24 * side * sways, tilt: 0.1 * side * sways, yaw: REST.yaw + Math.PI * 2 * turnAt, turn: whirl * (turnAt < 0.5 ? -2.1 * Math.min(turnAt, 0.45) : 1.5 * (1 - turnAt)),
      lx: -62 - 8 * side * sways + 32 * whirl, ly: 76 + 26 * side * sways - 12 * whirl, lz: 14 + 14 * whirl, rx: 62 - 8 * side * sways - 32 * whirl, ry: 76 - 26 * side * sways - 12 * whirl, rz: 14 + 14 * whirl, lw: 0.3 * side * sways, rw: 0.3 * side * sways,
      lfp: 0.4 * Math.max(0, side) * sways + 0.55 * whirl, rfp: 0.4 * Math.max(0, -side) * sways + 0.3 * whirl, rfy: 11 * whirl, rfz: -6 * whirl, rfx: 17.5 - 9 * whirl, lfz: 0, tailA: -1.6 * wave(time, 0.84), tailB: -1.6 * wave(time, 0.84, -0.14), eyeX: 0, eyeY: 0 });
    return { face: "freut", left: "point", right: "point", spin: whirl > 0.05 };
  },
  platzt(pose, t) {
    const awake = hump(t, 0.26, 0.28, 0.55, 0.75), jolt = hump(t, 0.26, 0.275, 0.3, 0.4);
    Object.assign(pose, { drop: t < 0.26 ? 0.55 + 1.1 * ease(t, 0, 0.26) : t < 0.84 ? 0 : 0.4 * ease(t, 0.84, 1), nod: 0.2 - 0.3 * awake - 0.1 * jolt, lean: 0.05 - 0.12 * jolt, hip: -18.5 + 2.5 * jolt, turn: 0.28 * hump(t, 0.34, 0.4, 0.44, 0.48) - 0.24 * hump(t, 0.45, 0.5, 0.54, 0.6) });
    return { face: awake > 0.3 ? "blinzelt" : "schlaeft", free: true };
  },
  hopst(pose, _, { since }) {
    Object.assign(pose, { hipX: 0, sway: 0, tilt: 0, lfz: 0, rfz: 0 });
    jump(pose, leapAt(since, 33, 0.22));
    return { leap: true, left: since > 0.2 && since < 0.7 ? "open" : "fist", right: since > 0.2 && since < 0.7 ? "open" : "fist" };
  },
  schwindlig(pose, t, { time }) {
    // Er torkelt im Kreis, die Füsse stolpern hinterher, die Arme halten dagegen.
    const on = hump(t, 0, 0.08, 0.84, 1), [s, c] = [wave(time, 1.15), wave(time, 1.15, 0.25)];
    Object.assign(pose, { stars: on, x: 10 * c * on, z: 7 * s * on, nod: 0.2 * s * on, tilt: 0.2 * c * on, turn: 0.22 * s * on, sway: -0.15 * c * on, lean: 0.12 * s * on, hip: -3 * on, hipX: -5 * c * on, lx: -58, ly: 64 + 15 * c, lz: 12 + 6 * s, rx: 58, ry: 64 - 15 * c, rz: 12 + 6 * s, lfz: 0, rfz: 0, lfp: 0, rfp: 0, eyeX: 0, eyeY: 0 });
    return { face: "schwindlig", left: "open", right: "open" };
  },
  redet(pose, t, { time }) {
    // Erst zeigt er hinauf zu dem, was er sagt, dann legt er es mit beiden Händen dar.
    const first = hump(t, 0, 0.1, 0.44, 0.54), then = hump(t, 0.44, 0.56, 0.9, 1), on = Math.max(first, then), beat = wave(time, 0.62), up = hump(t, 0.02, 0.08, 0.26, 0.34);
    Object.assign(pose, {
      lx: -15 - 42 * first - 38 * then, ly: 49 + (27 + 4 * beat) * first + (21 + 5 * beat) * then, lz: 20 + 6 * first + 2 * then, lw: (-0.55 + 0.2 * beat) * first + (0.15 + 0.15 * beat) * then, lElbow: first + 0.9 * then,
      rx: 15 + 38 * then, ry: 49 + (21 - 5 * beat) * then, rz: 20 + 2 * then, rw: (-0.15 + 0.15 * beat) * then, rElbow: 0.9 * then,
      nod: -0.16 * up - 0.05 * on + 0.05 * beat * on, eyeX: -3 * up, eyeY: -4 * up, turn: pose.turn * (1 - on) - 0.16 * up + 0.09 * wave(time, 2.4) * on, tilt: 0.07 * first - 0.05 * then + 0.03 * wave(time, 1.24), twist: -0.08 * first + 0.06 * beat * then, hipX: 3.8 * first - 2 * then, sway: 0.04 * first, hip: (-0.8 - 0.8 * beat) * on,
    });
    return { face: "redet", left: first > then ? "point" : then > 0.3 ? "open" : "fist", right: then > 0.3 ? "open" : "fist" };
  },
};

// --- Gehen ------------------------------------------------------------------------------
/**
 * Unterwegs: seitlich gedreht, die Arme schwingen gegen die Beine, den Kopf
 * wendet er uns zu. Je eiliger er es hat, desto mehr beugt er sich vor und
 * winkelt die Arme an. Wohin die Füsse treten, steht in `bewegung.ts`.
 */
function walkPose({ step, pace, walk, time }: Moment): Look {
  // Der linke Fuss setzt bei jedem ganzen Schritt auf. Beim Gehen ist er über dem Standbein am höchsten, beim Laufen am tiefsten.
  const pose: Pose = { ...REST }, to = walk as -1 | 1, s = wave(step, 1, 0.25), run = ease(pace, 0.25, 0.9), bob = wave(step, 0.5, 0.65 - 0.24 * run);
  const arm = (side: -1 | 1) => { const ahead = s * side, far = 0.45 + 0.55 * pace; return { x: side * (36 - 6 * Math.max(0, ahead)), y: 44 + 14 * run + 7 * ahead * far, z: 6 + 24 * ahead * far }; };
  const [l, r] = [arm(-1), arm(1)];
  Object.assign(pose, {
    yaw: to * 1.3, turn: to * -0.55, lean: 0.05 + 0.13 * pace, twist: -0.2 * s * (0.5 + 0.5 * pace), nod: -0.05 * pace + 0.035 * bob, tilt: 0.03 * s, hip: (-1.4 + 1.6 * bob) * (0.5 + 0.5 * pace), sway: 0.03 * s,
    lx: l.x, ly: l.y, lz: l.z, rx: r.x, ry: r.y, rz: r.z, lElbow: 0.35, rElbow: 0.35, breath: 0.014 * wave(time, 1.6),
    // Der Schweif weht hinter ihm her statt an der Seite.
    lfx: -11, rfx: 11, tailSide: to * 0.25, tailA: 1.3 * s, tailB: 1.3 * wave(step, 1, -0.2), tailUp: -1.3 + 0.9 * pace,
  });
  return { pose, face: "bereit", left: "fist", right: "fist" };
}

/** Dieselbe Haltung im Spiegel: Steht er links auf der Bühne, wendet er sich nach rechts. */
function mirrored(look: Look): Look {
  const { pose: p } = look;
  return {
    ...look, left: look.right, right: look.left,
    pose: {
      ...p, x: -p.x, yaw: -p.yaw, roll: -p.roll, hipX: -p.hipX, sway: -p.sway, twist: -p.twist, turn: -p.turn, tilt: -p.tilt, eyeX: -p.eyeX, tailSide: -p.tailSide, yoyo: -p.yoyo,
      lx: -p.rx, ly: p.ry, lz: p.rz, lw: -p.rw, lFar: p.rFar, lElbow: p.rElbow, lBig: p.rBig, rx: -p.lx, ry: p.ly, rz: p.lz, rw: -p.lw, rFar: p.lFar, rElbow: p.lElbow, rBig: p.lBig,
      lfx: -p.rfx, lfy: p.rfy, lfz: p.rfz, lfp: p.rfp, lfw: -p.rfw, rfx: -p.lfx, rfy: p.lfy, rfz: p.lfz, rfp: p.lfp, rfw: -p.lfw,
    },
  };
}

export function lookAt(moment: Moment): Look {
  if (moment.facing === 1) return mirrored(lookAt({ ...moment, facing: -1, walk: -moment.walk as Moment["walk"], step: moment.step + 0.5, gaze: { x: -moment.gaze.x, y: moment.gaze.y } }));
  const look = targetOf(moment), { pose } = look;
  const far = (side: -1 | 1, hand: V3) => length(sub(hand, [JOINTS.shoulder[0] * side, JOINTS.shoulder[1], JOINTS.shoulder[2]]));
  pose.lFar = far(-1, [pose.lx, pose.ly, pose.lz]);
  pose.rFar = far(1, [pose.rx, pose.ry, pose.rz]);
  return look;
}
function targetOf(moment: Moment): Look {
  if (moment.walk !== 0) return walkPose(moment);
  const { mood, trick } = moment;
  if (!trick) return moodPose(moment);
  // Wer jubelt, springt nicht weiter, während er tanzt.
  const look: Look = mood === "fertig" ? { pose: stand(moment), face: "fertig", left: "fist", right: "fist" } : moodPose(moment);
  const t = clamp(moment.since / moment.lasts, 0, 1), change = TRICKS[trick](look.pose, t, moment);
  return { ...look, ...change, pose: look.pose, ...(mood === "arbeitet" && { face: "arbeitet" as const }) };
}

// --- Gelenke ------------------------------------------------------------------------------
/** Der Kopf auf dem Hals, in den Maßen des Oberkörpers. */
export const headFrame = ({ breath, nod, turn: aside, tilt }: Pose): M4 => chain(move(0, breath * 56, 0), pivot(JOINTS.neck, turn(nod, aside, tilt)));

/** So viel Platz braucht eine Hand um sich. */
const PALM = 11;
/** Wie weit ein Punkt vom Kopf weg ist: unter 1 steckt er darin. Der Kopf ist ein Kasten mit runden Ecken. */
export function headGap(at: V3, head: M4, room = 0): number {
  const [x, y, z] = undo(head, at), [w, h] = HEAD.half;
  return ((Math.abs(x - HEAD.x) / (w + room)) ** 3.7 + (Math.abs(y - HEAD.y) / (h + room)) ** 3.7 + (Math.abs(z + 8) / (42 + room)) ** 3.7) ** (1 / 3.7);
}
/** Eine Hand, die im Kopf stecken würde, rutscht daneben. */
export function besideHead(hand: V3, head: M4): V3 {
  const gap = headGap(hand, head, PALM);
  if (gap >= 1) return hand;
  const [x, y, z] = undo(head, hand);
  return point(head, [HEAD.x + (x - HEAD.x) / gap, HEAD.y + (y - HEAD.y) / gap, (z + 8) / gap - 8]);
}

/** Zwei Knochen, ein Gelenk: wo der Ellbogen hinmuss, damit die Hand ankommt. `pole` zeigt, wohin er ausweicht. */
export function reach(from: V3, to: V3, first: number, second: number, pole: V3): { joint: V3; end: V3 } {
  const way = sub(to, from), far = clamp(length(way), Math.abs(first - second) + 0.01, (first + second) * 0.998), along = normal(way);
  const side = normal(sub(pole, times(along, dot(pole, along))));
  const x = (first ** 2 - second ** 2 + far ** 2) / (2 * far), h = Math.sqrt(Math.max(0, first ** 2 - x ** 2));
  return { joint: add(from, add(times(along, x), times(side, h))), end: add(from, times(along, far)) };
}

/** Der Ärmel: ein Bogen durch das Gelenk statt eines Knicks. */
export function bow(from: V3, joint: V3, end: V3, steps: number): V3[] {
  const [a, b] = [between(from, joint, 0.82), between(end, joint, 0.82)];
  return Array.from({ length: steps }, (_, step) => {
    const t = step / (steps - 1), s = 1 - t;
    return add(add(times(from, s ** 3), times(a, 3 * s * s * t)), add(times(b, 3 * s * t * t), times(end, t ** 3)));
  });
}

export const shoulderOf = (side: -1 | 1): V3 => [JOINTS.shoulder[0] * side, JOINTS.shoulder[1], JOINTS.shoulder[2]];
export const armTo = (shoulder: V3, hand: V3, side: -1 | 1, elbow: number | V3 = 0) => reach(shoulder, hand, BONES.upperArm, BONES.lowerArm, typeof elbow === "number" ? between([side, -0.25, -0.3], [side * 0.3, -1, -0.15], elbow) : elbow);
export const legTo = (hip: V3, ankle: V3, side: -1 | 1) => reach(hip, ankle, BONES.thigh, BONES.shin, [side * 0.25, 0.1, 1]);
/** Wohin die Hand will. Der Arm schwingt um die Schulter, statt den kürzesten Weg durch den Bauch zu nehmen. */
export function handOf(pose: Pose, side: -1 | 1): V3 {
  const shoulder = shoulderOf(side), way = sub(side < 0 ? [pose.lx, pose.ly, pose.lz] : [pose.rx, pose.ry, pose.rz], shoulder), far = side < 0 ? pose.lFar : pose.rFar;
  return far > 1 && length(way) > 1 ? add(shoulder, times(normal(way), far)) : add(shoulder, way);
}

/** Wie hoch der Knöchel über der Sohle sitzt, und wo unter ihr Ballen und Ferse liegen. */
const SOLE = 13.4, BALL = 18, HEEL = -17;
/** Der Knöchel zu einem Fuss. Kippt er, bleibt der Ballen am Boden, oder die Ferse, wenn die Spitze nach oben zeigt. */
export function ankleOf(pose: Pose, side: -1 | 1): V3 {
  const [x, up, z, tip, aside] = side < 0 ? [pose.lfx, pose.lfy, pose.lfz, pose.lfp, pose.lfw] : [pose.rfx, pose.rfy, pose.rfz, pose.rfp, pose.rfw];
  const s = Math.sin(tip), c = Math.cos(tip), on = tip > 0 ? BALL : HEEL, along = on * (1 - c) + SOLE * s;
  return [x + Math.sin(aside) * along, up + SOLE * c + on * s, z + Math.cos(aside) * along];
}
/** Die Hüfte am Becken, für die Beine. */
export const hipOf = (pose: Pose, side: -1 | 1): V3 => [JOINTS.leg[0] * side + pose.hipX, JOINTS.leg[1] + pose.hip, pose.hipZ];

/** Der Schweif: aus dem Rücken heraus, nach rechts und hinauf. Die Spitze kommt später an als der Ansatz. */
export function tailLine(root: V3, pose: Pick<Pose, "tailA" | "tailB" | "tailUp" | "tailSide" | "tailLag" | "tailDrop">, steps: number): V3[] {
  const { tailA, tailB, tailUp, tailSide, tailLag, tailDrop } = pose;
  const knots = ([[0, 0, 0], [21, -11, -11], [49, -8, -7], [63, 12, 2], [65, 34, 8]] as V3[]).map((knot, place): V3 => {
    const a = tailA * [0, 1, 4, 7, 6][place], b = tailB * [0, 0, 1, 4, 11][place], up = tailUp * [0, 1, 4, 10, 14][place] + tailDrop * [0, 0.1, 0.45, 0.8, 1][place];
    const [x, y, z] = add(knot, [a * 0.5 + b * 0.8, up - a * 0.3, a + b * 0.4]);
    // Auf dem Weg zur anderen Seite schwingt er hinter ihm vorbei. Dreht sich der Körper, hängt er nach.
    const flat: V3 = [x * tailSide, y, z - (1 - Math.abs(tailSide)) * x * 0.8], lag = -tailLag * [0, 0.3, 0.65, 0.9, 1][place], [s, c] = [Math.sin(lag), Math.cos(lag)];
    return add([root[0] * tailSide, root[1], root[2]], [c * flat[0] + s * flat[2], flat[1], c * flat[2] - s * flat[0]]);
  });
  const at = (step: number) => knots[clamp(step, 0, knots.length - 1)];
  return Array.from({ length: steps }, (_, step) => {
    const way = (step / (steps - 1)) * (knots.length - 1), k = Math.min(Math.floor(way), knots.length - 2), t = way - k;
    const [p0, p1, p2, p3] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    return [0, 1, 2].map((axis) => 0.5 * (2 * p1[axis] + (p2[axis] - p0[axis]) * t + (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t * t + (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * t ** 3)) as unknown as V3;
  });
}
