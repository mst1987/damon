import type { Trick } from "@/components/nummern";
import { BONES, HEAD, JOINTS } from "@/figur3d/koerper";
import { add, between, chain, clamp, dot, ease, length, move, normal, pivot, point, sub, times, turn, undo, type M4, type V3 } from "@/figur3d/mathe";
import type { Mood } from "@/lib/plan";

/**
 * Wie Damon gerade steht: aus Stimmung, Nummer und Uhrzeit werden Zahlen für
 * jedes Gelenk. Die Ziele springen, wenn die Stimmung wechselt; Federn
 * (`Springs`) ziehen den Körper weich hinterher. Links ist vom Betrachter aus
 * gemeint. Winkel in Bogenmass: Nicken geht nach unten, Drehen nach rechts.
 */

export const REST = {
  // Die ganze Figur: Ort, Drehung um ihre Mitte, gestaucht oder gestreckt.
  x: 0, y: 0, z: 0, yaw: -0.24, pitch: 0, roll: 0, squash: 0,
  // Hüfte und Oberkörper.
  hip: 0, lean: 0, sway: 0, twist: 0, breath: 0,
  // Kopf.
  nod: 0, turn: 0, tilt: 0,
  // Handgelenke, und wie weit die Hand seitlich kippt. In Ruhe stecken sie in der Bauchtasche.
  lx: -15, ly: 49, lz: 20, lw: 0, rx: 15, ry: 49, rz: 20, rw: 0,
  // Wohin die Ellbogen ausweichen: 0 nach aussen, 1 nach unten. Und wie gross die Hand ist: Was auf uns zukommt, wird grösser.
  lElbow: 0, rElbow: 0, lBig: 1, rBig: 1,
  // Knöchel, und wie weit die Spitze sich senkt.
  lfx: -17.5, lfy: 13.4, lfz: 0, lfp: 0, rfx: 17.5, rfy: 13.4, rfz: 0, rfp: 0,
  // Der Schweif: Ansatz, Spitze, angehoben, und auf welcher Seite er liegt.
  tailA: 0, tailB: 0, tailUp: 0, tailSide: 1,
  // Blick auf dem Schirm, in Einheiten der Zeichnung.
  eyeX: 0, eyeY: 0,
  // Beigaben, von 0 (weg) bis 1 (da). Das Jo-Jo hängt an der linken Hand, unter 0 an der rechten.
  cap: 0, phones: 0, keys: 0, gum: 0, drop: 0, yoyo: 0, stars: 0,
};
export type Pose = typeof REST;
export type Hand = "fist" | "open" | "point";
export type Face = Mood | "redet" | "gaehnen" | "kaugummi" | "freut" | "niesen" | "schwindlig" | "schoner" | "blinzelt";

export type Moment = {
  mood: Mood;
  trick: Trick | null;
  /** Sekunden, seit die Nummer läuft. */
  since: number;
  /** Wie lange die Nummer dauert. */
  lasts: number;
  time: number;
  /** Läuft er gerade? 1 nach rechts, -1 nach links, 0 steht er. */
  walk: -1 | 0 | 1;
  /** Wie viele Schritte er dabei schon gemacht hat, immer zwei auf eins. */
  step: number;
  /** Wohin er sich in Ruhe wendet: -1 nach links, 1 nach rechts. */
  facing: -1 | 1;
  /** Wohin er schaut, von -1 bis 1; nach unten ist positiv. */
  gaze: { x: number; y: number };
};
export type Look = { pose: Pose; face: Face; left: Hand; right: Hand };

const wave = (time: number, period: number, shift = 0) => Math.sin((time / period + shift) * Math.PI * 2);
/** Hinauf und wieder herunter, zwischen `from` und `to`. */
const hump = (t: number, from: number, rise: number, fall: number, to: number) => Math.min(ease(t, from, rise), 1 - ease(t, fall, to));
/** Ein Sprung: 0 am Boden, 1 im Scheitel. */
const leap = (t: number) => (t <= 0 || t >= 1 ? 0 : 4 * t * (1 - t));

