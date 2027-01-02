import { bring, FALL, measure, mixPose, type Look, type Pose } from "@/figur3d/haltung";
import { trunkOf } from "@/figur3d/rumpf";
import { DOWN, SEAT, sitting } from "@/figur3d/taetigkeit";
import { clamp, ease, type V3 } from "@/figur3d/mathe";

/**
 * Hinauf auf einen Sitz oder eine Stufe, und wieder herunter.
 *
 * Auf einen Sitz springt er nicht. Er steht mit dem Rücken an der Kante, beugt sich
 * vor, stützt die Hände hinter sich auf das Polster und schiebt sich hinauf; das
 * Polster reicht ihm bis zum Becken. Beim Aufstehen geht es umgekehrt: aufstützen,
 * an die Kante rutschen, die Füsse finden den Boden, und er richtet sich auf. Nur
 * auf eine Stufe hüpft er, und in der Luft fällt er wie alles andere.
 *
 * Gerechnet wird, wo sein Becken ist. Maße sind die der Figur.
 */
export type Rise = {
  /** Wie hoch es hinaufgeht (herunter unter 0), und wie weit es am Boden entlang ist. */
  rise: number; far: number;
  /** Ist es ein Sitz? Sonst steht er oben. */
  seat: boolean;
};

/** So weit vor dem Platz steht er: die Waden an der Kante. Eine Stufe braucht Platz für die Schuhe. */
const CLOSE = { seat: SEAT.ahead + 20, step: 46 };
export type Kind = keyof typeof CLOSE;
/** Wo er dafür steht, wenn er von `from` nach `to` will. Ist `from` schon näher, bleibt es dabei. */
export function edgeOf(from: readonly [x: number, z: number], to: readonly [x: number, z: number], kind: Kind, size = 1): readonly [x: number, z: number] {
  const [x, z] = [from[0] - to[0], from[1] - to[1]], share = Math.min(1, (CLOSE[kind] * size) / (Math.hypot(x, z) || 1));
  return [to[0] + x * share, to[1] + z * share];
}
/** Wie schnell er die letzten Schrittchen bis zur Kante macht, in Einheiten je Sekunde. */
export const creepTo = (speed: number, left: number, seconds: number) => Math.min(speed + 220 * seconds, 52, Math.sqrt(2 * 95 * Math.max(0, left)) + 2);

/** Wie lange er sich aufstützt, wie lange er hinüberkommt und wie lange er danach braucht, bis er ruhig sitzt oder steht. */
const UP = { leans: 0.46, moves: 0.8, rests: 0.3 }, OFF = { leans: 0.46, moves: 0.78, rests: 0.34 };
/** Ab hier verlassen die Füsse den Boden, und ab hier stehen sie beim Aufstehen wieder darauf: Anteile des Wegs. */
const LEAVES = 0.3, FINDS = 0.74;
/** So lange brauchen die Füsse in der Luft, bis sie dort sind, wo sie hinsollen, in Sekunden. */
const LAGS = 0.045;
/** Und so lange die Hände: Wer sich aufstützt, greift dorthin, wo das Polster dann ist, denn der Körper hebt sich unterdessen. */
const REACHES = 0.09;
/** So tief geht er vor dem Hinsetzen, vor einem Sprung und beim Aufkommen in die Knie. */
const KNEES = { sit: 5, jump: 11, lands: 7 };
/** Wie weich er nach einem Sprung in den Knien abfedert: je kleiner, desto tiefer und länger. */
const SOFT = 18;

export class Mount {
  /** Wie lange er schon dabei ist, in Sekunden. Solange er sich noch umdreht, steht die Uhr. */
  t = 0;
  private readonly down: boolean;
  private readonly leans: number; private readonly moves: number; private readonly rests: number;
  /** Für den Sprung auf eine Stufe: wie schnell er abhebt. */
  private readonly speed: number;

  constructor(readonly way: Rise) {
    const { rise, seat } = way, down = rise < 0, top = Math.max(0, rise - 3) + (down ? 5 : 9), up = Math.sqrt((2 * top) / FALL);
    this.down = down; this.speed = FALL * up;
    const { leans, moves, rests } = seat ? (down ? OFF : UP) : { leans: 0.34 + (2 * KNEES.jump) / this.speed, moves: up + Math.sqrt((2 * (top - rise + 3)) / FALL), rests: 0.34 };
    this.leans = leans; this.moves = moves; this.rests = rests;
  }

