import { ankleOf, armTo, besideHead, GRIPS, handFrame, handOf, HANGS, headFrame, hipOf, legsOf, lookAt, measure, outside, REST, shoulderOf, throughPocket, wantsPocket, wristLine, type Look, type Moment, type Pose, type Tap } from "@/figur3d/haltung";
import { armIn, bodyIn, footIn, gaitFor, type Beat, type Gait } from "@/figur3d/gang";
import type { Grip } from "@/figur3d/hand";
import { BONES, SHOE } from "@/figur3d/koerper";
import { trunkOf, type Spine } from "@/figur3d/rumpf";
import { add, between, clamp, dot, ease, length, normal, sub, times, type V3 } from "@/figur3d/mathe";

/**
 * Vom Wollen zur Bewegung. `haltung.ts` sagt, wie er stehen will; hier kommt er
 * hin wie ein Körper: Die Augen gehen voraus, dann Kopf, Schultern, Becken, und
 * alles hat sein eigenes Gewicht. Die Füsse stehen auf dem Boden und treten
 * einzeln um, statt sich mitzudrehen.
 */

type Key = keyof Pose;
const KEYS = Object.keys(REST) as Key[];
const TURN = Math.PI * 2;
/** Der kürzeste Weg von einem Winkel zum anderen. */
export const around = (angle: number) => angle - TURN * Math.round(angle / TURN);

/** Wie straff und wie stark gedämpft jedes Gelenk folgt. Leichtes ist flink, Schweres träge, Loses schwingt nach. */
const SPRING = new Map<Key, readonly [stiff: number, damp: number]>();
for (const [stiff, damp, keys] of [
  [34, 1, "eyeX eyeY"],
  [12.5, 0.66, "nod turn tilt"],
  [10, 0.74, "lean sway twist hips hipRoll"],
  [13, 0.86, "hip hipX hipZ seat"],
  [9, 1, "x z"],
  [5.2, 1, "lie"],
  [14, 0.64, "lx ly lz lFar lElbow rx ry rz rFar rElbow"],
  [12, 0.42, "lw rw lBend rBend"],
  [11, 0.8, "lPalm rPalm"],
  [18, 1, "y pitch roll squash lfx lfy lfz lfp lfw rfx rfy rfz rfp rfw"],
  [10, 0.8, "tailA tailB tailUp tailSide tailOver"],
  [15, 0.78, "cap phones keys gum drop yoyo stars"],
] as const) for (const key of keys.split(" ")) SPRING.set(key as Key, [stiff, damp]);
/** Was im Sprung sofort gehorcht, sonst verwischte die Feder den Absprung. */
const SHARP = new Set<Key>(["y", "hip", "squash", "pitch", "lfp", "rfp", "lfy", "rfy", "lfz", "rfz"]);
/** Was seinem eigenen Gewicht folgt, auch wenn der Rest straffer wird. */
const LOOSE = new Set<Key>(["x", "z", "eyeX", "eyeY", "tailA", "tailB", "tailUp", "tailSide", "tailOver", "cap", "phones", "keys", "gum", "drop", "yoyo", "stars"]);

/** Das folgt nicht aus dem Ziel, sondern aus der Bewegung selbst. */
const DERIVED = new Set<Key>(["breath", "lid", "tailLag", "tailDrop", "yaw", "leanTop", "swayTop", "twistTop", "press"]);

/** So schnell dreht sich der Körper höchstens, und so schnell kommt er in Schwung (je Sekunde). */
const SPIN = 3.1, EFFORT = 17;
/** So weit geht das Becken beim Umtreten über den Fuss, der steht: ganz hinüber ginge nur, wer langsam tritt. */
const ONTO = 0.42;
/** So straff kommt er beim Anfahren nach: Er muss sein Gewicht erst in Gang bringen. */
const HEAVE = 6;
/** Weiter als so dreht und schiebt sich das Becken nicht über die Füsse hinaus, und weiter als so der Kopf nicht über die Schultern. */
const HIPS = 0.62, LEAN = 9, NECK = 1.1;

/** Diese gehen im Kreis, und diese sind Winkel; alles andere sind Wege. */
const TURNS = new Set<Key>(["yaw", "pitch"]), ANGLES = new Set<Key>(KEYS.filter((key) => /nod|turn|tilt|lean|sway|twist|hips|Palm|Bend|lw|rw|lfp|rfp|lfw|rfw|Elbow/.test(key)));
/** So lange braucht ein neues Ziel, bis es ganz gilt, in Sekunden. Der Rumpf geht voraus, das Handgelenk kommt zuletzt. */
const FADE = 0.24, FIRST = new Set<Key>(["lean", "sway", "twist", "hips", "hipX", "hipZ"]), LAST = new Set<Key>(["lw", "lBend", "lPalm", "rw", "rBend", "rPalm"]);
/** Muss er sich dafür setzen, legen oder aufrichten, dauert es länger, höchstens so lange. Die Füsse kommen dann zuletzt nach, beim Aufrichten gehen sie voraus. */
const SETTLES = 0.95, FEET = new Map<Key, 0 | 1>([["lfx", 0], ["lfy", 0], ["lfz", 0], ["lfp", 0], ["rfx", 1], ["rfy", 1], ["rfz", 1], ["rfp", 1]]), DEEP = new Set<Key>(["hip", "lie", "seat"]);

/** Frei im Raum: wohin er geht, wohin er sich im Stand wendet (0 ist genau auf uns zu, im Bogenmass), und was an der Haltung noch anders ist. */
export type Course = {
  heading: number; rest: number;
  /** Wie weit ihn die Bühne in diesem Bild wirklich getragen hat. In einer Kurve schaut er schon voraus, und rückwärts geht es gegen den Blick; ohne Angabe ist es geradeaus. */
  by?: { x: number; z: number };
  /** Er geht nicht, er setzt nur ein paar Schrittchen: rückwärts an eine Kante. */
  small?: boolean;
  /** Was er dort tut: Ändert es sich, geht die Haltung weich hinüber. */
  what?: string; shape?: (look: Look, walking: boolean) => void;
};

type Spot = { x: number; z: number; yaw: number };
type Lead = { x: number; z: number; speed: number; counts: number };
type Foot = Spot & {
  side: -1 | 1; up: number; tip: number;
  /** Wie er zuletzt aufgesetzt hat: mit der Ferse voran, oder flach. Von dort legt sich die Sohle hin. */
  set: number;
  /**
   * Ist er unterwegs, steht hier, woher er kommt, wo der Körper dann ist und wie
   * weit er schon ist. Unter 0 steht er noch, aber das Gewicht geht
   * schon hinüber. Beim Gehen gibt der Gang das Tempo vor, dann dauert er 0.
   */
  swing: (Spot & { up: number; tip: number; t: number; lasts: number; to: Spot; /** Wie weit er dafür vorgreift, weil die Bühne fährt, wie schnell sie dabei war, und wie viel davon noch gilt. */ lead?: Lead }) | null;
};
const foot = (side: -1 | 1): Foot => ({ side, x: side < 0 ? REST.lfx : REST.rfx, z: side < 0 ? REST.lfz : REST.rfz, yaw: REST.yaw + (side < 0 ? REST.lfw : REST.rfw), up: 0, tip: 0, set: 0, swing: null });