/** Die Haltung zur Stimmung, ohne Nummer. */
function moodPose({ mood, time, gaze }: Moment): Look {
  const pose: Pose = { ...REST };
  pose.breath = 0.012 * wave(time, 3.6);
  pose.tailA = wave(time, 3.4); pose.tailB = wave(time, 3.4, -0.16);
  pose.turn = 0.5 * gaze.x; pose.nod = 0.3 * gaze.y; pose.twist = 0.14 * gaze.x;
  pose.eyeX = 5 * gaze.x; pose.eyeY = 4 * gaze.y;
  switch (mood) {
    case "bereit":
      pose.sway = 0.022 * wave(time, 6.2); pose.tilt = 0.03 * wave(time, 6.2, 0.1); pose.nod += 0.025 * wave(time, 4.6);
      return { pose, face: "bereit", left: "fist", right: "fist" };
    case "arbeitet":
      // Die Hände tippen im Wechsel auf der schwebenden Tastatur.
      Object.assign(pose, { lx: -17, ly: 59 + 4.5 * wave(time, 0.2), lz: 33, rx: 17, ry: 59 + 4.5 * wave(time, 0.2, 0.5), rz: 33, keys: 1, lean: 0.07, nod: 0.13 + 0.03 * wave(time, 0.8), yaw: -0.16, turn: 0.05 * wave(time, 2.1) });
      return { pose, face: "arbeitet", left: "fist", right: "fist" };
    case "erinnert":
      // Er ruft und winkt mit links.
      Object.assign(pose, { lx: -67 + 4 * wave(time, 0.7), ly: 93, lz: 14, lw: -0.34 + 0.42 * wave(time, 0.7, -0.08), lElbow: 0.75, tilt: 0.09, sway: 0.05, y: 2.6 * Math.abs(wave(time, 1.4)), nod: pose.nod - 0.05 + 0.04 * wave(time, 0.7), tailUp: 0.6 });
      return { pose, face: "erinnert", left: "open", right: "fist" };
    case "fertig": {
      const beat = (time % 0.9) / 0.9, air = leap(clamp((beat - 0.14) / 0.72, 0, 1));
      Object.assign(pose, { y: 25 * air, squash: beat < 0.14 || beat > 0.86 ? 0.13 : -0.05 * air, lx: -70, ly: 100 + 7 * air, lz: 9, lElbow: 0.5, rElbow: 0.5, rx: 70, ry: 100 + 7 * air, rz: 9, lw: -0.22 + 0.25 * wave(time, 0.45), rw: 0.22 - 0.25 * wave(time, 0.45), nod: -0.13, tilt: 0.05 * wave(time, 1.8),
        lfx: -19 - 7 * air, lfy: 13.4 + 5 * air, lfz: -7 * air, lfp: 0.7 * air, rfx: 19 + 7 * air, rfy: 13.4 + 9 * air, rfz: -11 * air, rfp: 0.9 * air, tailUp: 1, yaw: -0.1 + 0.12 * wave(time, 1.8) });
      return { pose, face: "fertig", left: "open", right: "open" };
    }
    case "schlaeft":
      // Er sitzt, die Beine ausgestreckt, und nickt mit dem Atem.
      Object.assign(pose, { hip: -18.5, lfx: -21, lfy: 14, lfz: 30, lfp: -1.16, rfx: 21, rfy: 14, rfz: 32, rfp: -1.22, lean: 0.05, nod: 0.2 + 0.05 * wave(time, 4.4), turn: 0, twist: 0, tilt: -0.1, breath: 0.022 * wave(time, 4.4), cap: 1, drop: 0.55 + 0.45 * wave(time, 4.4, -0.2), yaw: -0.2, tailA: 0.5 * wave(time, 7), tailB: 0.5 * wave(time, 7, -0.1), tailUp: -1.1 });
      return { pose, face: "schlaeft", left: "fist", right: "fist" };
  }
}