  /** Wie weit er auf dem Weg hinüber ist, 0 bis 1. */
  private get u() { return this.uAt(this.t); }
  private uAt(t: number) { return clamp((t - this.leans) / this.moves, 0, 1); }
  /** Ob seine Füsse gerade auf dem Boden stehen. */
  get stands() { const { u } = this; return this.way.seat ? (this.down ? u >= FINDS : u <= LEAVES) : u === 0 || u === 1; }
  get done() { return this.t >= this.leans + this.moves + this.rests; }
  /** Wie weit er schon wieder zur Ruhe gekommen ist, 0 bis 1. */
  get settles() { return ease(this.t, this.leans + 0.9 * this.moves, this.leans + this.moves + 0.6 * this.rests); }
  /** Wie weit er am Boden entlang schon ist, 0 bis 1. */
  get gone() { return this.goneAt(this.u); }
  private goneAt(u: number) { return this.way.seat ? (this.down ? ease(u, 0, FINDS + 0.04) : ease(u, 0.16, 1)) : ease(u, 0, 1); }

  /** Wie hoch das Becken ist, gemessen daran, wo es im Stehen war: auf dem Boden, von dem es losgeht. */
  private get pelvis() { return this.pelvisAt(this.t); }
  private pelvisAt(t: number) {
    const { rise, seat } = this.way, { down } = this, u = this.uAt(t);
    if (seat && !down) return -KNEES.sit * ease(t, 0, this.leans) + (rise + DOWN + 2.5 + KNEES.sit) * ease(u, 0, 0.66) - 2.5 * ease(u, 0.6, 1);
    if (seat) return DOWN + 2 * Math.sin(Math.PI * clamp(u / 0.7, 0, 1)) ** 2 + (rise - KNEES.lands - DOWN) * ease(u, 0.3, 1) + KNEES.lands * ease(t, this.leans + this.moves - 0.04, this.leans + this.moves + this.rests);
    const s = u * this.moves, push = (2 * KNEES.jump) / this.speed;
    if (u === 0) return -KNEES.jump * ease(t, 0, this.leans - push) + KNEES.jump * clamp((t - this.leans + push) / push, 0, 1) ** 2;
    if (u < 1) return this.speed * s - (FALL / 2) * s * s;
    // Unten federt er den Fall ab, den er mitbringt: erst tiefer in die Knie, dann wieder hoch.
    const after = t - this.leans - this.moves, falls = FALL * this.moves - this.speed;
    return rise - (3 + (falls + 3 * SOFT) * after) * Math.exp(-SOFT * after);
  }
  /** Wie hoch der Boden ist, von dem aus die Haltung gemessen wird: Er hebt sich erst, wenn die Füsse den Boden verlassen haben. */
  private get floor() { return this.floorAt(this.u); }
  private floorAt(u: number) {
    const { rise, seat } = this.way;
    if (seat) return rise * (this.down ? ease(u, 0.02, FINDS) : ease(u, LEAVES, 0.98));
    return u === 0 ? 0 : u === 1 ? rise : this.pelvis + 7 * Math.sin(Math.PI * u) + 3 * u;
  }
  /** Und wie hoch die Bühne ihn gerade tragen muss. `hip` ist, wie tief das Becken am Körper wirklich schon sitzt: Was daran noch fehlt, gleicht sie in der Luft aus. */
  high(hip: number) {
    const { u } = this, [from, to] = this.way.seat ? (this.down ? [0.02, FINDS] : [LEAVES, 0.98]) : [0, 1];
    return this.floor + (this.pelvis - this.floor - hip) * ease(u, from, from + 0.15) * (1 - ease(u, to - 0.15, to));
  }