export class Motion {
  /** Die Haltung, wie sie gerade ist. */
  readonly now: Pose = { ...REST };
  private readonly speed = Object.fromEntries(KEYS.map((key) => [key, 0])) as Pose;
  readonly feet: readonly [Foot, Foot] = [foot(-1), foot(1)];
  /** Ob gerade umgetreten wird: Dann holt auch der zweite Fuss auf. Und welcher zuletzt dran war. */
  private shuffling = false;
  private stepped: Foot["side"] = 1;
  /** Wohin der Kopf schaut, und wie schnell er sich dreht. Er hat sein eigenes Ziel, der Körper kommt unter ihm nach. */
  private head = { yaw: REST.yaw, speed: 0, reach: NECK };
  /** Wie lange eine Drehung schon läuft: Das Becken fängt später an als der Kopf. */
  private turning = 0;
  /** Wie weit das Becken über das Standbein geschoben ist, und wie schnell es sich dabei bewegt. */
  private over = { x: 0, z: 0, vx: 0, vz: 0 };
  private sink = 0;
  private sinking = 0;
  /** Wie straff er gerade folgt, 0 bis 1: im Sprung und beim Tanzen. */
  private tight = 0;
  /** Wie weit jede Hand ihrem Gelenk nachhängt: zur Seite und zur Handfläche, und wie schnell sich das ändert. */
  private drag = [-1, 1].map(() => ({ aside: 0, bend: 0, va: 0, vb: 0 }));
  /** Wohin die Ellbogen gerade zeigen, links und rechts. */
  private elbows: [V3, V3] | null = null;
  /** Wie weit jede Hand in der Bauchtasche steckt, und was ihre Finger gerade tun. */
  private tucked: [number, number] = [1, 1];
  private grips: [Grip, Grip] = [GRIPS.ruht, GRIPS.ruht];
  /** Wie weit der Bauch jede Hand gerade aus dem Weg drückt: Um die Ecke herum kommt das weich. */
  private pushed: [V3, V3] | null = null;
  /** Was die Hände an einem festen Ort hält, und was die Finger dort gerade tun. */
  private still = { share: [0, 0], places: [null, null] as (V3 | null)[], tapping: 0, taps: [] as readonly Tap[] };
  private curling = [0, 1].map(() => GRIPS.ruht.map(() => 0));
  private chest = { lean: { at: 0, v: 0 }, sway: { at: 0, v: 0 }, twist: { at: 0, v: 0 }, press: { at: 0, v: 0 }, lift: 0, before: 0 };
  private tail = { yaw: REST.yaw, turning: 0, y: 0, falling: 0 };
  private blink = { left: 0, rest: 0 };
  /** Dreht er sich auf einem Ballen, bleibt der genau hier. */
  private pin: { foot: Foot; x: number; z: number } | null = null;
  /** Wie lange seine Füsse schon in der Luft sind. */
  private aloft = 0;
  /** Wie schnell er wirklich ist. Die Bühne fährt auf einen Schlag los und hält auf einen Schlag an; er selbst hat Gewicht, kommt nach und federt aus. */
  private pace = 0;
  private stage = { x: 0, z: 0, way: 0 };
  /** Die Richtung, in die es gerade geht, und wie schnell sie sich ändert. */
  private dir = { x: 1, z: 0 };
  private turnings = { at: 0, veer: 0 };
  private step = 0;
  /** Der erste Schritt ist kürzer: Der andere Fuss steht ja noch unter ihm statt weit vorn. */
  private short = 1;
  /** Ob er geht oder läuft, 0 bis 1. Auch das wechselt er nicht auf einen Schlag. */
  private hurry = 0;
  /** So viele Zyklen macht er gerade in der Sekunde. */
  private beats = 1;
  /** Wie viel vom Takt des Gehens gerade gilt, 0 bis 1, und was er jetzt dazugibt. */
  private going = 0;
  private beat: Beat | null = null;
  /** Wo die Hände im Takt sind, und wie schnell: für Gelenke, die nachhängen. */
  private arms: ({ elbow: V3; hand: V3; v: V3 } | null)[] = [null, null];
  private rush = 0;
  /** Greift er nach etwas Neuem, geht jede Hand ihren eigenen Weg dorthin: von wo, mit welchem Schwung, wie lange schon und wie lange insgesamt. */
  private ways: ({ from: V3; v: V3; t: number; lasts: number } | null)[] = [null, null];
  private doing = "";
  /** Wo die Hände eben waren, und wie schnell sie sind. */
  private hands: { at: V3; v: V3 }[] = [];
  /** Hängende Arme pendeln: wie weit sie ausschlagen, zur Seite und nach vorn, und wie schnell ihre Schulter gerade ist. */
  private loose = [0, 1].map(() => ({ x: 0, z: 0, vx: 0, vz: 0, sx: 0, sz: 0, ax: 0, az: 0 }));
  /** Was er zuletzt wollte. Will er etwas Neues, geht das Ziel weich dorthin hinüber, statt umzuspringen. */
  private wanted = { what: "", since: 0, raw: { ...REST } as Pose, goal: { ...REST } as Pose, from: { ...REST } as Pose, t: 1, lasts: FADE, feet: 0 };
  private walk: Moment["walk"] = 0;
  private keeps: NonNullable<Look["keeps"]> = {};
  /** So lange hebt er den Schweif noch über die Kante, von der er gerade kommt. */
  private clears = 0;

  /** Sofort dorthin, ohne Weg. */
  settle(moment: Moment) {
    const look = lookAt(moment);
    Object.assign(this.now, look.pose);
    for (const key of KEYS) this.speed[key] = 0;
    Object.assign(this.wanted, { what: `${moment.mood} ${moment.trick} ${moment.walk} 0`, since: moment.since, raw: { ...look.pose }, goal: { ...look.pose }, t: 1 });
    this.head = { yaw: this.now.yaw + this.now.turn, speed: 0, reach: NECK };
    this.elbows = this.pushed = null; this.hands = []; this.ways = [null, null];
    for (const key of ["lean", "sway", "twist"] as const) this.chest[key] = { at: this.now[key], v: 0 };
    Object.assign(this.chest, { press: { at: 0, v: 0 }, lift: 0, before: 0 });
    this.tucked = [Number(wantsPocket(look.pose, -1)), Number(wantsPocket(look.pose, 1))];
    Object.assign(this.still, { share: [0, 0], places: [null, null], tapping: 0, taps: [] });
    this.curling = this.grips.map((grip) => grip.map(() => 0));
    this.grips = [GRIPS[this.tucked[0] ? "steckt" : look.left], GRIPS[this.tucked[1] ? "steckt" : look.right]];
    this.tail = { yaw: this.now.yaw, turning: 0, y: this.now.y, falling: 0 };
    for (const one of this.feet) { const home = this.home(one); Object.assign(one, { x: home.x, z: home.z, yaw: home.yaw, swing: null }); }
  }