/** Wann die Faust die Scheibe trifft, in Sekunden. */
export const KNOCKS = [0.86, 1.1, 1.34, 1.96, 2.2];

/** Was eine Nummer daran ändert. `t` läuft von 0 bis 1. */
const TRICKS: Record<Trick, (pose: Pose, t: number, moment: Moment) => Partial<Omit<Look, "pose">> | void> = {
  umsehen(pose, t) {
    const side = -hump(t, 0.02, 0.14, 0.36, 0.46) + hump(t, 0.4, 0.56, 0.84, 0.96);
    // Er steht schon etwas nach links gedreht, deshalb ist der Weg nach rechts weiter.
    Object.assign(pose, { turn: (side < 0 ? 0.5 : 0.74) * side, twist: 0.2 * side, yaw: pose.yaw + 0.14 * side, nod: -0.04 - 0.07 * Math.abs(side), eyeX: 8 * side, tilt: -0.06 * side });
  },
  dom(pose, t, { time }) {
    // Er dreht sich um und schaut über den Rhein zum Dom.
    const away = hump(t, 0.03, 0.2, 0.8, 0.97);
    Object.assign(pose, { yaw: pose.yaw + 3.3 * away, turn: 0.3 * away * wave(time, 2.6), nod: -0.16 * away, tailA: 1.5 * wave(time, 0.9), tailB: 1.5 * wave(time, 0.9, -0.16), y: 2 * leap(ease(t, 0.03, 0.2)) + 2 * leap(ease(t, 0.8, 0.97)) });
  },
  gaehnen(pose, t) {
    const far = hump(t, 0, 0.26, 0.7, 0.95);
    Object.assign(pose, { lx: -15 - 57 * far, ly: 49 + 56 * far, lz: 20 - 22 * far, rx: 15 + 57 * far, ry: 49 + 56 * far, rz: 20 - 22 * far, nod: -0.34 * far, lean: -0.1 * far, squash: -0.05 * far, tilt: 0.06 * far });
    return { face: "gaehnen" };
  },
  kaugummi(pose, t, { time }) {
    const size = t < 0.84 ? 0.36 * ease(t, 0.3, 0.46) - 0.05 * ease(t, 0.46, 0.52) + 0.44 * ease(t, 0.52, 0.66) - 0.07 * ease(t, 0.66, 0.72) + 0.42 * ease(t, 0.72, 0.84) : 0;
    const shock = hump(t, 0.84, 0.855, 0.87, 0.96);
    Object.assign(pose, { gum: size, nod: 0.03 * wave(time, 0.72) * (t < 0.3 ? 1 : 0) - 0.26 * shock, lean: -0.1 * shock, y: 5 * shock, eyeY: 2 + 4 * ease(t, 0.3, 0.6), turn: 0.1 * ease(t, 0.2, 0.5) });
    return { face: "kaugummi" };
  },
  musik(pose, t, { time }) {
    const beat = wave(time, 0.52), side = wave(time, 1.04);
    Object.assign(pose, { phones: hump(t, 0, 0.06, 0.94, 1), nod: 0.1 + 0.15 * beat, tilt: 0.12 * side, sway: 0.07 * side, y: 1.6 * Math.abs(side), twist: 0.12 * side, rx: 69, ry: 96 + 3 * beat, rz: 15, rw: 0.1 + 0.14 * beat, rElbow: 0.6, rfp: -0.16 - 0.16 * beat, tailA: 1.3 * side, tailB: 1.3 * wave(time, 1.04, -0.15) });
    return { face: "freut", right: "point" };
  },
  jojo(pose, t, { time }) {
    const on = hump(t, 0, 0.06, 0.93, 1), down = (1 - Math.cos((t * 4 * Math.PI * 2))) / 2;
    Object.assign(pose, { lx: -50, ly: 66 - 6 * (1 - down), lz: 26, lw: 0.2, yoyo: on * (0.12 + 0.88 * down), turn: -0.28, nod: 0.2 + 0.05 * down, twist: -0.1, eyeX: -5, eyeY: 6, sway: 0.02 * wave(time, 1.2) });
  },
  schoner(pose, t) {
    const startled = hump(t, 0.88, 0.895, 0.91, 0.99), slack = 1 - ease(t, 0.87, 0.89);
    Object.assign(pose, { lx: -38 - 24 * startled, ly: 34 + 42 * startled, lz: 6, rx: 38 + 24 * startled, ry: 34 + 42 * startled, rz: 6, nod: 0.2 * slack - 0.2 * startled, tilt: -0.1 * slack, y: 15 * startled, lean: 0.06 * slack, squash: -0.07 * startled });
    return { face: "schoner", left: startled > 0.3 ? "open" : "fist", right: startled > 0.3 ? "open" : "fist" };
  },
  niesen(pose, t) {
    const back = hump(t, 0.06, 0.34, 0.575, 0.6), out = hump(t, 0.59, 0.615, 0.68, 0.86);
    Object.assign(pose, { nod: -0.4 * back + 0.62 * out, lean: -0.15 * back + 0.3 * out, y: 7 * out * (1 - ease(t, 0.63, 0.7)), z: -12 * out, lx: -15 - 26 * back - 30 * out, ly: 49 + 14 * back - 2 * out, lz: 20 - 4 * back - 46 * out, rx: 15 + 26 * back + 30 * out, ry: 49 + 14 * back - 2 * out, rz: 20 - 4 * back - 46 * out, squash: 0.12 * out - 0.05 * back, tailUp: 1.4 * out });
    return { face: "niesen" };
  },
  klopfen(pose, t, { since }) {
    // Er beugt sich vor und klopft von innen an die Scheibe: dreimal, und noch zweimal.
    const near = hump(t, 0.02, 0.2, 0.84, 0.98), knock = Math.max(...KNOCKS.map((at) => 1 - clamp(Math.abs(since - at) / 0.1, 0, 1)));
    Object.assign(pose, { lean: 0.1 * near, nod: -0.11 * near + 0.05 * knock, yaw: pose.yaw * (1 - 0.7 * near), y: 0, z: 26 * near, lx: -15 - 13 * near, ly: 49 + 57 * near, lz: 20 + (12 + 34 * knock) * near, lw: 0, lElbow: 0.55 * near, lBig: 1 + (0.26 + 0.6 * knock) * near, tilt: 0.07 * near, squash: 0.02 * knock * near, eyeX: 0, eyeY: 2 * near, tailUp: 0.9 * near, tailA: 1.4 * wave(since, 0.5) });
    return { left: "fist" };
  },
  winken(pose, t, { time }) {
    const on = hump(t, 0, 0.14, 0.86, 1);
    Object.assign(pose, { lx: -15 + (-52 + 4 * wave(time, 0.6)) * on, ly: 49 + 45 * on, lz: 20 - 6 * on, lw: (-0.34 + 0.42 * wave(time, 0.6, -0.08)) * on, lElbow: 0.75 * on, tilt: 0.08 * on, sway: 0.05 * on, nod: pose.nod - 0.05 * on, y: 2 * Math.abs(wave(time, 1.2)) * on, tailA: 1.3 * wave(time, 0.6) });
    return { left: on > 0.35 ? "open" : "fist" };
  },
  draengeln(pose, t, { time }) {
    const hop = leap((time % 0.34) / 0.34);
    Object.assign(pose, { y: 9 * hop, squash: 0.07 * (1 - hop), lx: -68, ly: 95, lz: 14, rx: 68, ry: 95, rz: 14, lElbow: 0.7, rElbow: 0.7, lw: -0.3 + 0.5 * wave(time, 0.34), rw: 0.3 + 0.5 * wave(time, 0.34), turn: 0.14 * wave(time, 0.68), lfp: 0.3 * hop, rfp: 0.3 * hop });
    return { left: "open", right: "open" };
  },
  salto(pose, t) {
    // Rückwärts, in der Hocke. Federn kämen nicht hinterher, deshalb sind Ziel und Weg hier eins.
    const fly = clamp((t - 0.14) / 0.72, 0, 1), tuck = hump(fly, 0.02, 0.3, 0.62, 0.95), air = leap(fly);
    Object.assign(pose, { pitch: -Math.PI * 2 * ease(fly, 0.04, 0.96), y: 74 * air, squash: t < 0.14 ? 0.2 * ease(t, 0, 0.1) : t > 0.86 ? 0.2 * (1 - ease(t, 0.88, 1)) : -0.03, lx: -26 - 42 * (1 - tuck), ly: 44 + 50 * (1 - tuck), lz: 30 * tuck, rx: 26 + 42 * (1 - tuck), ry: 44 + 50 * (1 - tuck), rz: 30 * tuck, lfy: 13.4 + 15 * tuck, lfz: 17 * tuck, lfp: 0.3 * tuck, rfy: 13.4 + 15 * tuck, rfz: 17 * tuck, rfp: 0.3 * tuck, nod: 0.25 * tuck, yaw: -0.5, tailUp: 1 });
    return { face: "fertig", left: "fist", right: "fist" };
  },
  tanzen(pose, t, { time }) {
    const side = wave(time, 0.84), beat = Math.abs(side), spin = ease(t, 0.4, 0.62);
    Object.assign(pose, { x: 8 * side, y: 7 * beat, squash: 0.08 * (1 - beat), sway: -0.11 * side, twist: 0.26 * side, tilt: 0.1 * side, yaw: REST.yaw + Math.PI * 2 * spin, lx: -62 - 8 * side, ly: 76 + 26 * side, lz: 14, rx: 62 - 8 * side, ry: 76 - 26 * side, rz: 14, lw: 0.3 * side, rw: 0.3 * side, lfy: 13.4 + 6 * Math.max(0, side), rfy: 13.4 + 6 * Math.max(0, -side), lfp: 0.35 * Math.max(0, side), rfp: 0.35 * Math.max(0, -side), tailA: -1.6 * side, tailB: -1.6 * wave(time, 0.84, -0.14) });
    return { face: "freut", left: "point", right: "point" };
  },
  platzt(pose, t) {
    const awake = hump(t, 0.26, 0.28, 0.55, 0.75);
    Object.assign(pose, { drop: t < 0.26 ? 0.55 + 1.1 * ease(t, 0, 0.26) : t < 0.84 ? 0 : 0.4 * ease(t, 0.84, 1), nod: 0.2 - 0.3 * awake, y: 4 * hump(t, 0.26, 0.28, 0.3, 0.36), turn: 0.2 * hump(t, 0.34, 0.42, 0.52, 0.6) });
    return { face: awake > 0.3 ? "blinzelt" : "schlaeft" };
  },
  hopst(pose, t) {
    // In der Luft einmal um sich selbst.
    const fly = leap(clamp((t - 0.12) / 0.72, 0, 1));
    Object.assign(pose, { y: 42 * fly, squash: t < 0.12 || t > 0.84 ? 0.16 : -0.06 * fly, yaw: pose.yaw + Math.PI * 2 * ease(t, 0.12, 0.84), lfp: 0.6 * fly, rfp: 0.6 * fly, lx: -15 - 42 * fly, ly: 49 + 22 * fly, lz: 20 - 12 * fly, rx: 15 + 42 * fly, ry: 49 + 22 * fly, rz: 20 - 12 * fly, tailUp: fly });
  },
  schwindlig(pose, t, { time }) {
    const on = hump(t, 0, 0.08, 0.84, 1), [s, c] = [wave(time, 1.05), wave(time, 1.05, 0.25)];
    Object.assign(pose, { stars: on, nod: 0.2 * s * on, tilt: 0.22 * c * on, turn: 0.2 * s * on, sway: -0.13 * c * on, lean: 0.09 * s * on, x: 4 * c * on, lx: -60, ly: 62 + 9 * s, lz: 10, rx: 60, ry: 62 - 9 * s, rz: 10 });
    return { face: "schwindlig", left: "open", right: "open" };
  },
  redet(pose, t, { time }) {
    const on = hump(t, 0, 0.1, 0.9, 1), beat = wave(time, 0.62);
    Object.assign(pose, { lx: -15 - 42 * on, ly: 49 + 27 * on + 3 * beat * on, lz: 20 + 6 * on, lw: (-0.55 + 0.2 * beat) * on, lElbow: on, nod: -0.07 * on + 0.045 * beat, tilt: 0.07 * on + 0.03 * wave(time, 1.24), turn: pose.turn + 0.1 * wave(time, 2.4), sway: 0.03 * on });
    return { face: "redet", left: "point" };
  },
};

