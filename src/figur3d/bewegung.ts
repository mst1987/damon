import type { Hands } from "@/components/kleider";
import { ankleOf, armTo, headFrame, hipOf, HOME, lookAt, REST, shoulderOf, wristOf, type Hand, type Look, type Moment, type Pose, type Prop } from "@/figur3d/haltung";
import { BONES } from "@/figur3d/koerper";
import { PUFFS } from "@/figur3d/requisiten";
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
  [10, 0.74, "lean sway twist"],
  [13, 0.86, "hip hipX hipZ"],
  [9, 1, "x z"],
  [14, 0.64, "lx ly lz lFar lElbow lBig rx ry rz rFar rElbow rBig"],
  [12, 0.42, "lw rw"],
  [13, 0.8, "lp rp"],
  [18, 1, "y pitch roll squash lfx lfy lfz lfp lfw rfx rfy rfz rfp rfw"],
  [10, 0.8, "tailA tailB tailUp tailSide"],
  [15, 0.78, "cap phones gum drop yoyo stars"],
] as const) for (const key of keys.split(" ")) SPRING.set(key as Key, [stiff, damp]);
/** Was im Sprung sofort gehorcht, sonst verwischte die Feder den Absprung. */
const SHARP = new Set<Key>(["y", "hip", "pitch", "lfp", "rfp", "lfy", "rfy", "lfz", "rfz"]);
const ARMS = new Set<Key>(["lx", "ly", "lz", "lFar", "rx", "ry", "rz", "rFar", "lean"]);

/** So schnell dreht sich der Körper höchstens, und so schnell kommt er in Schwung (je Sekunde). */
const SPIN = 3.8, EFFORT = 24;
/** Weiter als so dreht und schiebt sich das Becken nicht über die Füsse hinaus, und weiter als so der Kopf nicht über die Schultern. */
const HIPS = 0.62, LEAN = 9, NECK = 1.1;

/** So lange steht ein Wölkchen in der Luft. */
const PUFF = 0.46;

type Spot = { x: number; z: number; yaw: number };
type Foot = Spot & {
  side: -1 | 1; up: number; tip: number;
  /**
   * Ist er unterwegs, steht hier, woher er kommt, wo der Körper dann ist und wie
   * weit er schon ist. Unter 0 steht er noch, aber das Gewicht geht
   * schon hinüber. Beim Gehen gibt der Gang das Tempo vor, dann dauert er 0.
   */
  swing: (Spot & { up: number; tip: number; t: number; lasts: number; to: Spot }) | null;
};
const foot = (side: -1 | 1): Foot => ({ side, x: 17.5 * side, z: 0, yaw: REST.yaw + 0.16 * side, up: 0, tip: 0, swing: null });