  /**
   * Ein Stück Zeit weiter. `way` ist, wie weit die Bühne ihn dabei zur Seite
   * getragen hat, in Einheiten der Figur: Dann geht er, statt zu gleiten.
   */
  update(wish: Omit<Moment, "walk" | "step" | "pace">, seconds: number, way = 0, course?: Course): Look {
    const dt = clamp(seconds, 0.001, 0.1), stood = this.walk === 0;
    this.dir = course ? { x: Math.sin(course.heading), z: Math.cos(course.heading) } : { x: way < 0 || (way === 0 && this.dir.x < 0) ? -1 : 1, z: 0 };
    const by = course?.by ?? { x: this.dir.x * Math.abs(way), z: this.dir.z * Math.abs(way) }, gait = this.drive(dt, course?.small ? 0 : way, by, course?.heading);
    if (stood && this.walk) { this.setOff(); this.keeps = {}; }

    const look = lookAt({ ...wish, walk: this.walk, step: this.step, pace: clamp(this.pace / 250, 0, 1) }), { pose } = look;
    if (course) {
      // Im Raum: Er geht, wohin er will, und steht, wie er will.
      // Sobald es losgeht, gilt der Weg, auch wenn er noch keinen Schritt gemacht hat: Sonst schaute er kurz zurück.
      pose.yaw = this.walk || (way !== 0 && !course.small) ? course.heading : course.rest + pose.yaw + wish.facing * REST.yaw;
      if (this.walk) { pose.turn = -0.14 * Math.sin(course.heading); pose.tailSide = 0.25; }
      look.keeps = this.keeps;
      course.shape?.(look, this.walk !== 0);
      // Rückt er an ein Möbel heran oder kommt davon herunter, geht der Schweif darüber und nicht hindurch.
      this.clears = course.small ? 0.8 : Math.max(0, this.clears - dt); if (this.clears) pose.tailOver = 1;
      measure(pose);
    }
    if (this.walk) this.leanInto(pose);
    const doing = this.walk ? "geht" : (course?.what ?? ""), takes = doing !== this.doing && !this.walk && course !== undefined; this.doing = doing;
    this.change(look, `${wish.mood} ${wish.trick} ${this.walk} ${course?.what ?? 0}`, wish.since, dt);
    this.follow(look, dt);
    const at = this.step % 1;
    this.beat = this.going > 0 ? bodyIn(gait, at) : null;
    const grounded = !look.free && this.now.y < 0.6 && Math.abs(this.now.lie) < 0.05 && Math.abs(around(this.now.pitch)) < 0.05;
    this.place(look, dt, by, this.walk ? gait : null, grounded);
    this.trail(dt);
    this.sway(dt);
    this.dangle(dt);
    this.handle(look, dt, gait, at, takes);
    const elbows = this.bend(dt);
    this.swish(elbows, dt);
    const tap = ease(this.still.tapping, 0, 1), grips = tap > 0 ? (this.grips.map(([base, middle, index, aside, over, tipAside, tipOver], one): Grip => { const on = this.still.taps[one] ?? {}; return [base + tap * (on.base ?? 0), middle + tap * (on.middle ?? 0), index, aside, over + tap * (on.over ?? 0), tipAside, tipOver + tap * (on.tipOver ?? 0), tap * (on.roll ?? 0)]; }) as [Grip, Grip]) : this.grips;
    return { ...look, pose: this.shown, elbows, grips, tucked: this.tucked };
  }

  /**
   * Wie schnell er wirklich ist. Was ihn trägt, fährt auf einen Schlag los; er hat
   * Gewicht, bleibt erst ein Stück zurück, holt auf und federt am Ende aus. Daraus
   * folgt der Gang, und wie viel von seinem Takt schon gilt.
   */
  private drive(dt: number, way: number, by: { x: number; z: number }, heading?: number): Gait {
    const { speed, stage, turnings } = this, asked = Math.min(Math.abs(way) / dt, 420), fast = Math.hypot(by.x, by.z) / dt, most = fast > 420 ? 420 / fast : 1, x = (by.x / dt) * most, z = (by.z / dt) * most, before = this.pace;
    stage.way += (asked - stage.way) * (1 - Math.exp(-dt * 16));
    if (stage.way > (this.walk ? 11 : 24)) this.walk = way > 0 ? 1 : way < 0 ? -1 : this.walk;
    else this.walk = 0;
    speed.x -= x - stage.x; speed.z -= z - stage.z; stage.x = x; stage.z = z;
    this.pace = Math.hypot(x + speed.x, z + speed.z);
    this.rush += ((this.pace - before) / dt - this.rush) * (1 - Math.exp(-dt * 16));
    const veer = heading === undefined || !this.walk ? 0 : clamp(around(heading - turnings.at) / dt, -4, 4);
    turnings.at = heading ?? 0; turnings.veer += (veer - turnings.veer) * (1 - Math.exp(-dt * 7));
    this.going = clamp(this.going + (this.walk ? dt / 0.34 : -dt / 0.3), 0, 1);
    this.hurry += clamp(ease(this.pace, 190, 265) - this.hurry, -dt * 4, dt * 4);
    const gait = gaitFor(Math.max(this.pace, 14), this.hurry);
    // Wer abbremst, lässt den Fuss nicht in der Luft stehen: Der Schritt geht in seinem Takt zu Ende. Und muss er für ein zu kurzes Bein in die Knie, kommt der nächste Schritt eher.
    this.beats = Math.max(this.pace / (gait.stride * this.short), this.walk && this.feet.some(({ swing }) => swing) ? 1.15 : 0) * (1 + 0.16 * clamp(-this.sink - 3, 0, 12));
    // Schneller als in einem Fünftel einer Sekunde kommt aber kein Fuss nach vorn.
    this.beats = Math.min(this.beats, (1 - gait.duty) * 5);
    if (this.going > 0) this.step += this.beats * dt;
    return gait;
  }

  /** Der erste Schritt: Es geht der Fuss, der weiter hinten steht, und aus einer halben Drehung heraus der, zu dessen Seite es geht. Vorher kommt das Gewicht auf den anderen. */
  private setOff() {
    if (this.going > 0.5) return;
    const { now, feet, dir } = this, [left, right] = feet, turn = around(Math.atan2(dir.x, dir.z) - now.yaw);
    /** Wie weit ein Fuss auf dem neuen Weg schon voraus ist. */
    const ahead = ({ x, z }: Foot) => (x - now.x) * dir.x + (z - now.z) * dir.z;
    const off = ahead(left) - ahead(right), moving = feet.find(({ swing }) => swing && swing.t > 0 && swing.t < 0.5);
    const first = moving ?? (Math.abs(turn) > 1.5 ? (turn < 0 ? left : right) : Math.abs(off) > 3 ? (off < 0 ? left : right) : this.stepped < 0 ? right : left), at = moving ? 0.62 : 0.47;
    this.step = Math.ceil(this.step) + at + (first.side < 0 ? 0 : 0.5); this.short = clamp((ahead(first === left ? right : left) + 23) / 46, 0.36, 1);
    // Ist gerade einer in der Luft, macht er von dort aus den ersten Schritt. Kommt er schon herunter, setzt er auf, und der andere geht.
    for (const one of feet) { one.set = 0; one.swing = one === moving ? { ...one, t: 0.01, lasts: 0, to: now } : null; }
  }

  /** In Kurven gehen Kopf und Schultern voraus, und er legt sich nach innen. Zum Anfahren beugt er sich vor, zum Bremsen zurück. */
  private leanInto(pose: Pose) {
    const { veer } = this.turnings, bank = clamp(this.pace * veer * 0.00042, -0.13, 0.13);
    pose.turn += clamp(0.36 * veer, -0.55, 0.55); pose.twist += clamp(0.1 * veer, -0.16, 0.16);
    pose.sway -= bank; pose.hipX += 16 * bank; pose.tilt += 0.5 * bank; pose.lean += clamp(0.0003 * this.rush, -0.05, 0.1);
  }

