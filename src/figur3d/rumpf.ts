import { handFrame, sleeveLine, type Look, type Pose } from "@/figur3d/haltung";
import { JOINTS, RISE, SLEEVE, torsoHalf } from "@/figur3d/koerper";
import { STRIDE } from "@/figur3d/formen";
import { add, chain, clamp, cross, direction, ease, frame, move, multiply, normal, pivot, point, stretch, sub, turn, type M4, type V3 } from "@/figur3d/mathe";

/**
 * Der Rumpf ist kein Klotz, er biegt sich: Der Saum bleibt am Becken, nach oben
 * nimmt die Drehung zu, und ab den Schultern gilt sie ganz. Alles, was am Pulli
 * hängt oder daran entlanggeht, wird erst am geraden Rumpf gerechnet
 * (`haltung.ts`) und dann hier mitgebogen. So passt es in jeder Haltung.
 */

/** Auf diesen Höhen steht je eine Scheibe der Wirbelsäule, dazwischen geht es weich über. */
const LOW = 24, STEP = 6, COUNT = 9;
/** So viel von Vorbeugen, Drehen und Neigen macht schon das Becken mit. */
const BASE = { lean: 0.08, twist: 0.15, sway: 0.25 };

export type Spine = {
  /** Der ganze Körper im Raum, sein Becken und seine Brust. Kopf und Schultern sitzen auf der Brust. */
  whole: M4; hips: M4; chest: M4;
  /** Von einem Punkt am geraden Rumpf zu dem am gebogenen, und zurück. */
  at: (place: V3) => V3; back: (place: V3) => V3;
  /** Dasselbe für etwas, das auch eine Richtung hat: eine Hand. */
  hold: (model: M4) => M4;
  levels: readonly M4[];
};

/** So weit neigt er sich, wenn er liegt: nicht ganz flach, denn der Kopf ist breiter als der Rumpf und liegt auf einem Kissen. */
const FLAT = 1.27, EDGE = 32, ALONG = 75;
/** Hinlegen: Er kippt über die Kante des Beckens zur Seite und rückt dabei so, dass er am Ende mitten auf dem Polster liegt. */
const layDown = (lie: number): M4 => {
  const side = Math.sign(lie), share = Math.abs(lie);
  return chain(move(-side * ALONG * share, 0, 0), pivot([side * EDGE, 0, 0], turn(0, 0, -lie * FLAT)));
};
export const wholeOf = (pose: Pose): M4 => {
  const wide = 1 + pose.squash * 0.55, upright = chain(move(pose.x, pose.y, pose.z), stretch(wide, 1 - pose.squash, wide), pivot(add(JOINTS.middle, [0, RISE, 0]), turn(pose.pitch, pose.yaw, pose.roll)));
  return Math.abs(pose.lie) > 1e-4 ? multiply(upright, layDown(pose.lie)) : upright;
};

/** Die Wirbelsäule in seinen eigenen Massen, ohne Ort und Drehung: der Ursprung am Boden zwischen den Füssen, z gerade nach vorn. */
export const trunkOf = (pose: Pose): Spine => spineOf({ ...pose, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, squash: 0, lie: 0 });