  /** Die Haltung dazu. */
  shape(look: Look, time: number) {
    const { pose } = look, { rise, seat, far } = this.way, { t, u, down, pelvis, floor, leans, moves, rests } = this, air = Math.sin(Math.PI * u), sat = seat && down;
    // Vorgebeugt, bis das Gewicht drüben ist.
    const bent = ease(t, 0, leans * 0.95) * (1 - (sat ? ease(t, leans + 0.62 * moves, leans + moves + rests) : ease(u, seat ? 0.45 : 0, seat ? 1 : 0.7)));
    Object.assign(pose, { hipX: 0, sway: 0, tilt: 0, twist: 0, turn: 0, hipZ: 0, lfz: 2, rfz: -1, tailUp: seat ? 2.6 : 1, tailOver: 1 });
    if (seat) {
      const stands: Pose = { ...pose, lean: 0, nod: 0, lfp: 0, rfp: 0 };
      sitting(look, time);
      const hangs = { ...pose };
      const sits = sat ? 1 - ease(u, 0.05, FINDS) : ease(u, LEAVES, 0.95);
      Object.assign(pose, mixPose(stands, pose, sits), { twist: 0, turn: 0 });
      // Bis auf die Zehen, dann heben die Füsse ab.
      if (!sat) { const toes = 0.5 * ease(u, 0, LEAVES) * (1 - ease(u, LEAVES, 0.7)); pose.lfp += toes; pose.rfp += toes; }
      pose.lean += 0.42 * bent; pose.nod -= 0.2 * bent; pose.hipZ -= 3 * bent * (1 - sits);
      // Die Füsse gehen ihren eigenen Weg: vom Boden dorthin, wo sie gleich hängen, oder zurück. Das Becken kommt dazu.
      // Die Federn hängen ein paar Bilder nach, darum gilt hier schon, was gleich ist.
      const soon = Math.min(1, u + (u > 0 ? LAGS / moves : 0)), moved = far * this.goneAt(soon), under = this.floorAt(soon), over = sat ? ease(soon, 0.08, FINDS - 0.06) : ease(soon, LEAVES, 0.9);
      for (const [y, z] of [["lfy", "lfz"], ["rfy", "rfz"]] as const) {
        const [low, high] = sat ? [hangs[y], rise] : [0, rise + hangs[y]], [from, to] = sat ? [hangs[z], far + stands[z]] : [stands[z], hangs[z] - far];
        pose[y] = low + (high - low) * over - under; pose[z] = from + (to - from) * over + (sat ? -moved : moved);
      }
    } else {
      const lift = (on: number) => rise * (down ? ease(on, 0.15, 1) : ease(on, 0, 0.66)) + 5 * Math.sin(Math.PI * on) - floor;
      if (u > 0 && u < 1) Object.assign(pose, { lfy: lift(Math.min(1, u + 0.05)), rfy: lift(u), lfz: 7 * air, rfz: 4 * air, lfp: -0.15 * air, rfp: 0.1 * air });
      pose.lean = 0.3 * bent + 0.12 * air; pose.nod = -0.1 * bent + (down ? 0.12 * air : 0);
    }
    pose.hip = pelvis - floor;
    const then = t + REACHES, near = this.uAt(then), level = this.floorAt(near), sinks = this.pelvisAt(then) - level - pose.hip;
    if (sat) this.props(pose, ease(t, 0, leans * 0.85) * (1 - ease(u, 0.5, 0.86)), [31, 12 - level, 15 - far * this.goneAt(near)], sinks);
    else if (seat) this.props(pose, ease(t, 0.05, leans * 0.85) * (1 - ease(t, leans + 0.82 * moves, leans + moves + rests)), [30, rise + 15 - level, far * this.goneAt(near) - far + SEAT.ahead - 7], sinks);
    // Ohne Polster holen die Arme Schwung.
    else for (const side of [-1, 1] as const) bring(pose, side, [42 + 5 * air, 44 + 24 * air, -16 * bent + 22 * air + 6], Math.max(bent, air), { elbow: 0.1 });
    measure(pose);
    look.leap = seat ? u > 0 : t > leans * 0.5; look.free = !this.stands;
  }
  /** Beide Hände stützen sich auf, bei `at`: wie weit aussen, wie hoch, wie weit vorn. `sinks` ist, wie viel höher das Becken dann ist. */
  private props(pose: Pose, share: number, [out, high, near]: V3, sinks: number) {
    if (share <= 0) return;
    const trunk = trunkOf(pose);
    for (const side of [-1, 1] as const) {
      const [x, y, z] = trunk.back([out * side, high - sinks, near]);
      // Der Arm stützt, das Gelenk ist nach hinten gebeugt: Die Handfläche liegt unten, die Finger zeigen nach aussen.
      bring(pose, side, [side * x, y, z], share, { elbow: -0.6, palm: 0.2, bend: -0.6 });
      // Auf dem Weg dorthin gehen sie über die Kante, nicht durch sie hindurch.
      const over = 4 * share * (1 - share); if (side < 0) { pose.ly += 11 * over; pose.lx -= 4 * over; } else { pose.ry += 11 * over; pose.rx += 4 * over; }
    }
  }
}