  /** Der Übergang von dem, was er eben noch wollte, zu dem, was er jetzt will. Drehungen gehen ihren eigenen Weg. */
  private change({ pose, leap }: Look, what: string, since: number, dt: number) {
    const { wanted } = this;
    // Auch wer mitten in derselben Nummer etwas ganz anderes will, bekommt einen Übergang.
    const jumps = KEYS.some((key) => !TURNS.has(key) && Math.abs(pose[key] - wanted.raw[key]) > (ANGLES.has(key) ? 0.5 : 16));
    Object.assign(wanted.raw, pose);
    if (jumps || what !== wanted.what || since < wanted.since - 0.05) {
      const sinks = wanted.goal.hip - pose.hip, tips = Math.abs(pose.lie) - Math.abs(wanted.goal.lie), far = leap ? 0 : Math.max((Math.abs(sinks) - 12) / 40, 0.6 * Math.abs(tips));
      Object.assign(wanted, { what, from: { ...wanted.goal }, t: 0, lasts: clamp(FADE + far, FADE, SETTLES), feet: far < 0.2 ? 0 : tips > 0.3 ? 2 : sinks > 12 ? 1 : -1 });
    }
    wanted.t = Math.min(1.5, wanted.t + dt / wanted.lasts); wanted.since = since;
    const [first, share, last] = [ease(wanted.t, 0, 0.6), ease(wanted.t, 0, 1), ease(wanted.t, 0.3, 1.5)];
    const from = [0, 0.05, 0.65][Math.max(0, wanted.feet)], steps = [0, 1].map((side) => ease(wanted.t, from + 0.15 * side, from + 0.7 + 0.15 * side)), deep = wanted.feet < 0 ? ease(wanted.t, 0.3, 1.2) : share;
    if (last < 1) for (const key of KEYS) if (!TURNS.has(key)) pose[key] = wanted.from[key] + (pose[key] - wanted.from[key]) * (wanted.feet && FEET.has(key) ? steps[FEET.get(key)!] : wanted.feet && DEEP.has(key) ? deep : FIRST.has(key) ? first : LAST.has(key) ? last : share);
    // Im Liegen kommen die Füsse über die Kante, nicht durch sie hindurch.
    if (wanted.feet === 2 && last < 1) { const out = 15 * ease(wanted.t, 0, 0.6) * (1 - ease(wanted.t, 0.8, 1.5)); pose.lfz += out; pose.rfz += out; }
    // Auf dem Boden setzt er einen Fuss nach dem anderen vor, und hebt ihn dabei an.
    if (Math.abs(wanted.feet) === 1 && last < 1 && !leap) { const lifts = 28 * Math.min(1, Math.abs(pose.lfz - wanted.from.lfz) / 20); pose.lfy += lifts * steps[0] * (1 - steps[0]); pose.rfy += lifts * steps[1] * (1 - steps[1]); }
    Object.assign(wanted.goal, pose);
  }

  /** Die Hände: Die Finger gehen weich von einem Griff zum nächsten, und in die Tasche geht es nur durch den Eingriff. */
  private handle({ pose: to, left, right, fixed, taps }: Look, dt: number, gait: Gait, step: number, takes: boolean) {
    const { now, shown } = this, parts = Math.max(1, Math.ceil(dt * 120)), part = dt / parts;
    // In die Tasche will sie nur, wenn sie dort bleiben soll. Kommt sie bloss daran vorbei, zöge der Eingriff an ihr.
    const into = ([-1, 1] as const).map((side) => wantsPocket(this.wanted.raw, side));
    this.grips = ([into[0] ? "steckt" : left, into[1] ? "steckt" : right] as const).map((hand, one) => (this.grips[one] as readonly number[]).map((value, finger) => {
      const speed = this.curling[one], grip = GRIPS[hand] as readonly number[];
      for (let step = 0; step < parts; step += 1) { speed[finger] += ((grip[finger] - value) * 400 - 40 * speed[finger]) * part; value += speed[finger] * part; }
      return value;
    }) as unknown as Grip) as [Grip, Grip];
    this.tucked = this.tucked.map((share, one) => clamp(share + (into[one] ? dt / 0.5 : -dt / 0.34), 0, 1)) as [number, number];
    const { still } = this, goal = (share: number, on: boolean, lasts: number) => clamp(share + (on ? dt : -dt) / lasts, 0, 1);
    let trunk: Spine | null = null;
    const [s, c] = [Math.sin(now.yaw), Math.cos(now.yaw)], lag = [clamp(to.x - now.x, -12, 12), clamp(to.z - now.z, -12, 12)], round = (x: number, z: number): V3 => [c * x - s * z, 0, s * x + c * z];
    const before = this.pushed, soft = 1 - Math.exp(-dt * 25), pushed = ([-1, 1] as const).map((side, one): V3 => { const free = handOf(now, side), push = sub(throughPocket(free, side, this.tucked[one]), free); return before ? between(before[one], push, soft) : push; }) as [V3, V3];
    this.pushed = pushed;
    still.tapping = goal(still.tapping, Boolean(taps), 0.25);
    if (taps) still.taps = taps;
    for (const side of [-1, 1] as const) {
      const one = side < 0 ? 0 : 1, loose = add(handOf(now, side), pushed[one]), place = fixed?.[one], old = still.places[one];
      still.share[one] = goal(still.share[one], Boolean(place), 0.35);
      // Gemerkt wird der Ort im Zimmer: Steht er einen Schritt weiter, geht der Körper hin, und die Hand bleibt unterdessen, wo sie ist.
      if (place) { const there = add(place, round(now.x + lag[0], now.z + lag[1])); still.places[one] = old ? between(old, there, 1 - Math.exp(-dt * 26)) : there; }
      else if (still.share[one] === 0) still.places[one] = null;
      // Ist er noch nicht ganz dort, wo er hinwollte, gleicht der Arm das aus.
      const held = still.places[one]; let at = held ? between(loose, (trunk ??= trunkOf(shown)).back(sub(held, round(now.x, now.z))), ease(still.share[one], 0, 1)) : loose;
      // Unterwegs pendelt der Arm gegen das Bein.
      const share = ease(this.going, 0, 1) * (1 - this.tucked[one]) * (1 - ease(still.share[one], 0, 1)), shoulder = shoulderOf(side);
      if (share > 0) {
        const { elbow, hand } = armIn(gait, step + (side < 0 ? 0 : 0.5), side, BONES.upperArm * HANGS, BONES.lowerArm * HANGS), before = this.arms[one];
        this.arms[one] = { elbow, hand, v: before ? times(sub(hand, before.hand), share / dt) : [0, 0, 0] };
        at = between(at, outside(add(shoulder, hand), 8, 1), share);
      } else this.arms[one] = null;
      at = this.carry(one, side, at, handOf(this.wanted.raw, side), takes, dt);
      // Was lose hängt, pendelt. Was etwas hält oder in der Tasche steckt, nicht.
      const hangs = ease((shoulder[1] - at[1]) / (length(sub(at, shoulder)) || 1), 0.6, 0.85) * (1 - ease(still.share[one], 0, 0.6)) * (1 - this.tucked[one]), swing = this.loose[one];
      if (hangs > 0) { const x = 10 * Math.tanh(swing.x / 10), z = 13 * Math.tanh(swing.z / 13); at = between(at, outside([at[0] + x, at[1] + (x * x + z * z) / 90, at[2] + z], 8, 1), hangs); }
      const far = length(sub(at, shoulder));
      if (side < 0) Object.assign(shown, { lx: at[0], ly: at[1], lz: at[2], lFar: far });
      else Object.assign(shown, { rx: at[0], ry: at[1], rz: at[2], rFar: far });
    }
  }