/** `before` kommt noch davor, etwa die Drehung der Kamera. */
export function spineOf(pose: Pose, before?: M4): Spine {
  const whole = before ? multiply(before, wholeOf(pose)) : wholeOf(pose);
  const bent = (y: number): readonly [number, number, number] => {
    // Unten biegt er sich zuerst; der obere Teil kommt später nach.
    const s = ease(y, 30, 70), top = ease(y, 44, 72), share = (base: number) => base + (1 - base) * s;
    return [pose.lean * share(BASE.lean) + pose.leanTop * top, pose.hips + (pose.twist - pose.hips) * share(BASE.twist) + pose.twistTop * top, pose.hipRoll + (pose.sway - pose.hipRoll) * share(BASE.sway) + pose.swayTop * top];
  };
  const levels: M4[] = [], start = pivot(JOINTS.hip, turn(...bent(LOW)));
  let at = point(start, [0, LOW, 0]);
  at = [at[0] + pose.hipX, at[1] + RISE + pose.hip, at[2] + pose.hipZ];
  for (let level = 0; level < COUNT; level += 1) {
    const y = LOW + level * STEP;
    if (level) {
      // Beim Einatmen wird er länger, beim Aufkommen kürzer.
      const long = STEP * (1 + (pose.breath + pose.press) * ease(y, 30, 42) * 1.2), up = direction(turn(...bent(y - STEP / 2)), [0, long, 0]);
      at = [at[0] + up[0], at[1] + up[1], at[2] + up[2]];
    }
    const wide = 1 + pose.breath * 0.9 * ease(y, 34, 60) - pose.press * 0.5 * ease(y, 30, 42);
    levels.push(multiply(whole, chain(move(...at), turn(...bent(y)), stretch(wide, 1, wide), move(0, -y, 0))));
  }
  const last = COUNT - 1;
  const spread = (place: V3): V3 => {
    const way = clamp((place[1] - LOW) / STEP, 0, last), low = Math.min(Math.floor(way), last - 1), t = way - low, a = point(levels[low], place);
    if (t <= 0) return a;
    const b = point(levels[low + 1], place);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  // Die Brust selbst bleibt starr: Was auf ihr sitzt, soll mit dem Atem nicht breiter werden.
  const narrow = 1 / (1 + pose.breath * 0.9 - pose.press * 0.5), chest = multiply(levels[last], stretch(narrow, 1, narrow));
  return {
    whole, levels, chest, hips: multiply(whole, chain(move(pose.hipX, RISE + pose.hip, pose.hipZ), start)), at: spread,
    back(place) {
      // Ein paar Schritte genügen: Jeder nimmt den Rest des Fehlers mit, in die Richtung des geraden Rumpfs zurückgedreht.
      let found: V3 = place;
      for (let step = 0; step < 12; step += 1) {
        const off = sub(place, spread(found));
        if (Math.abs(off[0]) + Math.abs(off[1]) + Math.abs(off[2]) < 1e-5) break;
        const m = levels[clamp(Math.round((found[1] - LOW) / STEP), 0, last)];
        found = [0, 1, 2].map((axis) => found[axis] + (m[axis * 4] * off[0] + m[axis * 4 + 1] * off[1] + m[axis * 4 + 2] * off[2])) as unknown as V3;
      }
      return found;
    },
    hold(model) {
      const from: V3 = [model[12], model[13], model[14]], at = spread(from), ahead = (axis: number) => sub(spread([from[0] + 3 * model[axis], from[1] + 3 * model[axis + 1], from[2] + 3 * model[axis + 2]]), at);
      return frame(at, ahead(4), ahead(8));
    },
  };
}

/** Biegt die Haut des Pullis: schreibt Ort, Richtung und Kontur jeder Ecke neu nach `into`. */
export function bendSkin(source: Float32Array, into: Float32Array, { levels }: Spine) {
  for (let at = 0; at < source.length; at += STRIDE) {
    const [x, y, z] = [source[at], source[at + 1], source[at + 2]], way = clamp((y - LOW) / STEP, 0, COUNT - 1), low = Math.min(Math.floor(way), COUNT - 2), t = way - low, a = levels[low], b = levels[low + 1];
    for (let axis = 0; axis < 3; axis += 1) {
      const c0 = a[axis] + (b[axis] - a[axis]) * t, c1 = a[axis + 4] + (b[axis + 4] - a[axis + 4]) * t, c2 = a[axis + 8] + (b[axis + 8] - a[axis + 8]) * t;
      into[at + axis] = c0 * x + c1 * y + c2 * z + a[axis + 12] + (b[axis + 12] - a[axis + 12]) * t;
      into[at + 3 + axis] = c0 * source[at + 3] + c1 * source[at + 4] + c2 * source[at + 5];
      into[at + 6 + axis] = c0 * source[at + 6] + c1 * source[at + 7] + c2 * source[at + 8];
    }
  }
}

/** Ärmel und Hand einer Seite, wie sie wirklich im Raum sind. */
export function armOf({ pose, elbows, tucked }: Pick<Look, "pose" | "elbows" | "tucked">, side: -1 | 1, spine: Spine): { sleeve: V3[]; hand: M4; /** Der Ärmel am geraden Rumpf, für `seamsOf`. */ straight: V3[] } {
  const one = side < 0 ? 0 : 1, straight = sleeveLine(pose, side, elbows?.[one], tucked?.[one] ?? 0);
  return { straight, sleeve: straight.map(spine.at), hand: spine.hold(handFrame(pose, side, straight, elbows?.[one], tucked?.[one] ?? 0)) };
}
/** So viele Stützpunkte hat eine Tuschelinie zwischen Ärmel und Pulli: jedes zweite Stück des Ärmels, von der Achsel bis zum Bündchen. */
export const SEAM = 6;
/**
 * Wo ein Arm sich in den Stoff drückt, gibt es keine Kante, um die die Kontur laufen
 * könnte. Dort zieht die Tusche eine eigene Linie, vorn (`front` = 1) oder hinten (-1):
 * genau da, wo der Ärmel aus dem Pulli kommt, und umso kräftiger, je tiefer er anliegt.
 */
export function seamOf(straight: readonly V3[], side: -1 | 1, front: -1 | 1, spine: Spine): { line: V3[]; radius: number[] } {
  const line: V3[] = [], radius: number[] = [];
  for (let n = 0; n < SEAM; n += 1) {
    const step = 2 + 2 * n, [x, y, z] = straight[step], r = SLEEVE.radius[step] + 0.2, along = normal(sub(straight[step + 1], straight[step - 1])), [wide, deep] = torsoHalf(y);
    // Rund um den Ärmel: `inner` zeigt zum Bauch, `over` nach vorn oder hinten.
    const inner = normal([-side + side * along[0] * along[0], side * along[0] * along[1], side * along[0] * along[2]]), ahead = cross(along, inner), turned = ahead[2] * front < 0 ? -r : r;
    const gap = (c: number, s: number) => (Math.abs(x + r * inner[0] * c + turned * ahead[0] * s) / wide) ** 2.4 + (Math.abs(z + r * inner[2] * c + turned * ahead[2] * s) / deep) ** 2.4 - 1;
    // Ab wo er frei ist: erst grob eingegrenzt, dann auf der Geraden dazwischen.
    const pressed = -gap(1, 0); let from = 0, to = 1.9, low = -pressed, high = 1;
    if (pressed > 0) for (let half = 0; half < 3; half += 1) { const middle = (from + to) / 2, value = gap(Math.cos(middle), Math.sin(middle)); if (value < 0) { from = middle; low = value; } else { to = middle; high = value; } }
    const angle = pressed > 0 ? from + ((to - from) * low) / (low - high) : 0, c = r * Math.cos(angle), s = turned * Math.sin(angle);
    line.push(spine.at([x + inner[0] * c + ahead[0] * s, y + inner[1] * c + ahead[1] * s, z + inner[2] * c + ahead[2] * s]));
    radius.push(n === 0 || n === SEAM - 1 ? 0 : 1.15 * ease(pressed, 0, 0.16));
  }
  return { line, radius };
}
/** Beide Hände im Raum: für alles, was er darin hält. */
export const handsOf = (look: Pick<Look, "pose" | "elbows" | "tucked">, spine = spineOf(look.pose)): readonly [M4, M4] => [armOf(look, -1, spine).hand, armOf(look, 1, spine).hand];