/** Unterwegs: seitlich gedreht, Schritt für Schritt, die Arme schwingen dagegen. Den Kopf wendet er uns zu. */
function walkPose(step: number, to: -1 | 1): Look {
  const pose: Pose = { ...REST }, [s, c] = [wave(step, 1), wave(step, 1, 0.25)];
  Object.assign(pose, {
    yaw: to * 1.3, turn: to * -0.52, y: 5.5 * Math.abs(c), lean: 0.13, twist: 0.16 * s, nod: 0.05 * c, tilt: 0.03 * s,
    lfz: 15 * s, lfy: 13.4 + 9 * Math.max(0, c), lfp: 0.55 * Math.max(0, -s) * (c > 0 ? 1 : 0.3) - 0.3 * Math.max(0, s), rfz: -15 * s, rfy: 13.4 + 9 * Math.max(0, -c), rfp: 0.55 * Math.max(0, s) * (c < 0 ? 1 : 0.3) - 0.3 * Math.max(0, -s),
    lx: -37, ly: 41 + 6 * Math.abs(s), lz: -23 * s + 4, rx: 37, ry: 41 + 6 * Math.abs(s), rz: 23 * s + 4, tailA: 1.2 * s, tailB: 1.2 * wave(step, 1, -0.2), tailUp: 0.5,
  });
  return { pose, face: "bereit", left: "fist", right: "fist" };
}