/** Der Gang zu einem Tempo in Einheiten je Sekunde: wie lange ein Fuss steht, wie weit er ausgreift, wie lang ein Doppelschritt ist. */
export function gaitFor(speed: number): { duty: number; reach: number; stride: number } {
  const duty = clamp(0.68 - speed * 0.00145, 0.32, 0.66), reach = clamp(7 + speed * 0.06, 8, 16.5);
  return { duty, reach, stride: (2 * reach) / duty };
}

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
  private over = { x: 0, z: 0 };
  private sink = 0;
  /** Wohin die Ellbogen gerade zeigen, links und rechts. */
  private elbows: [V3, V3] | null = null;
  private tail = { yaw: REST.yaw, turning: 0, y: 0, falling: 0 };
  /** Wie weit jede Hand in der Tasche steckt, und in welcher Art Tasche. */
  private tuck: [number, number] = [0, 0];
  private hands: Hands = "bauch";
  /** Wie lange jede Hand schon aus der Tasche ist. Erst draussen geht sie auf. */
  private out: [number, number] = [0, 0];
  private formed: [Hand, Hand] = ["fist", "fist"];
  /** Was er in der Hand hat, auch wenn er es eben weglegt: ob es da ist, und seit wann. */
  private held: readonly { prop: Prop; here: boolean; since: number }[] = [];
  private blink = { left: 0, rest: 0 };
  private pace = 0;
  private step = 0;
  private walk: Moment["walk"] = 0;

  /** Sofort dorthin, ohne Weg. */
  settle(moment: Moment) {
    const look = lookAt(moment);
    Object.assign(this.now, look.pose);
    for (const key of KEYS) this.speed[key] = 0;
    this.head = { yaw: this.now.yaw + this.now.turn, speed: 0, reach: NECK };
    this.elbows = null;
    this.hands = moment.hands ?? "bauch";
    this.held = [];
    this.tuck = ([-1, 1] as const).map((side) => (HOME[this.hands].door && this.atHome(look.pose, side) ? 1 : 0)) as [number, number];
    this.tail = { yaw: this.now.yaw, turning: 0, y: this.now.y, falling: 0 };
    for (const one of this.feet) { const home = this.home(one); Object.assign(one, { x: home.x, z: home.z, yaw: home.yaw, swing: null }); }
  }

  /**
   * Ein Stück Zeit weiter. `way` ist, wie weit die Bühne ihn dabei zur Seite
   * getragen hat, in Einheiten der Figur: Dann geht er, statt zu gleiten.
   */
  update(wish: Omit<Moment, "walk" | "step" | "pace">, seconds: number, way = 0): Look {
    const dt = clamp(seconds, 0.001, 0.1), speed = Math.abs(way) / dt;
    this.pace += (speed - this.pace) * (1 - Math.exp(-dt * 16));
    if (this.pace > (this.walk ? 11 : 24)) this.walk = way > 0 ? 1 : way < 0 ? -1 : this.walk;
    else this.walk = 0;
    const gait = this.walk ? gaitFor(this.pace) : null;
    if (gait) this.step += Math.abs(way) / gait.stride;

    const look = lookAt({ ...wish, walk: this.walk, step: this.step, pace: clamp(this.pace / 250, 0, 1) });
    this.follow({ ...look, pose: this.reachIn(look.pose, wish.hands ?? "bauch", dt) }, dt);
    this.slide(look.pose, dt);
    const grounded = !look.free && this.now.y < 0.6 && Math.abs(around(this.now.pitch)) < 0.05;
    this.place(look, dt, way, gait, grounded);
    this.trail(dt);
    return { ...look, pose: this.shown, elbows: this.bend(dt), props: this.hold(look.props ?? [], dt), tuck: [...this.tuck], left: this.shape(-1, look.left, look.pose, dt), right: this.shape(1, look.right, look.pose, dt) };
  }

  private atHome(pose: Pose, side: -1 | 1): boolean {
    const [x, y, z] = HOME[this.hands].at, hand: V3 = side < 0 ? [-pose.lx, pose.ly, pose.lz] : [pose.rx, pose.ry, pose.rz];
    return length(sub(hand, [x, y, z])) < 3;
  }
  /**
   * In die Tasche geht es nur durch den Eingriff: Die Hand kommt erst davor an
   * und gleitet dann hinein. Will sie heraus, gleitet sie zuerst zurück. Hier
   * steht, wohin sie gerade strebt; das Gleiten selbst macht `slide`.
   */
  private reachIn(to: Pose, hands: Hands, dt: number): Pose {
    if (hands !== this.hands) { this.hands = hands; this.tuck = [0, 0]; }
    const { door } = HOME[hands], { now, tuck } = this;
    if (!door) { this.tuck = [0, 0]; return to; }
    const aim = { ...to };
    for (const side of [-1, 1] as const) {
      const which = side < 0 ? 0 : 1, home = this.atHome(to, side), here: V3 = side < 0 ? [-now.lx, now.ly, now.lz] : [now.rx, now.ry, now.rz];
      if (!home) { tuck[which] = Math.max(0, tuck[which] - dt / 0.22); continue; }
      if (tuck[which] > 0 || length(sub(here, door)) < 6) { tuck[which] = Math.min(1, tuck[which] + dt / 0.3); continue; }
      const far = length(sub(door, [shoulderOf(1)[0], shoulderOf(1)[1], shoulderOf(1)[2]]));
      Object.assign(aim, side < 0 ? { lx: -door[0], ly: door[1], lz: door[2], lFar: far } : { rx: door[0], ry: door[1], rz: door[2], rFar: far });
    }
    return aim;
  }
  /** Zwischen Eingriff und Tasche führt der Stoff die Hand, nicht die Feder. */
  private slide(to: Pose, dt: number) {
    const { door, at } = HOME[this.hands], { now, speed, tuck } = this;
    if (!door) return;
    for (const side of [-1, 1] as const) {
      const within = tuck[side < 0 ? 0 : 1];
      if (within <= 0) continue;
      const inside: V3 = this.atHome(to, side) ? (side < 0 ? [-to.lx, to.ly, to.lz] : [to.rx, to.ry, to.rz]) : at;
      // Hinein wird er langsamer, heraus schneller.
      const [x, y, z] = between(door, inside, 1 - (1 - within) ** 2), far = length(sub([x, y, z], shoulderOf(1))), goal = side < 0 ? { lx: -x, ly: y, lz: z, lFar: far } : { rx: x, ry: y, rz: z, rFar: far };
      for (const [key, value] of Object.entries(goal) as [Key, number][]) { speed[key] = clamp((value - now[key]) / dt, -260, 260); now[key] = value; }
    }
  }

  /**
   * In der Tasche und gleich daneben bleibt die Hand zu: Gespreizte Finger
   * passen durch keinen Eingriff. Auf geht sie erst, wenn sie fast dort ist, wo
   * sie hinwill.
   */
  private shape(side: -1 | 1, wanted: Hand, to: Pose, dt: number): Hand {
    const which = side < 0 ? 0 : 1, { now } = this, [here, goal]: V3[] = [now, to].map((pose) => (side < 0 ? [-pose.lx, pose.ly, pose.lz] : [pose.rx, pose.ry, pose.rz])), { at, door } = HOME[this.hands];
    this.out[which] = this.tuck[which] > 0 ? 0 : this.out[which] + dt;
    return this.out[which] < 0.05 || length(sub(here, door ?? at)) < 13 || (this.formed[which] !== wanted && length(sub(here, goal)) > 24) ? (this.formed[which] = "fist") : (this.formed[which] = wanted);
  }

  /**
   * Nichts wächst ihm aus der Hand: Was grösser ist, steckt auf einmal in einem
   * Wölkchen, und wenn es sich verzieht, ist es da. Genauso geht es wieder weg,
   * auch wenn er mitten in der Nummer unterbrochen wird.
   */
  private hold(wanted: readonly Prop[], dt: number): readonly Prop[] {
    const big = (prop: Prop) => prop.name in PUFFS, here = (prop: Prop) => (prop.there ?? 1) > 0.5 && prop.size > 0;
    const before = this.held.map((one) => ({ ...one, since: one.since + dt }));
    const kept = before.map((one) => {
      const now = wanted.find(({ name }) => name === one.prop.name), there = now !== undefined && here(now);
      return { prop: now ?? one.prop, here: there, since: there === one.here ? one.since : 0 };
    });
    const fresh = wanted.filter((prop) => big(prop) && here(prop) && !before.some((one) => one.prop.name === prop.name)).map((prop) => ({ prop, here: true, since: 0 }));
    this.held = [...kept, ...fresh].filter((one) => one.here || one.since < PUFF);
    return [
      ...wanted.filter((prop) => !big(prop) && prop.size > 0.02),
      ...this.held.map(({ prop, here: there, since }): Prop => ({ ...prop, grown: there ? 0.5 * ease(since, 0.05, 0.07) + 0.5 * ease(since, 0.07, 0.2) : 1 - ease(since, 0.05, 0.1), ...(since < PUFF && { puff: since / PUFF }) })),
    ];
  }

  private follow({ pose: to, leap = false, free = false, spin = false }: Look, dt: number) {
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

    // Auch von der Stelle kommt er nur so weit, wie die Füsse mitgehen.
    const held = !free && !leap && !spin && !this.walk, middle = (axis: "x" | "z") => this.feet.reduce((sum, foot) => sum + (foot[axis] - this.home(foot)[axis] + now[axis]) / 2, 0);
    const within = { x: held ? clamp(to.x, middle("x") - LEAN, middle("x") + LEAN) : to.x, z: held ? clamp(to.z, middle("z") - LEAN, middle("z") + LEAN) : to.z };

    for (const key of KEYS) {
      if (key === "breath" || key === "lid" || key === "tailLag" || key === "tailDrop" || key === "yaw" || (key === "turn" && !spin && !free)) continue;
      const goal = key === "twist" ? twist : key === "eyeX" ? eyes : key === "x" || key === "z" ? within[key] : to[key];
      if (key === "pitch") while (Math.abs(goal - now.pitch) > Math.PI + 0.5) now.pitch += Math.sign(goal - now.pitch) * TURN;
      if (leap && SHARP.has(key)) { speed[key] = 0; now[key] += (goal - now[key]) * (1 - Math.exp(-dt * 55)); continue; }
      const [stiff, damp] = SPRING.get(key)!, hard = leap && ARMS.has(key) ? 2 : 1;
      for (let step = 0; step < parts; step += 1) {
        speed[key] += ((goal - now[key]) * (stiff * hard) ** 2 - 2 * damp * stiff * hard * speed[key]) * part;
        now[key] += speed[key] * part;
      }
    }
    now.breath = to.breath;

    // Wer den Kopf schnell dreht, blinzelt dabei.
    const fast = Math.abs(speed.yaw + speed.turn) > 2.4;
    blink.rest -= dt; blink.left -= dt;
    if (fast && blink.rest <= 0) { blink.left = 0.15; blink.rest = 1.1; }
    now.lid = blink.left > 0 ? Math.sin((blink.left / 0.15) * Math.PI) : 0;
  }

  /** Wo ein Fuss hingehört, wenn der Körper dort steht und dorthin schaut. */
  private home({ side }: Foot, at: Spot = this.now): Spot {
    const { now } = this, [x, z, aside] = side < 0 ? [now.lfx, now.lfz, now.lfw] : [now.rfx, now.rfz, now.rfw], [s, c] = [Math.sin(at.yaw), Math.cos(at.yaw)];
    return { x: at.x + c * x + s * z, z: at.z - s * x + c * z, yaw: at.yaw + aside };
  }

  private place({ pose: to, spin = false }: Look, dt: number, way: number, gait: ReturnType<typeof gaitFor> | null, grounded: boolean) {
    const { now, feet } = this, wanted = { l: [now.lfy, now.lfp], r: [now.rfy, now.rfp] } as const;
    if (!grounded || spin) {
      // In der Luft gehören die Füsse zum Körper. Beim Drehen auf dem Ballen dreht der Fuss mit.
      const soft = 1 - Math.exp(-dt * (grounded ? 30 : 20));
      for (const one of feet) {
        const home = this.home(one), [up, tip] = one.side < 0 ? wanted.l : wanted.r;
        one.x += (home.x - one.x) * soft; one.z += (home.z - one.z) * soft; one.yaw += around(home.yaw - one.yaw) * soft;
        one.up = up; one.tip = tip; one.swing = null;
      }
    } else if (gait) this.stride(dt, way, gait);
    else this.shuffle(to, dt, way, wanted);
    this.shiftWeight(dt, grounded && !spin);

    // Und zurück in die Maße des Körpers.
    const [s, c] = [Math.sin(now.yaw), Math.cos(now.yaw)];
    for (const { side, x, z, yaw, up, tip } of feet) {
      const dx = x - now.x, dz = z - now.z, at = { x: c * dx - s * dz, z: s * dx + c * dz, aside: around(yaw - now.yaw) };
      if (side < 0) Object.assign(this.shown, { lfx: at.x, lfz: at.z, lfw: at.aside, lfy: up, lfp: tip });
      else Object.assign(this.shown, { rfx: at.x, rfz: at.z, rfw: at.aside, rfy: up, rfp: tip });
    }
  }

  /** Gehen und laufen: Ein Fuss steht, bis der Körper über ihn hinweg ist, dann greift er wieder aus. */
  private stride(dt: number, way: number, { duty, reach }: ReturnType<typeof gaitFor>) {
    const to = this.walk as -1 | 1, run = clamp(this.pace / 250, 0, 1);
    for (const one of this.feet) {
      const p = (this.step + (one.side < 0 ? 0 : 0.5)) % 1;
      one.x -= way;
      if (p < duty) {
        const t = p / duty;
        Object.assign(one, { swing: null, up: 0, tip: -0.22 * (1 - ease(t, 0, 0.22)) + (0.45 + 0.35 * run) * ease(t, 0.62, 1) });
        continue;
      }
      const t = (p - duty) / (1 - duty), home = this.home(one);
      one.swing ??= { ...one, t: 0, lasts: 0, to: this.now };
      one.swing.t = Math.max(t, 0.01);
      one.swing.x -= way;
      const e = ease(t, 0, 0.94), lift = (5 + 7 * run) * Math.sin(Math.PI * t) ** 0.85;
      Object.assign(one, { x: one.swing.x + (home.x + to * reach - one.swing.x) * e, z: one.swing.z + (home.z - one.swing.z) * e, yaw: one.swing.yaw + around(home.yaw - one.swing.yaw) * e, up: lift, tip: (0.45 + 0.35 * run) * (1 - ease(t, 0, 0.55)) - 0.22 * ease(t, 0.6, 1) });
    }
  }

  /**
   * Im Stand: Erst wenn ein Fuss nicht mehr passt, geht er mit, einer nach dem
   * anderen. Beim Umdrehen macht der Fuss den Anfang, zu dessen Seite es geht: Er
   * dreht weit nach aussen, der andere folgt.
   */
  private shuffle(to: Pose, dt: number, way: number, wanted: { l: readonly [number, number]; r: readonly [number, number] }) {
    const { now, feet, speed } = this, left = around(to.yaw - now.yaw), turns = Math.abs(left) > 0.45;
    const next = { x: now.x + clamp(to.x - now.x, -15, 15), z: now.z + clamp(to.z - now.z, -15, 15), yaw: now.yaw + clamp(left, -1.2, 1.2) };
    const off = (one: Foot) => { const home = this.home(one, next); return Math.hypot(home.x - one.x, home.z - one.z) + 15 * Math.abs(around(home.yaw - one.yaw)); };
    for (const one of feet) {
      one.x -= way;
      if (one.swing) one.swing.x -= way;
    }
    if (!feet.some(({ swing }) => swing)) {
      const limit = this.shuffling || turns ? 2.6 : 6.5, lead = 9 * clamp(2 * left, -1, 1);
      // Wer anfängt, entscheidet die Richtung. Danach geht es immer abwechselnd.
      const urge = (one: Foot) => off(one) + lead * one.side - (this.shuffling && one.side === this.stepped ? 100 : 0);
      const one = feet.filter((each) => off(each) > limit).sort((a, b) => urge(b) - urge(a))[0];
      if (one) this.stepped = one.side;
      // Vor jedem Schritt geht erst das Gewicht aufs andere Bein, vor dem ersten etwas länger.
      if (one) one.swing = { ...one, t: this.shuffling ? -0.3 : -0.45, lasts: clamp(0.19 + 0.0022 * off(one), 0.2, 0.27), to: next };
      this.shuffling = Boolean(one);
    }
    for (const one of feet) {
      const [up, tip] = one.side < 0 ? wanted.l : wanted.r;
      // Aus dem Gehen heraus: Was noch in der Luft ist, setzt jetzt auf.
      if (one.swing?.lasts === 0) { one.swing = { ...one, t: 0.001, lasts: 0.24, to: next }; this.shuffling = true; }
      const { swing } = one;
      if (swing) swing.t = Math.min(1, swing.t + dt / swing.lasts);
      if (!swing || swing.t <= 0) {
        // Der Körper dreht sich schon weiter, oder der Fuss will gleich los: Die Ferse hebt ab.
        const pull = swing ? 0.42 : 0.5 * ease(Math.abs(around(this.home(one).yaw - one.yaw)), 0.3, 0.9);
        one.up = up; one.tip += ((tip < 0 ? tip : Math.max(tip, pull)) - one.tip) * (1 - Math.exp(-dt * 24));
        if (swing) Object.assign(swing, { up: one.up, tip: one.tip });
        continue;
      }
      const t = swing.t, goal = this.home(one, swing.to), e = ease(t, 0, 0.98), far = clamp(Math.hypot(goal.x - swing.x, goal.z - swing.z) / 20, 0, 1);
      Object.assign(one, {
        x: swing.x + (goal.x - swing.x) * e, z: swing.z + (goal.z - swing.z) * e, yaw: swing.yaw + around(goal.yaw - swing.yaw) * e,
        up: swing.up + (up - swing.up) * e + (3.2 + 3.4 * far) * Math.sin(Math.PI * t), tip: swing.tip * (1 - ease(t, 0, 0.6)) - 0.13 * ease(t, 0.5, 0.85),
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
    const soft = 1 - Math.exp(-dt * 13);
    over.x += (on.x * 0.3 - over.x) * soft;
    over.z += (on.z * 0.3 - over.z) * soft;
    Object.assign(this.shown, now, { hipX: now.hipX + over.x, hipZ: now.hipZ + over.z });
    let low = 0;
    if (grounded) for (const one of feet) {
      // Zu einem weiten Schritt geht er schon in die Knie, bevor der Fuss aufkommt.
      const { side, swing } = one, due = swing && swing.t > 0 ? (swing.lasts ? ease(swing.t, 0.25, 1) : 0) : 1;
      if (due === 0) continue;
      const on = due < 1 ? { ...this.home(one, swing!.to), up: 0, tip: 0 } : one, at = inside(on as Foot), aside = around(on.yaw - now.yaw);
      const probe = { ...this.shown, ...(side < 0 ? { lfx: at.x, lfz: at.z, lfy: on.up, lfp: on.tip, lfw: aside } : { rfx: at.x, rfz: at.z, rfy: on.up, rfp: on.tip, rfw: aside }) };
      const [hx, hy, hz] = hipOf(probe, side), [ax, ay, az] = ankleOf(probe, side), flat = Math.hypot(hx - ax, hz - az), long = (BONES.thigh + BONES.shin) * 0.985;
      low = Math.min(low, due * (ay + Math.sqrt(Math.max(4, long ** 2 - flat ** 2)) - hy));
    }
    this.sink += (low - this.sink) * (1 - Math.exp(-dt * (low < this.sink ? 60 : 12)));
    this.shown.hip = now.hip + Math.min(low, this.sink);
  }

  /**
   * Wohin die Ellbogen ausweichen. Zieht die Hand dicht an der Schulter vorbei,
   * kippt die Richtung um; der Ellbogen schwingt dann herum, statt zu springen.
   */
  private bend(dt: number): [V3, V3] {
    const { shown } = this, head = headFrame(shown), soft = 1 - Math.exp(-dt * 16);
    const turned = ([-1, 1] as const).map((side): V3 => {
      const shoulder = shoulderOf(side), { joint, end } = armTo(shoulder, wristOf(shown, side, head, this.tuck[side < 0 ? 0 : 1]), side, side < 0 ? shown.lElbow : shown.rElbow), along = normal(sub(end, shoulder));
      const flat = (way: V3): V3 => normal(sub(way, times(along, dot(way, along)))), goal = flat(sub(joint, shoulder));
      const before = this.elbows && flat(this.elbows[side < 0 ? 0 : 1]);
      if (!before) return goal;
      // Genau gegenüber gäbe es keinen Weg; dann geht es hinten herum.
      const way = dot(before, goal) < -0.95 ? flat([side * 0.3, 0, -1]) : goal;
      return flat(add(times(before, 1 - soft), times(way, soft)));
    });
    return (this.elbows = [turned[0], turned[1]]);
  }

  /** Der Schweif hängt an allem hinterher und schwingt nach. */
  private trail(dt: number) {
    const { now, tail } = this, parts = Math.max(1, Math.ceil(dt * 120)), part = dt / parts;
    for (let step = 0; step < parts; step += 1) {
      tail.turning += (around(now.yaw - tail.yaw) * 52 - 4.4 * tail.turning) * part;
      tail.yaw += tail.turning * part;
      tail.falling += ((now.y + now.hip - tail.y) * 90 - 6 * tail.falling) * part;
      tail.y += tail.falling * part;
    }
    // Nach hinten kann er weit ausschwingen, nach vorn ist die Hüfte im Weg.
    const lag = around(now.yaw - tail.yaw), most = lag * now.tailSide > 0 ? 0.45 : 0.95;
    this.shown.tailLag = most * Math.tanh(lag / most);
    this.shown.tailDrop = clamp((tail.y - now.y - now.hip) * 0.8, -16, 20);
  }

  /** Was gezeichnet wird: die Haltung mit den Füssen dort, wo sie wirklich stehen. */
  readonly shown: Pose = { ...REST };
}