  /**
   * Der Weg zu einer neuen Arbeit: Die Hand holt ein klein wenig aus, kommt in
   * Fahrt, bremst wieder, und das in einem Bogen nach aussen. Je weiter, desto länger.
   */
  private carry(one: number, side: -1 | 1, at: V3, goal: V3, takes: boolean, dt: number): V3 {
    const last = this.hands[one];
    if (takes && last && this.tucked[one] === 0) { const far = length(sub(goal, last.at)); if (far > 8) this.ways[one] = { from: last.at, v: last.v, t: 0, lasts: clamp(0.34 + far / 250, 0.38, 0.75) }; }
    const way = this.ways[one];
    if (way) {
      way.t += dt;
      const t = clamp((way.t - 0.07) / way.lasts, 0, 1), e = t ** 3 * (10 - 15 * t + 6 * t * t) - 0.06 * Math.sin(Math.PI * clamp(t / 0.34, 0, 1)) ** 2, rolls = 0.1 * (1 - Math.exp(-way.t / 0.1)) * (1 - t), far = length(sub(at, way.from)), round = Math.sin(Math.PI * clamp(e, 0, 1));
      const straight = between(add(way.from, times(way.v, rolls)), at, e), bowed: V3 = [straight[0] + side * 0.1 * far * round, straight[1] + 0.05 * far * round, straight[2]];
      at = between(outside(bowed, 8, 1), at, ease(t, 0.6, 1));
      if (t >= 1 || this.tucked[one] > 0) this.ways[one] = null;
    }
    this.hands[one] = { at, v: last ? times(sub(at, last.at), 1 / dt) : [0, 0, 0] };
    return at;
  }

  /** Wohin lose Arme ausschlagen: Zieht die Schulter los, bleiben sie zurück, hält sie an, schwingen sie weiter, und in einer schnellen Drehung gehen sie nach aussen. */
  private dangle(dt: number) {
    const { now, speed, chest } = this, [s, c] = [Math.sin(now.yaw), Math.cos(now.yaw)], spin = speed.yaw + speed.twist * 0.6 + chest.twist.v * 0.4, soft = 1 - Math.exp(-dt * 22), parts = Math.max(1, Math.ceil(dt * 120)), part = dt / parts, walks = this.walk ? 0 : 1;
    for (const [one, side] of ([-1, 1] as const).entries()) {
      const arm = this.loose[one], x = speed.hipX + walks * (c * speed.x - s * speed.z) - 48 * speed.sway, z = speed.hipZ + walks * (s * speed.x + c * speed.z) + 48 * speed.lean - 25 * side * spin;
      arm.ax += (clamp((x - arm.sx) / dt, -900, 900) - arm.ax) * soft; arm.az += (clamp((z - arm.sz) / dt, -900, 900) - arm.az) * soft; arm.sx = x; arm.sz = z;
      for (let step = 0; step < parts; step += 1) {
        arm.vx += (-0.5 * arm.ax + 25 * side * 0.5 * spin * spin - 40 * arm.x - 4.6 * arm.vx) * part; arm.vz += (-0.5 * arm.az - 40 * arm.z - 4.6 * arm.vz) * part;
        arm.x += arm.vx * part; arm.z += arm.vz * part;
      }
    }
  }

  /** Die Hand ist schwer und das Gelenk locker: Zieht der Arm los, kommen die Finger nach, und hält er an, schwingen sie weiter. */
  private swish(elbows: [V3, V3], dt: number) {
    const { now, speed, shown } = this, parts = Math.max(1, Math.ceil(dt * 120)), part = dt / parts;
    for (const [one, side] of ([-1, 1] as const).entries()) {
      const drag = this.drag[one], hand = handFrame(shown, side, wristLine(shown, side, elbows[one]), elbows[one], this.tucked[one]), loose = 1 - this.tucked[one];
      const own: V3 = side < 0 ? [speed.lx, speed.ly + 0.5 * speed.hip, speed.lz] : [speed.rx, speed.ry + 0.5 * speed.hip, speed.rz], swings = this.arms[one]?.v, v = swings ? add(own, swings) : own;
      const to = { aside: 0.3 * loose * Math.tanh((0.0034 / 0.3) * dot(v, [hand[0], hand[1], hand[2]])), bend: -0.42 * loose * Math.tanh((0.0034 / 0.42) * dot(v, [hand[8], hand[9], hand[10]])) };
      for (let step = 0; step < parts; step += 1) {
        drag.va += ((to.aside - drag.aside) * 300 - 19 * drag.va) * part; drag.vb += ((to.bend - drag.bend) * 300 - 19 * drag.vb) * part;
        drag.aside += drag.va * part; drag.bend += drag.vb * part;
      }
      const quiet = 1 - 0.8 * this.still.share[one], bend = drag.bend * quiet + ease(this.still.tapping, 0, 1) * (this.still.taps[one]?.bend ?? 0);
      if (side < 0) { shown.lw = now.lw + drag.aside * quiet; shown.lBend = now.lBend + bend; }
      else { shown.rw = now.rw + drag.aside * quiet; shown.rBend = now.rBend + bend; }
    }
  }