/** Dieselbe Haltung im Spiegel: Steht er links auf der Bühne, wendet er sich nach rechts. */
function mirrored({ pose: p, face, left, right }: Look): Look {
  return {
    face, left: right, right: left,
    pose: {
      ...p, x: -p.x, yaw: -p.yaw, roll: -p.roll, sway: -p.sway, twist: -p.twist, turn: -p.turn, tilt: -p.tilt, eyeX: -p.eyeX, tailSide: -p.tailSide, yoyo: -p.yoyo,
      lx: -p.rx, ly: p.ry, lz: p.rz, lw: -p.rw, lElbow: p.rElbow, lBig: p.rBig, rx: -p.lx, ry: p.ly, rz: p.lz, rw: -p.lw, rElbow: p.lElbow, rBig: p.lBig,
      lfx: -p.rfx, lfy: p.rfy, lfz: p.rfz, lfp: p.rfp, rfx: -p.lfx, rfy: p.lfy, rfz: p.lfz, rfp: p.lfp,
    },
  };
}

export function lookAt(moment: Moment): Look {
  if (moment.facing === 1) return mirrored(lookAt({ ...moment, facing: -1, walk: -moment.walk as Moment["walk"], gaze: { x: -moment.gaze.x, y: moment.gaze.y } }));
  if (moment.walk !== 0) return walkPose(moment.step, moment.walk);
  const look = moodPose(moment);
  if (!moment.trick) return look;
  const t = clamp(moment.since / moment.lasts, 0, 1), { mood } = moment;
  // Wer ruft oder jubelt, behält sein Gesicht, auch wenn er sich dabei umsieht.
  const change = TRICKS[moment.trick](look.pose, t, moment);
  return { ...look, ...change, pose: look.pose, ...(mood === "arbeitet" && { face: "arbeitet" as const }) };
}

const KEYS = Object.keys(REST) as (keyof Pose)[];
/** Was sich im Kreis dreht: Hier zählt der kürzeste Weg. */
const ROUND = new Set<keyof Pose>(["yaw", "pitch"]);
const TURN = Math.PI * 2;

/** Zieht jede Zahl wie an einer Feder zu ihrem Ziel: zügig, mit einem Hauch Überschwingen. */
export class Springs {
  readonly now: Pose = { ...REST };
  private readonly speed = Object.fromEntries(KEYS.map((key) => [key, 0])) as Pose;

  constructor(private readonly stiff = 17, private readonly damp = 0.72) {}

  /** Sofort dorthin, ohne Weg. */
  jump(to: Pose) {
    for (const key of KEYS) { this.now[key] = to[key]; this.speed[key] = 0; }
  }

  step(to: Pose, seconds: number, direct = false) {
    const parts = Math.max(1, Math.ceil(seconds * 120)), dt = Math.min(seconds, 0.1) / parts;
    for (const key of KEYS) {
      if (ROUND.has(key)) while (Math.abs(to[key] - this.now[key]) > Math.PI + 0.5) this.now[key] += Math.sign(to[key] - this.now[key]) * TURN;
      if (direct) { this.speed[key] = 0; this.now[key] += (to[key] - this.now[key]) * (1 - Math.exp(-seconds * 45)); continue; }
      for (let part = 0; part < parts; part += 1) {
        this.speed[key] += ((to[key] - this.now[key]) * this.stiff ** 2 - 2 * this.damp * this.stiff * this.speed[key]) * dt;
        this.now[key] += this.speed[key] * dt;
      }
    }
  }
}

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