  private follow({ pose: to, leap = false, flow = false, free = false, spin = false }: Look, dt: number) {
    this.tight = clamp(this.tight + (leap || flow ? dt : -dt) / 0.16, 0, 1);
    const { now, speed, head, blink } = this, parts = Math.max(1, Math.ceil(dt * 120)), part = dt / parts;

    // Der Körper dreht sich über den Füssen: nur so weit, wie sie es lassen, und mit jedem Schritt ein Stück weiter.
    const wayRound = around(to.yaw - now.yaw);
    this.turning = Math.abs(wayRound) > 0.5 ? this.turning + dt : 0;
    if (spin) { const before = now.yaw; now.yaw += wayRound * (1 - Math.exp(-dt * 40)); speed.yaw = (now.yaw - before) / dt; }
    else for (let step = 0; step < parts; step += 1) {
      const left = around(to.yaw - now.yaw), base = free || this.walk ? left : this.feet.reduce((sum, { side, yaw }) => sum + around(yaw - (side < 0 ? now.lfw : now.rfw) - now.yaw) / 2, 0);
      const goal = clamp(left, base - HIPS, base + HIPS), effort = EFFORT * (Math.abs(left) > 0.5 ? ease(this.turning, 0.06, 0.24) : 1);
      speed.yaw = clamp(speed.yaw + clamp(goal * 90 - 17 * speed.yaw, -effort, effort) * part, -SPIN, SPIN);
      now.yaw += speed.yaw * part;
    }

    // Der Kopf weiss zuerst, wohin es geht, und wartet dort auf den Körper. Die Augen sind noch schneller.
    const ahead = now.yaw + to.turn + around(to.yaw - now.yaw), seen = ahead - head.yaw;
    if (spin || free) { head.yaw = now.yaw + now.turn; head.speed = speed.turn; }
    else {
      for (let step = 0; step < parts; step += 1) {
        head.speed = clamp(head.speed + clamp((ahead - head.yaw) * 130 - 16 * head.speed, -62, 62) * part, -5.4, 5.4);
        head.yaw += head.speed * part;
      }
      // Für einen Blick über die Schulter dreht er ihn weiter als sonst.
      head.reach = Math.max(NECK, Math.abs(to.turn), head.reach - 1.2 * dt);
      const turned = clamp(head.yaw - now.yaw, -head.reach, head.reach);
      speed.turn = (turned - now.turn) / dt;
      now.turn = turned;
      head.yaw = now.yaw + turned;
    }
    const twist = to.twist + 0.3 * clamp(now.turn - to.turn, -1, 1), eyes = to.eyeX + 11 * clamp(seen * 0.8, -0.8, 0.8) * ease(Math.abs(seen), 0.15, 0.5);

    // Der Kopf geht in einem Bogen herum: Unterwegs senkt er sich ein wenig.
    const dips = spin || free ? 0 : 0.07 * ease(Math.abs(speed.yaw + speed.turn), 0.4, 3.4);
    // Auch von der Stelle kommt er nur so weit, wie die Füsse mitgehen.
    const held = !free && !leap && !spin && !this.walk, middle = (axis: "x" | "z") => this.feet.reduce((sum, foot) => sum + (foot[axis] - this.home(foot)[axis] + now[axis]) / 2, 0);
    const within = { x: held ? clamp(to.x, middle("x") - LEAN, middle("x") + LEAN) : to.x, z: held ? clamp(to.z, middle("z") - LEAN, middle("z") + LEAN) : to.z };

    for (const key of KEYS) {
      if (DERIVED.has(key) || (key === "turn" && !spin && !free)) continue;
      const goal = key === "twist" ? twist : key === "nod" ? to.nod + dips : key === "eyeX" ? eyes : key === "x" || key === "z" ? within[key] : to[key];
      if (key === "pitch") while (Math.abs(goal - now.pitch) > Math.PI + 0.5) now.pitch += Math.sign(goal - now.pitch) * TURN;
      // Den Schwung behält er, damit die Feder danach dort weitermacht, wo der Sprung aufhört.
      if (leap && SHARP.has(key)) { const before = now[key]; now[key] += (goal - before) * (1 - Math.exp(-dt * (16 + 44 * this.tight))); speed[key] = (now[key] - before) / dt; continue; }
      const [firm, damp] = SPRING.get(key)!, stiff = (key === "x" || key === "z") && this.walk && this.rush > 0 ? HEAVE : firm, hard = LOOSE.has(key) ? 1 : 1 + 1.1 * this.tight, pull = (stiff * hard) ** 2, brake = 2 * damp * stiff * hard;
      let at = now[key], rate = speed[key];
      for (let step = 0; step < parts; step += 1) { rate += ((goal - at) * pull - brake * rate) * part; at += rate * part; }
      now[key] = at; speed[key] = rate;
    }
    now.breath = to.breath;

    // Wer den Kopf schnell dreht, blinzelt dabei.
    const fast = Math.abs(speed.yaw + speed.turn) > 2.4;
    blink.rest -= dt; blink.left -= dt;
    if (fast && !flow && !leap && !spin && blink.rest <= 0) { blink.left = 0.15; blink.rest = 1.1; }
    now.lid = blink.left > 0 ? Math.sin((blink.left / 0.15) * Math.PI) : 0;
  }

  /** Wo ein Fuss hingehört, wenn der Körper dort steht und dorthin schaut. */
  private home({ side }: Foot, at: Spot = this.now): Spot {
    const { now } = this, [x, z, aside] = side < 0 ? [now.lfx, now.lfz, now.lfw] : [now.rfx, now.rfz, now.rfw], [s, c] = [Math.sin(at.yaw), Math.cos(at.yaw)];
    return { x: at.x + c * x + s * z, z: at.z - s * x + c * z, yaw: at.yaw + aside };
  }

  private place({ pose: to, spin = false, leap = false }: Look, dt: number, by: { x: number; z: number }, gait: Gait | null, grounded: boolean) {
    const { now, feet, speed } = this, wanted = { l: [now.lfy, now.lfp], r: [now.rfy, now.rfp] } as const;
    if (!grounded || spin) {
      // In der Luft gehören die Füsse zum Körper. Beim Drehen auf dem Ballen dreht der Fuss mit.
      // Nach dem Abheben kommen sie erst nach, im Sprung sind sie dann genau dort, wo sie hingehören.
      this.aloft = grounded ? 0 : this.aloft + dt;
      const soft = 1 - Math.exp(-dt * (grounded ? 30 : 20 + (leap ? 40 * ease(this.aloft, 0.04, 0.3) : 0)));
      if (grounded) {
        // Der Ballen bleibt liegen, und der Körper geht um ihn herum.
        const foot = wanted.l[0] <= wanted.r[0] ? feet[0] : feet[1], [up, tip] = foot.side < 0 ? wanted.l : wanted.r, ball = () => ({ x: foot.x + SHOE.ball * Math.sin(foot.yaw), z: foot.z + SHOE.ball * Math.cos(foot.yaw) });
        if (this.pin?.foot !== foot) this.pin = { foot, ...ball() };
        foot.yaw += around(this.home(foot).yaw - foot.yaw) * soft; foot.up += (up - foot.up) * soft; foot.tip += (tip - foot.tip) * soft; foot.swing = null;
        foot.x = this.pin.x - SHOE.ball * Math.sin(foot.yaw); foot.z = this.pin.z - SHOE.ball * Math.cos(foot.yaw);
        const home = this.home(foot);
        now.x += foot.x - home.x; now.z += foot.z - home.z; speed.x = speed.z = 0;
      } else this.pin = null;
      for (const one of feet) {
        if (one === this.pin?.foot) continue;
        const home = this.home(one), [up, tip] = one.side < 0 ? wanted.l : wanted.r;
        one.x += (home.x - one.x) * soft; one.z += (home.z - one.z) * soft; one.yaw += around(home.yaw - one.yaw) * soft;
        one.up += (up - one.up) * soft; one.tip += (tip - one.tip) * soft; one.swing = null;
      }
    } else {
      this.pin = null; this.aloft = 0;
      // Was steht, bleibt am Boden, wo es ist, auch wenn die Bühne weiterfährt.
      for (const one of feet) for (const at of one.swing ? [one, one.swing] : [one]) { at.x -= by.x; at.z -= by.z; }
      if (gait) this.stride(to.yaw, dt, gait);
      else this.shuffle(to, dt, wanted);
    }
    this.shiftWeight(dt, grounded && !spin);

    // Und zurück in die Maße des Körpers.
    const [s, c] = [Math.sin(now.yaw), Math.cos(now.yaw)];
    for (const { side, x, z, yaw, up, tip } of feet) {
      const dx = x - now.x, dz = z - now.z, at = { x: c * dx - s * dz, z: s * dx + c * dz, aside: around(yaw - now.yaw) };
      if (side < 0) Object.assign(this.shown, { lfx: at.x, lfz: at.z, lfw: at.aside, lfy: up, lfp: tip });
      else Object.assign(this.shown, { rfx: at.x, rfz: at.z, rfw: at.aside, rfy: up, rfp: tip });
    }
  }

  /**
   * Gehen und laufen: Ein Fuss steht, bis der Körper über ihn hinweg ist, dann greift
   * er wieder aus. Auch in der Luft rechnet er in Orten am Boden: von dort, wo er
   * stand, dorthin, wo er stehen wird. So setzt er auf, ohne zu rutschen.
   */
  private stride(yaw: number, dt: number, gait: Gait) {
    const { dir, stage, speed, pace, rush, now } = this, next = { x: now.x, z: now.z, yaw: now.yaw + clamp(0.8 * around(yaw - now.yaw), -1, 1) }, follow = 1 - Math.exp(-dt * (40 + 110 * this.going));
    const to = pace > 15 ? { x: (stage.x + speed.x) / pace, z: (stage.z + speed.z) / pace } : dir, halt = rush < -60 ? 1 + (pace * pace) / (-2 * rush) : 99, wide = 1 - ease(halt, 8, 30);
    for (const one of this.feet) {
      // Beim ersten Schritt wartet der andere Fuss, bis er an der Reihe ist.
      const due = (this.step + (one.side < 0 ? 0 : 0.5)) % 1, p = !one.swing && due > gait.duty + 0.26 ? 0.1 : due, { stands, tip, up, gone } = footIn(gait, one.swing && p > 0.4 ? Math.max(p, gait.duty) : p);
      if (!stands) one.swing ??= { ...one, tip: one.tip + footIn(gait, gait.duty).tip - footIn(gait, Math.min(gait.duty, p - this.beats * dt)).tip, t: 0, lasts: 0, to: now };
      if (stands) {
        // Wer mit der Ferse aufsetzt, legt die Sohle hin; wer flach steht, bleibt flach.
        if (one.swing) { one.set = one.tip; one.swing = null; this.short = 1; this.stepped = one.side; }
        one.up -= one.up * follow; one.tip = tip < 0 && one.set < 0 ? one.set * clamp(tip / footIn(gait, 0).tip, 0, 1) : one.tip + (Math.max(0, tip) * ease(this.going, 0, 0.6) - one.tip) * follow;
        continue;
      }
      const swing = one.swing!, t = (p - gait.duty) / (1 - gait.duty), left = Math.min(gait.land + ((1 - p) * pace) / this.beats, halt), home = this.home(one, next);
      // Der letzte Schritt ist kürzer, und er steht danach gleich so breit wie im Stand.
      home.x += 4.5 * one.side * wide * Math.cos(next.yaw); home.z -= 4.5 * one.side * wide * Math.sin(next.yaw); home.yaw += 0.28 * one.side * wide;
      swing.t = clamp(t, 0.01, 1);
      Object.assign(one, {
        x: swing.x + (home.x + to.x * left - swing.x) * gone, z: swing.z + (home.z + to.z * left - swing.z) * gone, yaw: swing.yaw + around(home.yaw - swing.yaw) * ease(t, 0, 0.9),
        up: up + swing.up * (1 - ease(t, 0, 0.3)), tip: tip + (swing.tip - footIn(gait, gait.duty).tip) * (1 - ease(t, 0, 0.5)),
      });
    }
  }

  /**
   * Im Stand: Erst wenn ein Fuss nicht mehr passt, geht er mit, einer nach dem
   * anderen. Beim Umdrehen macht der Fuss den Anfang, zu dessen Seite es geht: Er
   * dreht weit nach aussen, der andere folgt.
   */
  private shuffle(to: Pose, dt: number, wanted: { l: readonly [number, number]; r: readonly [number, number] }) {
    const { now, feet, speed, stage } = this, left = around(to.yaw - now.yaw), turns = Math.abs(left) > 0.45;
    const next = { x: now.x + clamp(to.x - now.x, -15, 15), z: now.z + clamp(to.z - now.z, -15, 15), yaw: now.yaw + clamp(left, -1.35, 1.35) };
    // Fährt die Bühne dabei, setzt er den Fuss dorthin, wo er gleich sein wird. Bremst sie unterdessen, tritt er kürzer: Sonst stünde er über den Platz hinaus, mit den Fersen im Sofa.
    const drives = Math.hypot(stage.x, stage.z), leads = (): Lead => ({ x: 0.26 * stage.x, z: 0.26 * stage.z, speed: drives, counts: 1 });
    const after = (at: Spot, lead?: Lead): Spot => (lead ? { x: at.x + lead.x * lead.counts, z: at.z + lead.z * lead.counts, yaw: at.yaw } : at);
    const off = (one: Foot) => { const home = this.home(one, after(next, leads())); return Math.hypot(home.x - one.x, home.z - one.z) + 15 * Math.abs(around(home.yaw - one.yaw)); };
    if (!feet.some(({ swing }) => swing)) {
      const limit = turns ? 9 : this.shuffling ? 5 : 6.5, lead = 9 * clamp(2 * left, -1, 1);
      // Wer anfängt, entscheidet die Richtung. Danach geht es immer abwechselnd.
      const urge = (one: Foot) => off(one) + lead * one.side - (this.shuffling && one.side === this.stepped ? 100 : 0);
      const one = feet.filter((each) => off(each) > limit).sort((a, b) => urge(b) - urge(a))[0];
      if (one) this.stepped = one.side;
      // Vor jedem Schritt geht erst das Gewicht aufs andere Bein, vor dem ersten etwas länger.
      if (one) one.swing = { ...one, t: this.shuffling ? -0.3 : -0.45, lasts: clamp(0.19 + 0.0022 * off(one), 0.2, 0.27), to: next, lead: leads() };
      this.shuffling = Boolean(one);
    }
    for (const one of feet) {
      const [up, tip] = one.side < 0 ? wanted.l : wanted.r;
      // Aus dem Gehen heraus: Was noch in der Luft ist, setzt jetzt auf.
      if (one.swing?.lasts === 0) { one.swing = { ...one, t: 0.001, lasts: 0.24, to: next, lead: leads() }; this.shuffling = true; }
      const { swing } = one;
      if (swing) swing.t = Math.min(1, swing.t + dt / swing.lasts);
      if (!swing || swing.t <= 0) {
        // Der Körper dreht sich schon weiter, oder der Fuss will gleich los: Die Ferse hebt ab.
        const pull = swing ? 0.42 : 0.5 * ease(Math.abs(around(this.home(one).yaw - one.yaw)), 0.3, 0.9);
        one.up = up; one.tip += ((tip < 0 ? tip : Math.max(tip, pull)) - one.tip) * (1 - Math.exp(-dt * 24));
        if (swing) Object.assign(swing, { up: one.up, tip: one.tip });
        continue;
      }
      if (swing.lead) swing.lead.counts = Math.min(swing.lead.counts, swing.lead.speed > 1 ? drives / swing.lead.speed : 0);
      const t = swing.t, goal = this.home(one, after(swing.to, swing.lead)), e = ease(t, 0, 0.98), far = clamp(Math.hypot(goal.x - swing.x, goal.z - swing.z) / 20, 0, 1);
      Object.assign(one, {
        x: swing.x + (goal.x - swing.x) * e, z: swing.z + (goal.z - swing.z) * e, yaw: swing.yaw + around(goal.yaw - swing.yaw) * e,
        up: swing.up + (up - swing.up) * e + (3.2 + 3.4 * far) * (swing.up > 0.4 ? 0.3 : 1) * Math.sin(Math.PI * t), tip: swing.tip * (1 - ease(t, 0, 0.6)) - 0.13 * ease(t, 0.5, 0.85),
      });
      if (t < 1) continue;
      Object.assign(one, { swing: null, up });
      // Aufsetzen: Das Gewicht kommt an, in den Knien und am Ende im Kopf.
      speed.hip -= 22 + 14 * far;
      speed.nod += 0.22 + 0.2 * far;
    }
  }