export const armTo = (shoulder: V3, hand: V3, side: -1 | 1, elbow = 0) => reach(shoulder, hand, BONES.upperArm, BONES.lowerArm, between([side, -0.25, -0.3], [side * 0.3, -1, -0.15], elbow));
export const legTo = (hip: V3, ankle: V3, side: -1 | 1) => reach(hip, ankle, BONES.thigh, BONES.shin, [side * 0.25, 0.1, 1]);

/** Der Schweif: aus dem Rücken heraus, nach rechts und hinauf. Die Spitze kommt später an als der Ansatz. */
export function tailLine(root: V3, { tailA, tailB, tailUp, tailSide }: Pick<Pose, "tailA" | "tailB" | "tailUp" | "tailSide">, steps: number): V3[] {
  const knots = ([[0, 0, 0], [21, -11, -11], [49, -8, -7], [63, 12, 2], [65, 34, 8]] as V3[]).map((knot, place): V3 => {
    const a = tailA * [0, 1, 4, 7, 6][place], b = tailB * [0, 0, 1, 4, 11][place], up = tailUp * [0, 1, 4, 10, 14][place];
    const [x, y, z] = add(add(root, knot), [a * 0.5 + b * 0.8, up - a * 0.3, a + b * 0.4]);
    // Auf dem Weg zur anderen Seite schwingt er hinter ihm vorbei.
    return [x * tailSide, y, z - (1 - Math.abs(tailSide)) * x * 0.6];
  });
  const at = (step: number) => knots[clamp(step, 0, knots.length - 1)];
  return Array.from({ length: steps }, (_, step) => {
    const way = (step / (steps - 1)) * (knots.length - 1), k = Math.min(Math.floor(way), knots.length - 2), t = way - k;
    const [p0, p1, p2, p3] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    return [0, 1, 2].map((axis) => 0.5 * (2 * p1[axis] + (p2[axis] - p0[axis]) * t + (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t * t + (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * t ** 3)) as unknown as V3;
  });
}