  /** Das Becken geht über den Fuss, der steht, und so tief, dass kein Bein zu kurz ist. */
  private shiftWeight(dt: number, grounded: boolean) {
    const { now, feet, over } = this, [s, c] = [Math.sin(now.yaw), Math.cos(now.yaw)];
    /** Von der Welt in die Maße des Körpers. */
    const inside = ({ x, z }: Foot) => ({ x: c * (x - now.x) - s * (z - now.z), z: s * (x - now.x) + c * (z - now.z) });
    const standing = feet.filter(({ swing }) => !swing), on = grounded && standing.length === 1 ? inside(standing[0]) : { x: 0, z: 0 };
    for (let step = 0, parts = Math.max(1, Math.ceil(dt * 120)), part = dt / parts; step < parts; step += 1) {
      over.vx += ((on.x * ONTO - over.x) * 400 - 36 * over.vx) * part; over.vz += ((on.z * ONTO - over.z) * 400 - 36 * over.vz) * part;
      over.x += over.vx * part; over.z += over.vz * part;
    }
    const { shown, beat } = this, going = ease(this.going, 0, 1);
    Object.assign(shown, now, { hipX: now.hipX + over.x * (1 - going), hipZ: now.hipZ + over.z * (1 - going) });
    if (beat) for (const key of ["hip", "hipX", "hipRoll", "hips", "twist", "sway", "lean", "tailA", "tailB", "tailUp"] as const) shown[key] += going * beat[key];
    let low = 0;
    const [thigh, shin] = legsOf(clamp(now.seat, 0, 1));
    if (grounded) for (const one of feet) {
      // Zu einem weiten Schritt geht er schon in die Knie, bevor der Fuss aufkommt.
      const { side, swing } = one, due = swing && swing.t > 0 ? (swing.lasts ? ease(swing.t, 0.25, 1) : 0) : 1;
      if (due === 0) continue;
      const on = due < 1 ? { ...this.home(one, swing!.to), up: 0, tip: 0 } : one, at = inside(on as Foot), aside = around(on.yaw - now.yaw);
      // Die Füsse in `shown` setzt `place` gleich noch einmal; bis dahin steht hier, wo sie sein werden.
      if (side < 0) { shown.lfx = at.x; shown.lfz = at.z; shown.lfy = on.up; shown.lfp = on.tip; shown.lfw = aside; }
      else { shown.rfx = at.x; shown.rfz = at.z; shown.rfy = on.up; shown.rfp = on.tip; shown.rfw = aside; }
      const [hx, hy, hz] = hipOf(shown, side), [ax, ay, az] = ankleOf(shown, side), flat = Math.hypot(hx - ax, hz - az), long = (thigh + shin) * (0.985 + 0.03 * going);
      low = Math.min(low, due * (ay + Math.sqrt(Math.max(4, long ** 2 - flat ** 2)) - hy));
    }
    // Auch das geht nicht auf einen Schlag: So schnell lässt er sich höchstens fallen.
    const pull = low < this.sink ? Math.max(-95, (low - this.sink) * 42) : (low - this.sink) * 11;
    this.sinking += clamp(pull - this.sinking, -5200 * dt, 2400 * dt);
    this.sink = Math.min(0, this.sink + this.sinking * dt);
    shown.hip += this.sink;
  }

  /**
   * Wohin die Ellbogen ausweichen. Zieht die Hand dicht an der Schulter vorbei,
   * kippt die Richtung um; der Ellbogen schwingt dann herum, statt zu springen.
   */
  private bend(dt: number): [V3, V3] {
    const { shown } = this, head = headFrame(shown), soft = 1 - Math.exp(-dt * (16 + 44 * this.going));
    const turned = ([-1, 1] as const).map((side): V3 => {
      const shoulder = shoulderOf(side), { joint, end } = armTo(shoulder, besideHead(handOf(shown, side), head), side, side < 0 ? shown.lElbow : shown.rElbow), along = normal(sub(end, shoulder)), swings = this.arms[side < 0 ? 0 : 1], share = swings ? ease(this.going, 0, 1) : 0;
      const flat = (way: V3): V3 => normal(sub(way, times(along, dot(way, along)))), goal = flat(swings ? between(sub(joint, shoulder), swings.elbow, share) : sub(joint, shoulder));
      const before = this.elbows && flat(this.elbows[side < 0 ? 0 : 1]);
      if (!before) return goal;
      // Genau gegenüber gäbe es keinen Weg; dann geht es hinten herum.
      const way = dot(before, goal) < -0.95 ? flat([side * 0.3, 0, -1]) : goal;
      return flat(add(times(before, 1 - soft), times(way, soft)));
    });
    return (this.elbows = [turned[0], turned[1]]);
  }

  /**
   * Der Rumpf ist weich: Die Brust kommt später als das Becken und schwingt nach,
   * der Kopf noch später. Hebt oder senkt sich das Becken schnell, dehnt und
   * staucht es ihn.
   */
  private sway(dt: number) {
    const { now, shown, speed, chest } = this, parts = Math.max(1, Math.ceil(dt * 120)), part = dt / parts, lift = speed.hip + speed.y;
    for (const key of ["lean", "sway", "twist"] as const) {
      const one = chest[key];
      for (let step = 0; step < parts; step += 1) { one.v += ((now[key] - one.at) * 190 - 15 * one.v) * part; one.at += one.v * part; }
    }
    // Der Ruck beim Abdrücken und Aufkommen, auf ein paar Bilder verteilt.
    for (let step = 0; step < parts; step += 1) { chest.lift += (lift - chest.lift) * (1 - Math.exp(-part * 30)); chest.press.v += (-chest.press.at * 330 - 17 * chest.press.v + (chest.before - chest.lift) * 0.09) * part; chest.before += (chest.lift - chest.before) * (1 - Math.exp(-part * 20)); chest.press.at += chest.press.v * part; }
    const soft = (value: number, most: number) => most * Math.tanh(value / most), top = {
      leanTop: soft(chest.lean.at - now.lean - 0.002 * speed.hipZ, 0.2), twistTop: soft(chest.twist.at - now.twist, 0.25), swayTop: soft(chest.sway.at - now.sway + 0.0021 * speed.hipX, 0.16),
    };
    Object.assign(shown, top, { press: soft(chest.press.at, 0.07), nod: now.nod + 0.45 * top.leanTop, tilt: now.tilt + 0.45 * top.swayTop, turn: now.turn + 0.3 * top.twistTop - 0.85 * (now.twist - this.wanted.goal.twist) });
    const { beat } = this, going = ease(this.going, 0, 1);
    if (beat) for (const key of ["nod", "tilt", "turn", "press"] as const) shown[key] += going * beat[key];
  }

  /** Der Schweif hängt an allem hinterher und schwingt nach. */
  private trail(dt: number) {
    const { now, tail } = this, parts = Math.max(1, Math.ceil(dt * 120)), part = dt / parts;
    for (let step = 0; step < parts; step += 1) {
      tail.turning += (around(now.yaw - tail.yaw) * 52 - 4.4 * tail.turning) * part;
      tail.yaw += tail.turning * part;
      tail.falling += ((now.y + this.shown.hip - tail.y) * 90 - 6 * tail.falling) * part;
      tail.y += tail.falling * part;
    }
    // Nach hinten kann er weit ausschwingen, nach vorn ist die Hüfte im Weg.
    const lag = around(now.yaw - tail.yaw), most = lag * now.tailSide > 0 ? 0.45 : 0.95;
    this.shown.tailLag = most * Math.tanh(lag / most);
    this.shown.tailDrop = 20 * Math.tanh((tail.y - now.y - this.shown.hip) / 25);
  }

  /** Was gezeichnet wird: die Haltung mit den Füssen dort, wo sie wirklich stehen. */
  readonly shown: Pose = { ...REST };
}
