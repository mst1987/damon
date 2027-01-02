import type { Trick } from "@/components/nummern";
import { HOLD, type Grip } from "@/figur3d/hand";
import { BONES, CUFF, HEADROOM, JOINTS, RISE, SEATED, SHOE, SKULL, SLEEVE, torsoFront, torsoHalf, WRIST } from "@/figur3d/koerper";
import { strike, writes, type Keys } from "@/figur3d/taetigkeit";
import { add, between, chain, clamp, cross, direction, dot, ease, frame, length, multiply, normal, pivot, point, sub, times, turn, undo, type M4, type V3 } from "@/figur3d/mathe";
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
  // Becken: tiefer heisst in die Knie, seitlich heisst aufs Standbein, mit `hipRoll` sinkt eine Seite. Darüber der Oberkörper.
  hip: 0, hipX: 0, hipZ: 0, hips: 0, hipRoll: 0, lean: 0, sway: 0, twist: 0, breath: 0,
  // Was Brust und Kopf beim Biegen nachhängen, und wie weit der Rumpf gerade gedehnt ist. Das rechnet `bewegung.ts` aus.
  leanTop: 0, swayTop: 0, twistTop: 0, press: 0,
  // Kopf, und wie weit das Lid zu ist.
  nod: 0, turn: 0, tilt: 0, lid: 0,
  // Handgelenke und wie weit sie von der Schulter weg sind. In Ruhe hängen die Arme neben ihm, leicht angewinkelt.
  lx: -37.5, ly: 36.5, lz: 9, lFar: 0, rx: 37.5, ry: 36.5, rz: 9, rFar: 0,
  // Die Hand am Gelenk: seitlich gekippt, zur Handfläche gebeugt. Und der Unterarm gedreht: über 0 kommt die Handfläche nach unten, darunter nach oben.
  lw: 0, lBend: 0.08, lPalm: 0.3, rw: 0, rBend: 0.08, rPalm: 0.3,
  // Wohin die Ellbogen ausweichen: -1 nach hinten, 0 nach aussen, 1 nach unten.
  lElbow: -0.72, rElbow: -0.72,
  // Füsse: seitlich, Höhe der Sohle über dem Boden, nach vorn, wie weit die Spitze sich senkt, wohin sie zeigt.
  lfx: -15.5, lfy: 0, lfz: 2, lfp: 0, lfw: -0.5, rfx: 15.5, rfy: 0, rfz: -1, rfp: 0, rfw: 0.5,
  // Sitzt er? Dann kommen die Beine nach vorn aus dem Pulli heraus, von 0 bis 1.
  seat: 0,
  // Legt er sich aus dem Sitzen auf die Seite? -1 mit dem Kopf nach links, 1 nach rechts.
  lie: 0,
  // Der Schweif: Ansatz, Spitze, angehoben, auf welcher Seite er liegt, und wie weit er dem Körper nachhängt.
  tailA: 0, tailB: 0, tailUp: 0, tailSide: 1, tailLag: 0, tailDrop: 0,
  // Hebt er ihn über das, was dicht hinter ihm steht oder worauf er sitzt? Von 0 bis 1.
  tailOver: 0,
  // Blick auf dem Schirm, in Einheiten der Zeichnung.
  eyeX: 0, eyeY: 0,
  // Beigaben, von 0 (weg) bis 1 (da). Das Jo-Jo hängt an der linken Hand, unter 0 an der rechten.
  cap: 0, phones: 0, keys: 0, gum: 0, drop: 0, yoyo: 0, stars: 0,
};
export type Pose = typeof REST;
/** Locker ist die Hand fast immer. Gestreckt wird sie nur zum Winken, und der Zeigefinger nur, wenn er auf etwas zeigt. `haelt` passt um eine Stange (`HOLD`), `spielt` um einen Controller, `blatt` liegt flach hinter einer Seite, mit dem Daumen davor. */
export type Hand = "ruht" | "winkt" | "zeigt" | "steckt" | "faust" | "haelt" | "spielt" | "tippt" | "blatt";
export const GRIPS: Record<Hand, Grip> = {
  ruht: [0.35, 0.5, 0, 0.4, 0.5, 0.2, 0.45], winkt: [0.02, 0.06, 0, 0.85, 0, 0.6, 0], zeigt: [1.35, 1.9, 1, 0.5, 0.9, -0.2, 1.1], steckt: [0.2, 0.25, 0, 0.2, 0.2, 0.1, 0.2],
  faust: [1.35, 1.9, 0, 0.5, 0.9, -0.2, 1.1], haelt: [1.1, 1.2, 0, 0.1, 2.04, 0, 1.05], spielt: [0.85, 0.95, 0, 1.0, 0.35, 0.35, 0.95], tippt: [0.3, 0.72, 0, 0.55, 0.42, 0.25, 0.42], blatt: [0.25, 0.35, 0, 0.35, 0.9, 0.1, 0.5],
};
/** Was die Finger gerade obendrauf tun, etwa ein Anschlag: Winkel wie in einem Griff, und `bend` im Handgelenk. Es geht an den Federn vorbei, sonst käme davon nichts an. */
export type Tap = Partial<Record<"base" | "middle" | "over" | "tipOver" | "roll" | "bend", number>>;
export type Face = Mood | "redet" | "vorlesen" | "gaehnen" | "kaugummi" | "freut" | "niesen" | "schwindlig" | "schoner" | "blinzelt" | "staunt";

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
  /** Er folgt der Haltung straffer als sonst: beim Tanzen, wo jedes Glied seinen eigenen Takt hat. */
  flow?: boolean;
  /** Die Füsse hängen am Körper statt am Boden: im Sitzen, im Salto. */
  free?: boolean;
  /** Er dreht sich auf dem Ballen, ohne umzutreten. */
  spin?: boolean;
  /** Handgelenke, die an einem festen Ort bleiben, egal wie er atmet und sich wiegt: in seinen Massen, gerade vor ihm. */
  fixed?: readonly (V3 | null)[];
  taps?: readonly Tap[];
  /** Wohin die Spitze des Werkzeugs in seiner Hand gehört: der Pinsel, die Tülle. In seinen Massen, von dort aus gesehen, wo er hingehört. Mit `on` = 1 liegt sie genau dort. */
  aim?: { side: -1 | 1; at: V3; on: number };
  /** Die Finger der beiden Hände, auf dem Weg von einem Griff zum nächsten. */
  grips?: readonly [Grip, Grip];
  /** Wie weit jede Hand in der Bauchtasche steckt, von 0 (draussen) bis 1. */
  tucked?: readonly [number, number];
  /** Was er sich bei seiner Arbeit merkt, solange er dabei bleibt: wo er sich zum Malen hingestellt hat. Gehört `Motion`. */
  keeps?: { stand?: { x: number; z: number; since: number; seen: number } };
  /** Wohin die Ellbogen zeigen, links und rechts. Ohne Angabe folgen sie der Haltung. */
  elbows?: readonly [V3, V3];
};

const wave = (time: number, period: number, shift = 0) => Math.sin((time / period + shift) * Math.PI * 2);
/** Hinauf und wieder herunter, zwischen `from` und `to`. */
const hump = (t: number, from: number, rise: number, fall: number, to: number) => Math.min(ease(t, from, rise), 1 - ease(t, fall, to));
/** Zufall, der für dieselbe Zahl immer gleich ausfällt. */
const chance = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// --- Hände führen -----------------------------------------------------------------
/** Wie eine Hand gehalten wird: wohin der Ellbogen ausweicht, wie weit der Unterarm gedreht und das Gelenk gebeugt ist. `aside` kippt sie zum kleinen Finger. */
type Hold = { elbow?: number; palm?: number; bend?: number; aside?: number };
export const SIDES = [-1, 1] as const;
/** Bringt eine Hand an einen Ort: wie weit aussen, wie hoch, wie weit vorn. Mit `share` nur ein Stück des Wegs von dort, wo sie sonst wäre. */
export function bring(pose: Pose, side: -1 | 1, [out, high, near]: V3, share = 1, { elbow = 0, palm = 0, bend = 0, aside = 0 }: Hold = {}) {
  const goals: Partial<Pose> = side < 0 ? { lx: -out, ly: high, lz: near, lElbow: elbow, lPalm: palm, lBend: bend, lw: aside } : { rx: out, ry: high, rz: near, rElbow: elbow, rPalm: palm, rBend: bend, rw: -aside };
  for (const [key, goal] of Object.entries(goals) as [keyof Pose, number][]) pose[key] += (goal - pose[key]) * share;
  measure(pose);
}
/** Wie weit die Hände von den Schultern weg sind. Wer `lx`, `ry` und so weiter selbst ändert, ruft das danach auf. */
export function measure(pose: Pose) {
  pose.lFar = length(sub([pose.lx, pose.ly, pose.lz], shoulderOf(-1)));
  pose.rFar = length(sub([pose.rx, pose.ry, pose.rz], shoulderOf(1)));
}

/** Beide Hände halten einen Controller vor dem Bauch (Griff `spielt`), die Daumen liegen oben. `press` ist, wie weit links und rechts gerade gedrückt wird, 0 bis 1. Wo der Controller liegt, sagt `padFrame`. */
export function holdPad(pose: Pose, share = 1, press: readonly [number, number] = [0, 0]) {
  for (const [one, side] of SIDES.entries()) bring(pose, side, [30, 59 - 0.8 * press[one], 31], share, { elbow: 0.6, palm: -0.1, bend: 0.3 + 0.08 * press[one] });
}

// --- Springen --------------------------------------------------------------------
/** Fallbeschleunigung in Einheiten je Sekunde²: etwas leichter als auf der Erde, er ist ja klein. */
export const FALL = 1500;
/** So lange ist er in der Luft, wenn er so hoch springt. */
export const airtime = (height: number) => Math.sqrt((8 * height) / FALL);
type Leap = {
  y: number; /** 1 tief in den Knien, unter 0 gestreckt. */ knees: number; toes: number; /** Arme: -1 hinten, 1 oben. */ swing: number;
  squash: number; lean: number; nod: number; /** Wie weit die Beine in der Luft auseinandergehen, 0 bis 1. */ split: number;
};
/** Ein Stoss, der weich kommt, nach `peak` Sekunden am grössten ist und langsam vergeht. */
const pulse = (t: number, peak: number) => (t <= 0 ? 0 : (t / peak) ** 2 * Math.exp(2 - (2 * t) / peak));
/** Ein einzelnes weiches Nachfedern zwischen `from` und `to`. */
const ripple = (t: number, from: number, to: number) => Math.sin(Math.PI * clamp((t - from) / (to - from), 0, 1)) ** 2;

/**
 * Ein Sprung wie in echt: in die Knie, über die Zehen hinaus, freier Fall,
 * abfedern. Nichts davon geschieht gleichzeitig: Die Arme holen vor den Beinen
 * Schwung und fallen nach ihm, und die Landung läuft von den Füssen über Knie und
 * Becken bis in den Kopf.
 */
export function leapAt(since: number, height: number, down = 0.3): Leap {
  const fly = airtime(height), out = since - down, back = out - fly, deep = clamp(height / 33, 0.6, 1.3);
  // So lange drückt er sich ab: genau so, dass das Becken beim Abheben schon so schnell ist wie der ganze Körper.
  const push = (22 * (deep + 0.25)) / Math.sqrt(2 * FALL * height), low = down - 1.15 * push, t = clamp(out / fly, 0, 1), go = (from: number, to: number) => ease(since, from, to);
  const knees = out < 0 ? deep * go(0, low) - (deep + 0.25) * clamp((out + push) / push, 0, 1) ** 2 : back < 0 ? 0.5 * Math.sin(Math.PI * t) - 0.25 * (1 - t) : (deep * back * Math.exp(1 - back / 0.085)) / 0.085 - 0.16 * deep * ripple(back, 0.26, 0.5);
  return {
    y: 4 * height * t * (1 - t), knees, split: Math.sin(Math.PI * t) ** 2,
    toes: go(down - 0.8 * push, down) - 0.65 * ease(t, 0.15, 0.95) - 0.35 * ease(back, 0, 0.07),
    swing: -go(0, down - push - 0.06) + 2 * go(down - push - 0.09, down + 0.14) - ease(back, 0.06, 0.42) - 0.13 * ripple(back, 0.3, 0.52),
    squash: 0.045 * go(0, low) - 0.1 * go(down - push, down + 0.1) + 0.055 * go(down + 0.1, down + 0.6 * fly) - 0.025 * go(down + 0.55 * fly, down + fly) + 0.025 * ease(back, 0, 0.07) + 0.06 * pulse(back, 0.08) - 0.015 * ripple(back, 0.2, 0.42),
    lean: 0.3 * deep * (go(0.03, low + 0.03) - go(down - push - 0.02, down + 0.06)) - 0.13 * (go(down - 0.03, down + 0.14) - go(down + 0.14, down + 0.8 * fly)) + 0.24 * deep * pulse(back, 0.13),
    nod: -0.12 * (go(0.06, low + 0.06) - go(down + 0.3 * fly, down + 0.9 * fly)) - 0.08 * pulse(back, 0.1) + 0.2 * deep * pulse(back, 0.2) - 0.05 * ripple(back, 0.34, 0.56),
  };
}

/** Stellt ihn in den Sprung. `side` ist das Bein, das er höher zieht, `arms` hebt die Arme: 1 ist ganz oben. */
function jump(pose: Pose, since: number, height: number, { down = 0.3, side = 1, arms = (swing: number) => swing } = {}): Leap {
  const leap = leapAt(since, height, down), { y, knees, toes, squash, lean, nod, split } = leap, up = 4.5 * split * clamp(height / 33, 0.3, 1);
  Object.assign(pose, { y, hip: pose.hip - 11 * knees, squash, lean: pose.lean + lean, nod: pose.nod + nod, lfp: 0.6 * toes, rfp: 0.6 * toes, lfz: 0, rfz: 0 });
  // Ein Knie zieht er an, das andere Bein bleibt hinten.
  const [near, far] = side < 0 ? (["l", "r"] as const) : (["r", "l"] as const);
  pose[`${near}fy`] = up; pose[`${near}fz`] = up; pose[`${far}fz`] = -2.8 * up; pose[`${far}fp`] += 0.07 * up; pose[`${near}fp`] -= 0.05 * up;
  for (const one of SIDES) {
    // Ein Arm ist dem anderen immer eine Spur voraus.
    const swing = clamp(arms(leapAt(since - (one === side ? 0 : 0.035), height, down).swing), -1, 1), [x, high, z] = between([46, 46, 8], swing < 0 ? [38, 50, -24] : [61, 106, 11], Math.abs(swing));
    bring(pose, one, [x + 9 * swing * (1 - swing) * Number(swing > 0), high, z + 20 * swing * (1 - swing) * Number(swing > 0)], 1, { elbow: swing < 0 ? 0.9 * swing : 0.35 * swing, bend: 0.1 });
  }
  return leap;
}

/** Er winkt mit links: Der Unterarm schwingt um den Ellbogen wie ein Scheibenwischer. */
function waveHand(pose: Pose, time: number, period: number, share = 1) {
  const swing = wave(time, period);
  bring(pose, -1, [64 - 5.5 * swing, 96 + 3 * swing, 15], share, { elbow: 1, aside: -0.3 });
}

// --- Stimmungen -------------------------------------------------------------------
/**
 * Auf welchem Bein er steht: -1 links, 1 rechts, 0 auf beiden. Alle paar Sekunden
 * wechselt er, nie im Takt, manchmal bleibt er in der Mitte. Vorher holt er ein
 * klein wenig aus. `moves` ist, wie sehr er gerade unterwegs ist, 0 bis 1.
 */
export function weight(time: number): { on: number; moves: number } {
  const from = (slot: number) => 5.2 * slot + 2.6 * (chance(slot + 0.11) - 0.5), rests = (slot: number) => (slot % 2 ? 1 : -1) * (slot % 4 === 1 && chance(slot + 0.63) > 0.4 ? 0.15 : 0.78 + 0.3 * chance(slot + 0.37));
  let slot = Math.floor(time / 5.2);
  if (time < from(slot)) slot -= 1; else if (time >= from(slot + 1)) slot += 1;
  const since = time - from(slot), share = ease(since, 0.22, 1.3), draws = 0.07 * Math.sin(Math.PI * clamp(since / 0.5, 0, 1)) ** 2, last = rests(slot - 1);
  return { on: last + (rests(slot) - last) * (share - draws), moves: Math.sin(Math.PI * share) * Math.min(1, Math.abs(rests(slot) - last)) };
}

/** Wer steht, steht nie ganz still: Er atmet, verlagert das Gewicht und schaut mal hierhin, mal dorthin. */
function stand({ time, gaze }: Moment): Pose {
  const pose: Pose = { ...REST }, slot = Math.floor(time / 2.6 + 0.35 * Math.sin(time * 0.8));
  const idle = gaze.x === 0 && gaze.y === 0 && chance(slot) > 0.42;
  const x = idle ? (chance(slot + 0.3) - 0.5) * 0.7 : gaze.x, y = idle ? (chance(slot + 0.7) - 0.6) * 0.4 : gaze.y;
  // Standbein und Spielbein: erst geht das Becken hinüber, dann kommt die Brust nach, dann der Kopf.
  const { on, moves } = weight(time), after = weight(time - 0.14).on, late = weight(time - 0.26).on;
  Object.assign(pose, {
    breath: 0.018 * wave(time, 3.6), hips: 0.085 * on, lean: 0.012 * wave(time, 5.3), tailA: wave(time, 3.4), tailB: wave(time, 3.4, -0.16),
    turn: 0.5 * x, nod: 0.3 * y + 0.02 * wave(time, 3.6, -0.1), twist: 0.18 * x - 0.06 * after + 0.02 * wave(time, 4.7), eyeX: 5.5 * x, eyeY: 4.5 * y,
    hipX: 6 * on + 0.3 * wave(time, 4.1), sway: 0.1 * after, tilt: -0.085 * late + 0.06 * x, hip: -1.1 * Math.abs(on) - 1.5 * moves,
    lfp: 0.3 * Math.max(0, on), lfz: 2.5 * Math.max(0, on), rfp: 0.3 * Math.max(0, -on), rfz: 2.5 * Math.max(0, -on),
    ly: REST.ly + 0.7 * wave(time, 3.6), ry: REST.ry + 0.7 * wave(time, 3.6),
  });
  return pose;
}

/** Die schwebende Tastatur: wo ihre Mitte ist, und wie steil sie von ihm weg abfällt. */
export const KEYBOARD = { at: (time: number): V3 => [0, 50 + RISE + 1.6 * Math.sin(time * 2.8), 53], slope: 0.42 };
/** Und wo ihre Tasten sind. */
const keysAt = (time: number): Keys => { const [, y, z] = KEYBOARD.at(time), high = 5.6; return { y: y + high * Math.cos(KEYBOARD.slope) + 2 * Math.sin(KEYBOARD.slope), z: z + high * Math.sin(KEYBOARD.slope) - 2, slope: KEYBOARD.slope }; };

/** Die Haltung zur Stimmung, ohne Nummer. */
function moodPose(moment: Moment): Look {
  const pose = stand(moment), { mood, time, since } = moment;
  switch (mood) {
    case "bereit":
      return { pose, face: "bereit", left: "ruht", right: "ruht" };
    case "arbeitet": {
      // Er schreibt auf der schwebenden Tastatur, in Schüben und mit Pausen; der Blick wandert Zeile für Zeile mit.
      const line = (time / 1.9) % 1, read = ease(line, 0, 0.84) - ease(line, 0.86, 1), busy = writes(time, 0.3);
      Object.assign(pose, { keys: 1, lean: 0.1 + 0.02 * busy, nod: 0.13 + 0.015 * wave(time, 0.9) * busy, yaw: -0.16, turn: -0.08 + 0.17 * read, twist: 0.04 * (2 * read - 1), hipX: 0.5 * pose.hipX, sway: 0.5 * pose.sway, eyeX: -3 + 6 * read, eyeY: 2 });
      const look: Look = { pose, face: "arbeitet", left: "ruht", right: "ruht" };
      strike(look, time, keysAt(time), busy, 0.3);
      return look;
    }
    case "erinnert":
      // Er ruft und winkt mit links; das Gewicht liegt auf dem anderen Bein.
      waveHand(pose, time, 0.7);
      Object.assign(pose, { tilt: 0.1, hipX: 4.5, sway: 0.12, hip: -1.2 - 1.2 * wave(time, 0.7), nod: pose.nod - 0.05 + 0.045 * wave(time, 0.7, 0.1), lfp: 0.3, lfz: 2, rfp: 0, rfz: 0, tailUp: 0.6, tailA: 1.3 * wave(time, 1.4), tailB: 1.3 * wave(time, 1.4, -0.16) });
      return { pose, face: "erinnert", left: "winkt", right: "ruht" };
    case "fertig": {
      // Er springt vor Freude, mal eine Spur nach links, mal nach rechts.
      const beat = 1.24, side = Math.floor(since / beat) % 2 ? 1 : -1, other = ease(since % beat, 0, 0.3) - 0.5, aim = Math.floor(since / beat) ? side * 2 * other : side * (other + 0.5);
      Object.assign(pose, { hipX: 0, sway: 0, turn: -0.1 * aim, nod: -0.08, yaw: -0.1 + 0.14 * aim, tailUp: 1, eyeX: 0, eyeY: 0 });
      // Die Arme bleiben oben und gehen nur zum Schwungholen herunter.
      const { split } = jump(pose, since % beat, 31, { side, arms: (swing) => 0.5 + 0.5 * swing });
      Object.assign(pose, { tilt: 0.09 * side * split, twist: 0.14 * side * split });
      return { pose, face: "fertig", left: "ruht", right: "ruht", leap: true };
    }
    case "schlaeft":
      // Er sitzt, die Beine ausgestreckt, und nickt mit dem Atem.
      Object.assign(pose, { hip: -40.5, seat: 1, hipX: 0, sway: 0, lfx: -21, lfz: 69, lfp: -1.16, rfx: 21, rfz: 72, rfp: -1.24, lean: 0.05, nod: 0.2 + 0.05 * wave(time, 4.4), turn: 0, twist: 0, tilt: -0.1, breath: 0.022 * wave(time, 4.4), cap: 1, drop: 0.55 + 0.45 * wave(time, 4.4, -0.2), yaw: -0.2, tailA: 0.5 * wave(time, 7), tailB: 0.5 * wave(time, 7, -0.1), tailUp: -1.1, eyeX: 0, eyeY: 0, ly: 42, ry: 42 });
      return { pose, face: "schlaeft", left: "ruht", right: "ruht", free: true };
  }
}

// --- Nummern -------------------------------------------------------------------------
/** Wann die Hand die Scheibe trifft, in Sekunden. */
export const KNOCKS = [0.96, 1.2, 1.44, 2.04, 2.28];
const SALTO = { height: 84, down: 0.42 };

/** Je enger er sich zusammenrollt, desto schneller dreht er sich: der Winkel über die Flugzeit, von 0 bis 1. */
const ROLL = (() => {
  const steps = 40, sums = [0];
  for (let step = 0; step < steps; step += 1) { const t = (step + 0.5) / steps; sums.push(sums[step] + ((0.2 + 0.8 * ease(t, 0, 0.2)) * (1 - 0.8 * ease(t, 0.8, 1))) / (1 - 0.6 * tuckAt(t))); }
  return sums.map((sum) => sum / sums[steps]);
})();
function tuckAt(t: number) { return hump(t, 0.06, 0.34, 0.6, 0.9); }
const rollAt = (t: number) => { const at = clamp(t, 0, 1) * (ROLL.length - 1), low = Math.min(Math.floor(at), ROLL.length - 2); return ROLL[low] + (ROLL[low + 1] - ROLL[low]) * (at - low); };

// --- Tanzen --------------------------------------------------------------------------
/** Ein Schlag, in Sekunden. Zu welchem Schlag was dran ist: wiegen, Fäuste hoch, Drehung, wiegen, Schlusspose, aus. */
const BEAT = 0.5, PROGRAM = [0.4, 4, 7, 9.1, 10.6, 12.1];
/** So viel später als das Becken kommen Rumpf, Schultern, Kopf und Hände, in Sekunden. */
const CHAIN = { trunk: 0.07, shoulders: 0.12, head: 0.17, hands: 0.22 };

/** Die Bewegung geht vom Becken aus und läuft durch ihn hindurch: Jedes Glied macht dasselbe etwas später. */
function dance(pose: Pose, _: number, { since }: Moment): Partial<Omit<Look, "pose">> {
  const beat = since / BEAT, late = (by: number) => beat - by / BEAT, stage = (one: number) => ease(beat, PROGRAM[one] - 0.4, PROGRAM[one] + 0.4) * (1 - ease(beat, PROGRAM[one + 1] - 0.4, PROGRAM[one + 1] + 0.4));
  // Auf jeden Schlag ein Bein: über 0 steht er rechts. Die Knie federn doppelt so schnell.
  const side = (at: number) => Math.tanh(1.5 * Math.sin(Math.PI * at)) / Math.tanh(1.5), dip = (at: number) => Math.cos(2 * Math.PI * (at - 0.06)), free = (one: number) => Math.max(0, -one * side(beat)) * Math.sin(Math.PI * beat) ** 2;
  const step = (wide: number, deep: number): Pose => {
    const next: Pose = { ...pose }, [trunk, upper, top] = [side(late(CHAIN.trunk)), side(late(CHAIN.shoulders)), side(late(CHAIN.head))];
    return Object.assign(next, {
      hipX: wide * side(beat), hip: -0.6 - deep + deep * dip(beat), sway: 0.013 * wide * trunk, twist: -0.22 * upper, lean: 0.05 - 0.03 * dip(late(CHAIN.trunk)),
      tilt: 0.1 * top, turn: 0.16 * top, nod: 0.03 - 0.07 * dip(late(CHAIN.head)),
      lfy: 3.5 * free(-1), rfy: 3.5 * free(1), lfp: 0.5 * free(-1), rfp: 0.5 * free(1), lfz: 0, rfz: 0,
      tailA: -1.8 * side(late(0.2)), tailB: -2 * side(late(0.32)), eyeX: 0, eyeY: 0,
    });
  };
  const moves = [
    // Wiegen: Die Hände laufen auf liegenden Achten, eine immer gegen die andere.
    () => { const next = step(8.5, 3); for (const one of SIDES) { const at = Math.PI * late(CHAIN.hands + (one > 0 ? 0.03 : 0)); bring(next, one, [54 + 8 * Math.sin(2 * at), 64 - 15 * one * Math.sin(at), 15 + 10 * one * Math.cos(at)], 1, { elbow: 0.35, palm: 0.4 }); } return next; },
    // Fäuste hoch, im Wechsel. Der Kopf geht mit der oberen mit.
    () => { const next = step(6, 4); for (const one of SIDES) { const at = Math.PI * late(CHAIN.hands - 0.06), up = 0.5 + 0.5 * one * Math.sin(at); bring(next, one, [53 + 15 * up + 5 * Math.cos(at) * one, 73 + 33 * up, 20 - 8 * up], 1, { elbow: 0.8 - 0.4 * up }); } return next; },
    // Die Drehung, auf dem linken Ballen und mit angezogenen Armen.
    () => { const next: Pose = { ...pose }; Object.assign(next, { hipX: -2, hip: 5.5, sway: 0, twist: 0, tilt: 0, lean: -0.02, turn: -0.9 * Math.sin(2 * Math.PI * round), nod: 0, lfp: 0.55, rfp: 0.3, lfy: 0, rfy: 10, rfz: -6, rfx: 9, lfz: 0, eyeX: 0, eyeY: 0 }); for (const one of SIDES) bring(next, one, [30, 64, 28], 1, { elbow: 0.3, palm: 0.6 }); return next; },
    () => moves[0](),
    // Zum Schluss zeigt er in den Himmel, die Hüfte hinausgeschoben.
    () => { const next: Pose = { ...pose }, nods = dip(late(CHAIN.head)); Object.assign(next, { hipX: 8, hip: -2.2 + 0.8 * dip(beat), sway: 0.13, twist: 0.12, tilt: -0.06, turn: -0.14, nod: -0.12 - 0.04 * nods, lfp: 0.45, rfp: 0, lfy: 0, rfy: 0, lfz: 3, rfz: 0, eyeX: -3, eyeY: -3, tailUp: 1 }); bring(next, -1, [63, 117, 24], 1, { elbow: 0.3 }); bring(next, 1, [45, 43, 2], 1, { elbow: -0.5 }); return next; },
  ] as const;
  const round = ease(beat, 7.05, 9.05), wound = hump(beat, 6.2, 6.95, 7.1, 7.7), shares = moves.map((_move, one) => stage(one));
  // Gemischt wird nach Gewicht, damit ein Schritt in den nächsten fliesst.
  const mixed: Pose = { ...pose };
  let sum = Math.max(0, 1 - shares.reduce((total, share) => total + share, 0));
  shares.forEach((share, one) => {
    if (share <= 0) return;
    sum += share;
    const next = moves[one]();
    for (const key of Object.keys(mixed) as (keyof Pose)[]) mixed[key] += (next[key] - mixed[key]) * (share / sum);
  });
  // Vor der Drehung holt er auf der anderen Seite Schwung.
  Object.assign(pose, mixed, { yaw: pose.yaw - 0.32 * wound + 2 * Math.PI * round, twist: mixed.twist - 0.2 * wound, hip: mixed.hip - 3 * wound });
  // Der Standfuss kommt vorher mit einem Schritt unter den Körper, sonst kreiste er um ihn herum.
  const gathers = ease(beat, 5.95, 6.05) * (1 - ease(beat, 9.05, 9.3)); pose.lfx += (-5 - pose.lfx) * gathers; pose.lfz += (-9 - pose.lfz) * gathers;
  return { face: "freut", flow: true, spin: beat > 7.05 && beat < 9.05, left: shares[4] > 0.4 ? "zeigt" : shares[1] > 0.4 ? "faust" : "ruht", right: shares[1] > 0.4 ? "faust" : "ruht" };
}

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
    Object.assign(pose, { yaw: away ? pose.yaw + 2.8 : pose.yaw, turn: away ? 0.12 * there * wave(time, 2.4) * (1 - back) - 1.34 * back : pose.turn, nod: -0.2 * there * (1 - back) + 0.02 * back, tilt: -0.1 * back, twist: -0.24 * back, hipX: 4 * there, sway: 0.05 * there, lfp: 0.3 * there, tailA: pose.tailA + 1.2 * there * wave(time, 0.95), tailB: pose.tailB + 1.2 * there * wave(time, 0.95, -0.16) });
    bring(pose, -1, [61, 99, 42], show, { elbow: 0.5, palm: 0.5 });
    return { left: show > 0.3 ? "zeigt" : "ruht", face: t > 0.5 && t < 0.9 ? "freut" : "bereit" };
  },
  gaehnen(pose, t, { time }) {
    // Tief Luft holen, strecken bis in die Zehen, zittern, und dann fällt alles zusammen.
    const left = hump(t, 0.04, 0.3, 0.68, 0.84), right = hump(t, 0.1, 0.36, 0.7, 0.86), far = (left + right) / 2, full = hump(t, 0.34, 0.44, 0.62, 0.68), slump = hump(t, 0.72, 0.82, 0.88, 1), shake = full * Math.sin(time * 52);
    bring(pose, -1, [63 - 0.5 * shake, 109 + 5 * full, -4], left, { elbow: -0.2, palm: 0.3 });
    bring(pose, 1, [63 - 0.5 * shake, 109 + full, -4], right, { elbow: -0.2, palm: 0.3 });
    Object.assign(pose, {
      nod: -0.34 * far + 0.16 * slump, lean: -0.13 * far + 0.09 * slump, sway: 0.1 * hump(t, 0.3, 0.44, 0.5, 0.62) - 0.06 * hump(t, 0.5, 0.58, 0.64, 0.7), hipX: 4 * full, hip: 1.5 * full - 3.5 * slump, tilt: 0.08 * full, turn: 0, breath: 0.05 * hump(t, 0, 0.3, 0.55, 0.78),
      lfp: 0.42 * full, rfp: 0.42 * full, lfz: 0, rfz: 0, tailUp: 1.2 * far,
    });
    return { face: "gaehnen", left: left > 0.4 ? "faust" : "ruht", right: right > 0.4 ? "faust" : "ruht" };
  },
  kaugummi(pose, t, { time }) {
    const size = t < 0.84 ? 0.36 * ease(t, 0.3, 0.46) - 0.05 * ease(t, 0.46, 0.52) + 0.44 * ease(t, 0.52, 0.66) - 0.07 * ease(t, 0.66, 0.72) + 0.42 * ease(t, 0.72, 0.84) : 0;
    const shock = hump(t, 0.84, 0.855, 0.88, 0.97), blow = hump(t, 0.3, 0.4, 0.8, 0.84);
    // Beim Pusten hebt er sich auf die Zehen; platzt sie, fährt er zusammen.
    Object.assign(pose, { gum: size, nod: 0.03 * wave(time, 0.72) * (t < 0.3 ? 1 : 0) - 0.05 * blow - 0.3 * shock, lean: 0.03 * blow - 0.13 * shock, hip: 1.2 * blow - 4.5 * shock, lfp: 0.3 * blow, rfp: 0.3 * blow, lfz: 0, rfz: 0, eyeX: 0, eyeY: 2 + 4 * ease(t, 0.3, 0.6), turn: 0.1 * ease(t, 0.2, 0.5), twist: 0 });
    for (const side of SIDES) bring(pose, side, [50, 70, 26], shock, { elbow: 0.5 });
    return { face: shock > 0.05 ? "staunt" : "kaugummi" };
  },
  musik(pose, t, { time }) {
    // Der Takt sitzt in den Knien, der Kopf nickt eine Spur später.
    const beat = wave(time, 0.52), late = wave(time, 0.52, -0.1), side = Math.tanh(2 * wave(time, 2.08)), on = hump(t, 0.02, 0.1, 0.93, 1);
    Object.assign(pose, { phones: hump(t, 0, 0.06, 0.94, 1), hip: on * (-2.2 - 2 * beat), hipX: 5 * side * on, sway: 0.05 * side * on, nod: on * (0.1 + 0.13 * late), tilt: 0.1 * side * on, twist: 0.1 * side * on, turn: 0.12 * side * on, rfp: on * (-0.16 - 0.16 * beat), lfp: 0, lfz: 0, rfz: 2 * on, eyeX: 0, eyeY: 0, tailA: 1.3 * wave(time, 1.04), tailB: 1.3 * wave(time, 1.04, -0.15) });
    // Rechts hält er die Muschel, links schlenkert die Hand im Takt.
    bring(pose, 1, [63.5, 99 + 2 * beat, 8], on, { elbow: 0.6, palm: -1.2, aside: -0.1 });
    bring(pose, -1, [47, 37 + 2.5 * late, 7 + 4 * late], on, { elbow: -0.7 });
    return { face: "freut" };
  },
  jojo(pose, t) {
    // Es fällt immer schneller, kehrt unten um und steigt immer langsamer. Kurz vorher zupft die Hand.
    const on = hump(t, 0, 0.08, 0.92, 1), at = (t * 5) % 1, down = at < 0.5 ? (2 * at) ** 2 : (2 - 2 * at) ** 2, tug = hump(at, 0.34, 0.5, 0.56, 0.8);
    bring(pose, -1, [54, 64 + 7 * tug, 27], on, { elbow: 0.4, palm: 1, bend: 0.25 - 0.5 * tug });
    Object.assign(pose, { yoyo: on * (0.1 + 0.9 * down), turn: -0.3 * on, nod: (0.14 + 0.13 * down) * on, twist: -0.1 * on, eyeX: -5 * on, eyeY: (3 + 4 * down) * on, hipX: 3.5 * on, sway: 0.04 * on, hip: -1.5 * tug * on });
  },
  schoner(pose, t, { time, lasts }) {
    // Im Ruhezustand sackt er nach und nach zusammen. Dann fährt er hoch.
    const wake = 0.87, slack = ease(t, 0, 0.12) * (1 - ease(t, wake, wake + 0.02)), startled = t > wake ? 1 - ease(t, 0.955, 1) : 0;
    for (const side of SIDES) bring(pose, side, [46.5, 32, 4 - side * 3 * wave(time, 2.6)], 1, { elbow: -0.6 });
    Object.assign(pose, { nod: 0.24 * slack, tilt: -0.1 * slack, turn: 0, twist: 0, lean: 0.1 * slack, hip: -2 * slack, hipX: 2.5 * wave(time, 5.2), sway: 0.03 * wave(time, 5.2), eyeX: 0, eyeY: 0 });
    if (startled > 0) { Object.assign(pose, { hipX: 0, sway: 0 }); jump(pose, (t - wake) * lasts, 13, { down: 0.2, arms: (swing) => 0.6 * swing * startled }); }
    return { face: startled > 0 ? "staunt" : "schoner", leap: startled > 0 };
  },
  niesen(pose, t) {
    // Ha… ha… hatschi! Der ganze Körper schnellt nach vorn, es wirft ihn einen Schritt zurück, danach schüttelt er sich.
    const back = 0.5 * hump(t, 0.05, 0.15, 0.22, 0.28) + hump(t, 0.28, 0.44, 0.575, 0.6), out = hump(t, 0.585, 0.612, 0.66, 0.79), shake = hump(t, 0.8, 0.83, 0.92, 0.97) * Math.sin((t - 0.8) * 100);
    Object.assign(pose, { nod: -0.42 * back + 0.5 * out, lean: -0.16 * back + 0.42 * out, hip: 1.5 * back - 7 * out, z: -9 * ease(t, 0.6, 0.66) + 9 * ease(t, 0.9, 1), turn: 0.3 * shake, twist: 0.08 * shake, tilt: 0.05 * shake, lfp: 0.35 * back, rfp: 0.35 * back, lfz: 0, rfz: 0, hipX: 0, sway: 0, breath: 0.045 * back, eyeX: 0, eyeY: 0, tailUp: 1.4 * out + 0.5 * back });
    for (const side of SIDES) { bring(pose, side, [47, 66, 20], back, { elbow: 0.5, bend: 0.3 }); bring(pose, side, [49, 52, -30], out, { elbow: -0.6, bend: -0.3 }); }
    return { face: t > 0.8 ? "bereit" : "niesen" };
  },
  klopfen(pose, t, { since }) {
    // Er tritt heran, beugt sich vor und klopft von innen an die Scheibe: dreimal, und noch zweimal.
    const near = hump(t, 0.02, 0.2, 0.84, 0.98), knock = Math.max(...KNOCKS.map((at) => 1 - clamp(Math.abs(since - at) / 0.1, 0, 1)));
    Object.assign(pose, { lean: 0.1 * near, nod: -0.11 * near + 0.05 * knock, yaw: pose.yaw * (1 - 0.7 * near), z: 26 * ease(t, 0, 0.16) * (1 - ease(t, 0.84, 1)), tilt: 0.07 * near, hip: 0, hipX: 3 * near, sway: 0, eyeX: 0, eyeY: 2 * near, lfp: 0, rfp: 0, lfz: 0, rfz: 0, tailUp: 0.9 * near, tailA: 1.4 * wave(since, 0.5) });
    bring(pose, -1, [36, 104, 36 + 30 * knock], near, { elbow: 0.6, palm: -0.5, bend: 0.35 - 0.55 * knock });
    return { left: near > 0.3 ? "faust" : "ruht" };
  },
  winken(pose, t, { time }) {
    const on = hump(t, 0, 0.14, 0.86, 1);
    waveHand(pose, time, 0.6, on);
    Object.assign(pose, { tilt: 0.1 * on, hipX: 4.5 * on, sway: 0.12 * on, hip: (-1 - wave(time, 0.6)) * on, nod: pose.nod - 0.05 * on, lfp: 0.3 * on, tailA: 1.3 * wave(time, 0.9), tailB: 1.3 * wave(time, 0.9, -0.15) });
    return { left: on > 0.35 ? "winkt" : "ruht" };
  },
  draengeln(pose, t, { time }) {
    // Von einem Fuss auf den anderen, die Hände gehen mit: Nun komm schon!
    const on = hump(t, 0, 0.1, 0.92, 1), tread = wave(time, 0.5), up = (side: number) => Math.max(0, side * tread) ** 1.3;
    Object.assign(pose, { lfy: 6.5 * up(1) * on, rfy: 6.5 * up(-1) * on, lfp: 0.4 * up(1) * on, rfp: 0.4 * up(-1) * on, lfz: 0, rfz: 0, hipX: 6 * tread * on, sway: 0.05 * tread * on, hip: -1.5 * on, turn: 0.1 * wave(time, 1), tilt: 0.06 * tread * on, nod: -0.06 * on + 0.05 * wave(time, 0.25) * on });
    for (const side of SIDES) bring(pose, side, [40, 64 - side * 8 * tread, 28], on, { elbow: 0.5 });
    return { left: "faust", right: "faust" };
  },
  salto(pose, t, { since }) {
    const { height, down } = SALTO, at = (since - down) / airtime(height), air = at > 0 && at < 1, tuck = air ? tuckAt(at) : 0;
    Object.assign(pose, { hipX: 0, sway: 0, tilt: 0, turn: 0, twist: 0, nod: 0, yaw: pose.yaw - 0.3 * hump(at, 0, 0.3, 0.7, 1), tailUp: 1, eyeX: 0, eyeY: 0 });
    jump(pose, since, height, { down });
    // Eingerollt: Beine an den Bauch, die Hände greifen nach den Schienbeinen. Das eine kommt früher als das andere.
    const first = air ? tuckAt(Math.min(1, at + 0.03)) : 0;
    Object.assign(pose, { pitch: -Math.PI * 2 * rollAt(at), hip: pose.hip * (1 - tuck), lean: pose.lean + 0.26 * tuck, nod: pose.nod + 0.42 * tuck, lfy: 2 * tuck, rfy: 2 * first, lfz: 20 * tuck, rfz: 22 * first, lfp: pose.lfp * (1 - tuck) - 0.5 * tuck, rfp: pose.rfp * (1 - first) - 0.5 * first });
    for (const side of SIDES) bring(pose, side, [33, 46, 40], side < 0 ? tuck : first, { elbow: 0.3, palm: 0.4 });
    return { face: "fertig", leap: true, free: air, spin: air, left: tuck > 0.3 ? "faust" : "ruht", right: tuck > 0.3 ? "faust" : "ruht" };
  },
  tanzen: dance,
  platzt(pose, t) {
    const awake = hump(t, 0.26, 0.28, 0.55, 0.75), jolt = hump(t, 0.26, 0.275, 0.3, 0.4);
    Object.assign(pose, { drop: t < 0.26 ? 0.55 + 1.1 * ease(t, 0, 0.26) : t < 0.84 ? 0 : 0.4 * ease(t, 0.84, 1), nod: 0.2 - 0.3 * awake - 0.1 * jolt, lean: 0.05 - 0.12 * jolt, hip: -40.5 + 2.5 * jolt, turn: 0.28 * hump(t, 0.34, 0.4, 0.44, 0.48) - 0.24 * hump(t, 0.45, 0.5, 0.54, 0.6) });
    return { face: awake > 0.3 ? "blinzelt" : "schlaeft", free: true };
  },
  hopst(pose, _, { since }) {
    Object.assign(pose, { hipX: 0, sway: 0, tilt: 0 });
    jump(pose, since, 33);
    return { leap: true };
  },
  schwindlig(pose, t, { time }) {
    // Er torkelt im Kreis, die Füsse stolpern hinterher, die Arme halten dagegen.
    const on = hump(t, 0, 0.08, 0.84, 1), [s, c] = [wave(time, 1.15), wave(time, 1.15, 0.25)];
    Object.assign(pose, { stars: on, x: 10 * c * on, z: 7 * s * on, nod: 0.2 * s * on, tilt: 0.2 * c * on, turn: 0.22 * s * on, sway: -0.15 * c * on, lean: 0.12 * s * on, hip: -3 * on, hipX: -5 * c * on, lfz: 0, rfz: 0, lfp: 0, rfp: 0, eyeX: 0, eyeY: 0 });
    for (const side of SIDES) bring(pose, side, [61, 66 - side * 15 * c, 10 + 6 * s], on, { elbow: 0.1, palm: 0.6, bend: -0.35 });
    return { face: "schwindlig" };
  },
  redet(pose, t, { time }) {
    // Erst zeigt er hinauf zu dem, was er sagt, dann legt er es mit beiden Händen dar; der Schweif weicht der rechten aus.
    const first = hump(t, 0, 0.1, 0.44, 0.54), then = hump(t, 0.44, 0.56, 0.9, 1), on = Math.max(first, then), beat = wave(time, 0.62), up = hump(t, 0.02, 0.08, 0.26, 0.34);
    Object.assign(pose, {
      nod: -0.16 * up - 0.05 * on + 0.05 * beat * on, eyeX: -3 * up, eyeY: -4 * up, turn: pose.turn * (1 - on) - 0.16 * up + 0.09 * wave(time, 2.4) * on, tilt: 0.07 * first - 0.05 * then + 0.03 * wave(time, 1.24), tailA: pose.tailA * (1 - then) + 1.6 * then, tailB: pose.tailB * (1 - then) + (1.9 + 0.3 * beat) * then, twist: -0.08 * first + 0.06 * beat * then, hipX: 3.8 * first - 2 * then, sway: 0.04 * first, hip: (-0.8 - 0.8 * beat) * on,
    });
    bring(pose, -1, [67, 80 + 4 * beat, 16], first, { elbow: 1 });
    for (const side of SIDES) bring(pose, side, [56, 66 - side * 4 * beat, 27], then, { elbow: 0.7, palm: -1.1, bend: -0.2 });
    return { face: "redet", left: first > then ? "zeigt" : "ruht" };
  },
};

// --- Gehen ------------------------------------------------------------------------------
/**
 * Unterwegs: aufrecht, etwas vorgebeugt, die Arme aus der Tasche. Je eiliger er es
 * hat, desto mehr beugt er sich vor. Das ist nur die Haltung; der Takt der Beine,
 * Arme und des Beckens steht in `gang.ts`.
 */
function walkPose({ pace, walk, time }: Moment): Look {
  const pose: Pose = { ...REST }, to = walk as -1 | 1, run = ease(pace, 0.76, 1.06);
  for (const side of SIDES) bring(pose, side, [37.5 - 3 * run, 35 + 15 * run, 10 + 15 * run], 1, { elbow: -0.85, palm: 0.3, bend: 0.08 });
  Object.assign(pose, {
    yaw: to * 1.3, turn: to * -0.3, lean: 0.015 + 0.04 * pace + 0.15 * run, nod: -0.01 - 0.03 * pace - 0.09 * run, breath: 0.014 * wave(time, 1.9),
    // Die Füsse gehen dichter beieinander, als sie stehen. Der Schweif weht hinter ihm her statt an der Seite.
    lfx: -10.5, rfx: 10.5, lfz: 0, rfz: 0, lfw: -0.13, rfw: 0.13, tailSide: to * 0.25, tailUp: -1.3 + 0.9 * pace,
  });
  return { pose, face: "bereit", left: "ruht", right: "ruht" };
}

/** Zwei Haltungen gemischt: 0 ist `from`, 1 ist `to`. Gedreht wird auf dem kürzeren Weg. */
export function mixPose(from: Pose, to: Pose, share: number): Pose {
  const mixed = { ...from };
  for (const key of Object.keys(mixed) as (keyof Pose)[]) { const way = to[key] - from[key]; mixed[key] += (key === "yaw" ? Math.atan2(Math.sin(way), Math.cos(way)) : way) * share; }
  measure(mixed);
  return mixed;
}

/** Dieselbe Haltung im Spiegel: Steht er links auf der Bühne, wendet er sich nach rechts. */
function mirrored(look: Look): Look {
  const { pose: p } = look;
  return {
    ...look, left: look.right, right: look.left,
    pose: {
      ...p, x: -p.x, yaw: -p.yaw, roll: -p.roll, hipX: -p.hipX, hips: -p.hips, hipRoll: -p.hipRoll, lie: -p.lie, sway: -p.sway, twist: -p.twist, swayTop: -p.swayTop, twistTop: -p.twistTop, turn: -p.turn, tilt: -p.tilt, eyeX: -p.eyeX, tailSide: -p.tailSide, yoyo: -p.yoyo,
      lx: -p.rx, ly: p.ry, lz: p.rz, lw: -p.rw, lBend: p.rBend, lPalm: p.rPalm, lFar: p.rFar, lElbow: p.rElbow, rx: -p.lx, ry: p.ly, rz: p.lz, rw: -p.lw, rBend: p.lBend, rPalm: p.lPalm, rFar: p.lFar, rElbow: p.lElbow,
      lfx: -p.rfx, lfy: p.rfy, lfz: p.rfz, lfp: p.rfp, lfw: -p.rfw, rfx: -p.lfx, rfy: p.lfy, rfz: p.lfz, rfp: p.lfp, rfw: -p.lfw,
    },
  };
}

export function lookAt(moment: Moment): Look {
  if (moment.facing === 1) return mirrored(lookAt({ ...moment, facing: -1, walk: -moment.walk as Moment["walk"], step: moment.step + 0.5, gaze: { x: -moment.gaze.x, y: moment.gaze.y } }));
  const look = targetOf(moment), { pose } = look;
  measure(pose);
  return look;
}
function targetOf(moment: Moment): Look {
  if (moment.walk !== 0) return walkPose(moment);
  const { mood, trick } = moment;
  if (!trick) return moodPose(moment);
  // Wer jubelt, springt nicht weiter, während er tanzt.
  const look: Look = mood === "fertig" ? { pose: stand(moment), face: "fertig", left: "ruht", right: "ruht" } : moodPose(moment);
  const t = clamp(moment.since / moment.lasts, 0, 1), change = TRICKS[trick](look.pose, t, moment);
  return { ...look, ...change, pose: look.pose, ...(mood === "arbeitet" && { face: "arbeitet" as const }) };
}

// --- Gelenke ------------------------------------------------------------------------------
/** Der Kopf auf dem Hals, in den Maßen des Oberkörpers. */
export const headFrame = ({ nod, turn: aside, tilt }: Pose): M4 => pivot(JOINTS.neck, turn(nod, aside, tilt));

/** Derselbe Rahmen für alles, was in den Massen des Gehäuses gebaut ist: Kopf, Schirm, Mütze. */
export const skullFrame = (pose: Pose): M4 => multiply(headFrame(pose), SKULL);

/** So viel Platz braucht eine Hand um sich. */
const PALM = 9;
/** Wie weit ein Punkt vom Kopf weg ist: unter 1 steckt er darin. Der Kopf ist ein Kasten mit runden Ecken. */
export function headGap(at: V3, head: M4, room = 0): number {
  const off = sub(undo(head, at), HEADROOM.at);
  return off.reduce((sum, way, axis) => sum + (Math.abs(way) / (HEADROOM.half[axis] + room)) ** 3.7, 0) ** (1 / 3.7);
}
/** Eine Hand, die im Kopf stecken würde, rutscht daneben. */
export function besideHead(hand: V3, head: M4): V3 {
  const gap = headGap(hand, head, PALM);
  if (gap >= 1) return hand;
  return point(head, add(HEADROOM.at, times(sub(undo(head, hand), HEADROOM.at), 1 / gap)));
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
  const a = between(from, joint, 0.82), b = between(end, joint, 0.82), line: V3[] = [];
  for (let step = 0; step < steps; step += 1) {
    const t = step / (steps - 1), s = 1 - t, k0 = s * s * s, k1 = 3 * s * s * t, k2 = 3 * s * t * t, k3 = t * t * t;
    line.push([from[0] * k0 + a[0] * k1 + (b[0] * k2 + end[0] * k3), from[1] * k0 + a[1] * k1 + (b[1] * k2 + end[1] * k3), from[2] * k0 + a[2] * k1 + (b[2] * k2 + end[2] * k3)]);
  }
  return line;
}

export const shoulderOf = (side: -1 | 1): V3 => [JOINTS.shoulder[0] * side, JOINTS.shoulder[1], JOINTS.shoulder[2]];
/** So viel bleibt von der Länge der Arme, wenn er sie locker hängen lässt, und so viel von ihrem Abstand an der Seite: Dort drücken sie sich in den weichen Stoff. */
export const HANGS = 0.84, SNUG = 0.32;
/**
 * Der Arm von der Schulter zur Hand. Lässt er ihn locker hängen, ist er ein Stück
 * kürzer als ausgestreckt: So hängt er fast gerade und reicht nur bis zum Saum.
 */
export function armTo(shoulder: V3, hand: V3, side: -1 | 1, elbow: number | V3 = 0) {
  const far = length(sub(hand, shoulder)), loose = 1 - (1 - HANGS) * ease((shoulder[1] - hand[1]) / (far || 1), 0.5, 0.85) * (1 - ease(far, 44.5, 53));
  return reach(shoulder, hand, BONES.upperArm * loose, BONES.lowerArm * loose, typeof elbow === "number" ? between([side, -0.25, -0.3], elbow < 0 ? [side * 0.35, -0.15, -1] : [side * 0.3, -1, -0.15], Math.abs(elbow)) : elbow);
}
/** Wie lang Ober- und Unterschenkel gerade sind. */
export const legsOf = (seat: number): readonly [thigh: number, shin: number] => [BONES.thigh + (SEATED.thigh - BONES.thigh) * seat, BONES.shin + (SEATED.shin - BONES.shin) * seat];
/** Ganz gestreckt ist ein Bein nie: Kurz davor gibt es ein klein wenig nach, sonst schnappte das Knie von Bild zu Bild. */
export function legTo(hip: V3, ankle: V3, side: -1 | 1, seat = 0) {
  const [thigh, shin] = legsOf(seat), share = length(sub(ankle, hip)) / (thigh + shin), give = share < 0.972 ? 1 : Math.min(1.12, share / (0.972 + 0.0265 * Math.tanh((share - 0.972) / 0.0265)));
  return reach(hip, ankle, thigh * give, shin * give, [side * 0.25, 0.1, 1]);
}
/** Wohin die Hand will. Der Arm schwingt um die Schulter, statt den kürzesten Weg durch den Bauch zu nehmen. */
export function handOf(pose: Pose, side: -1 | 1): V3 {
  const shoulder = shoulderOf(side), way = sub(side < 0 ? [pose.lx, pose.ly, pose.lz] : [pose.rx, pose.ry, pose.rz], shoulder), far = side < 0 ? pose.lFar : pose.rFar;
  return far > 1 && length(way) > 1 ? add(shoulder, times(normal(way), far)) : add(shoulder, way);
}

/** Schiebt einen Punkt aus dem Pulli heraus, bis `room` Platz dazwischen ist; an der Seite liegt er enger an. `pouch` zählt die Bauchtasche mit, von 0 bis 1. */
export function outside([x, y, z]: V3, room: number, pouch = 0): V3 {
  const [wide, deep] = torsoHalf(y), a = Math.abs(x) / (wide + 2.2 + room * SNUG), b = Math.abs(z) / (deep + 2.2 + room);
  // Meist ist er klar daneben; dann spart er sich die Wurzel.
  const gap = a < 1 && b < 1 ? (a ** 2.4 + b ** 2.4) ** (1 / 2.4) : 1, inside = gap > 0.01 && gap < 1, px = inside ? x / gap : x, pz = inside ? z / gap : z;
  // Die Tasche steht vorn ab; wer nicht hineingreift, muss davor vorbei.
  if (pouch <= 0 || pz <= 0) return [px, y, pz];
  const bulge = pouch * 12 * (1 - ease(Math.abs(px), 23, 31)) * ease(y, 30, 40) * (1 - ease(y, 56, 62));
  return [px, y, bulge > 0 ? Math.max(pz, torsoFront(px, y) + bulge + room * ease(bulge, 0, 6)) : pz];
}
/** Der Arm unter dem Ärmel: Schulter, Ellbogen, Handgelenk, und wohin der Unterarm zeigt. */
function armLine(pose: Pose, side: -1 | 1, elbow?: V3) {
  const shoulder = shoulderOf(side), { joint, end } = armTo(shoulder, besideHead(handOf(pose, side), headFrame(pose)), side, elbow ?? (side < 0 ? pose.lElbow : pose.rElbow));
  return { shoulder, joint, end, along: normal(sub(end, joint)) };
}
/** Nur die letzten beiden Stücke des Ärmels. Wo die Hand ist (`handFrame`), weiss man damit schon. */
export function wristLine(pose: Pose, side: -1 | 1, elbow?: V3): V3[] {
  const { end, along } = armLine(pose, side, elbow);
  return [sub(end, times(along, WRIST / 2)), add(end, times(along, 0.4))];
}
/**
 * Der Ärmel von der Schulter bis zum Handgelenk, in den Maßen des Oberkörpers.
 * Nur an der Schulter ist er angewachsen; danach legt er sich um den Bauch, statt
 * hindurchzugehen. Das letzte Stück ist das Bündchen, gerade wie der Unterarm.
 */
export function sleeveLine(pose: Pose, side: -1 | 1, elbow?: V3, tucked = 0): V3[] {
  const { shoulder, joint, end, along } = armLine(pose, side, elbow), cuff = sub(end, times(along, WRIST)), { radius } = SLEEVE, pouch = 1 - ease(tucked, 0.3, 0.6);
  const arm = bow(shoulder, joint, cuff, CUFF).map((at, step) => { const way = step / (CUFF - 1); return between(at, outside(at, radius[step], pouch), ease(way, 0.02, 0.26) * (1 - ease(way, 0.75, 1))); });
  return [...arm, cuff, sub(end, times(along, WRIST / 2)), add(end, times(along, 0.4))];
}

/** Dreht eine Richtung auf eine andere zu, höchstens um `most`. */
function toward(from: V3, to: V3, most: number): V3 {
  const angle = Math.acos(clamp(dot(from, normal(to)), -1, 1)), t = angle > 1e-4 ? Math.min(1, most / angle) : 0;
  return t === 0 ? from : normal(add(times(from, Math.sin((1 - t) * angle)), times(normal(to), Math.sin(t * angle))));
}
/** Weiter als so beugt sich kein Handgelenk: zur Handfläche und zurück, und zur Seite. */
const BEND = 0.6, ASIDE = 0.35;
/**
 * Die Hand am Ende des Ärmels: Sie verlängert den Unterarm (+y) und dreht sich mit
 * ihm. Von allein zeigt der Daumen vom Ellbogen weg; so schaut die Handfläche
 * (+z) am hängenden Arm zum Körper und am erhobenen nach vorn.
 */
export function handFrame(pose: Pose, side: -1 | 1, arm: readonly V3[], elbow?: V3, tucked = 0): M4 {
  const end = arm[arm.length - 1], along = toward(normal(sub(end, arm[arm.length - 2])), [INWARD[0] * side, INWARD[1], INWARD[2]], 0.7 * ease(tucked, 0.15, 0.6)), [aside, bend, palm] = side < 0 ? [pose.lw, pose.lBend, pose.lPalm] : [pose.rw, pose.rBend, pose.rPalm];
  const away = elbow ?? sub(armTo(shoulderOf(side), end, side, side < 0 ? pose.lElbow : pose.rElbow).joint, shoulderOf(side));
  // In der Tasche liegt die Handfläche am Bauch, der Daumen zeigt nach oben.
  const free = normal(sub(times(along, dot(away, along)), away)), up = normal(sub([0, 1, 0], times(along, along[1]))), thumb = normal(between(free, up, ease(tucked, 0.1, 0.6)));
  return chain(frame(end, along, cross(times(thumb, -side), along)), turn(0, side * palm * (1 - tucked), 0), turn(clamp(bend, -BEND, BEND), 0, clamp(aside, -ASIDE, ASIDE)));
}

/** Legt die Hand so hin: wohin die Handfläche schaut und wohin die Finger zeigen, soweit Unterarm und Gelenk es zulassen. */
export function lay(pose: Pose, side: -1 | 1, palm: V3, ahead: V3) {
  const [turnKey, bendKey, asideKey] = side < 0 ? (["lPalm", "lBend", "lw"] as const) : (["rPalm", "rBend", "rw"] as const);
  Object.assign(pose, { [turnKey]: 0, [bendKey]: 0, [asideKey]: 0 });
  const m = handFrame(pose, side, wristLine(pose, side)), [x, y, z] = [0, 4, 8].map((axis): V3 => [m[axis], m[axis + 1], m[axis + 2]]), angle = Math.atan2(dot(palm, x), dot(palm, z)), [s, c] = [Math.sin(angle), Math.cos(angle)];
  // Quer oder gar zurück kommen die Finger ohnehin nicht: Dann zeigen sie so weit dorthin, wie es geht, statt von einer Seite auf die andere zu springen.
  const along = Math.max(0.3, dot(ahead, y));
  pose[turnKey] = angle * side; pose[bendKey] = Math.atan2(dot(ahead, add(times(z, c), times(x, s))), along); pose[asideKey] = -Math.atan2(dot(ahead, add(times(x, c), times(z, -s))), along);
}

/** Wo der Controller in beiden Händen liegt: in der Mitte zwischen ihnen, x nach rechts, y nach oben, z von ihm weg. Mit `alone` (0 bis 1) lässt die linke los, und er bleibt in der rechten. */
export function padFrame(left: M4, right: M4, alone = 0): M4 {
  const both = padBetween(left, right), free = ease(alone, 0, 0.35);
  if (free === 0) return both;
  const own = multiply(right, (inRight ??= padInRight())), mix = (axis: number): V3 => [0, 1, 2].map((each) => both[axis + each] + (own[axis + each] - both[axis + each]) * free) as unknown as V3;
  return frame(mix(12), mix(4), mix(8));
}
function padBetween(left: M4, right: M4): M4 {
  const [a, b] = [point(left, HOLD), point(right, HOLD)], across = normal(sub(b, a)), ahead = add(direction(left, [0, 1, 0]), direction(right, [0, 1, 0]));
  // Die Oberseite neigt sich nach vorn, so sieht man sie auch von dort.
  return chain(frame(between(a, b, 0.5), cross(ahead, across), ahead), turn(0.85, 0, 0));
}
/** Wie er in der rechten Hand liegt, wenn beide ihn halten: So bleibt er darin. */
let inRight: M4 | null = null;
function padInRight(): M4 {
  const pose: Pose = { ...REST };
  holdPad(pose);
  const [left, right] = SIDES.map((side) => handFrame(pose, side, wristLine(pose, side))), pad = padBetween(left, right), axis = (from: number): V3 => undo(right, [pad[from] + right[12], pad[from + 1] + right[13], pad[from + 2] + right[14]]);
  return frame(undo(right, [pad[12], pad[13], pad[14]]), axis(4), axis(8));
}

/** Wo die Hand in der Tasche liegt, und wo sie davor wartet: seitlich vor dem Eingriff. */
const IN: V3 = [23.5, 51.5, 25.4], BEFORE: V3 = [44, 53, 22];
/** So liegt sie darin: quer vor dem Bauch, die Finger etwas tiefer. */
const INWARD: V3 = [-0.95, -0.28, 0.12];
/** Will die Hand in die Tasche? */
export const wantsPocket = (pose: Pose, side: -1 | 1): boolean => length(sub(side < 0 ? [-pose.lx, pose.ly, pose.lz] : [pose.rx, pose.ry, pose.rz], IN)) < 3;
/** Der Weg in die Tasche und heraus führt immer durch den Eingriff: `free` ist, wo die Hand sonst wäre. */
export function throughPocket(free: V3, side: -1 | 1, tucked: number): V3 {
  if (tucked <= 0) return outside(free, 8, 1);
  const at = (place: V3): V3 => [place[0] * side, place[1], place[2]];
  return between(between(outside(free, 8, 1), at(BEFORE), ease(tucked, 0, 0.6)), at([IN[0], Math.abs(free[1] - IN[1]) < 1.5 ? free[1] : IN[1], IN[2]]), ease(tucked, 0.45, 1));
}

/** Wie hoch der Knöchel über der Sohle sitzt, und wo unter ihr Ballen und Ferse liegen. */
const { high: SOLE, ball: BALL, heel: HEEL, toe: TOE, spring: TOES } = SHOE;
/** Wie hoch das Gelenk über dem Boden ist und wie weit vor dem Fuss, wenn er so gekippt ist: nach hinten steht er auf der Ferse, nach vorn rollt er über den Ballen bis zu den Zehen ab. */
function rolled(tip: number): readonly [high: number, along: number] {
  const s = Math.sin(tip), c = Math.cos(tip), share = tip > 0 ? Math.min(1, (Math.tan(Math.min(tip, 1.2)) * (TOE - BALL)) / (2 * TOES)) : 0, on = tip > 0 ? BALL + (TOE - BALL) * share : HEEL, thick = SOLE - TOES * share ** 2;
  return [thick * c + on * s, on * (1 - c) + thick * s];
}
/** Der Knöchel zu einem Fuss. Kippt er, bleibt der Ballen am Boden, oder die Ferse, wenn die Spitze nach oben zeigt. */
export function ankleOf(pose: Pose, side: -1 | 1): V3 {
  const [x, up, z, tip, aside] = side < 0 ? [pose.lfx, pose.lfy, pose.lfz, pose.lfp, pose.lfw] : [pose.rfx, pose.rfy, pose.rfz, pose.rfp, pose.rfw];
  const [high, along] = rolled(tip);
  return [x + Math.sin(aside) * along, up + high, z + Math.cos(aside) * along];
}
/** Der Rückweg: stellt den Fuss so hin, dass der Knöchel dort ist. So hängt ein Bein am Knie. */
export function footAt(pose: Pose, side: -1 | 1, [x, y, z]: V3, tip: number, aside: number) {
  const [high, along] = rolled(tip), goal = [x - Math.sin(aside) * along, y - high, z - Math.cos(aside) * along, tip, aside] as const;
  if (side < 0) [pose.lfx, pose.lfy, pose.lfz, pose.lfp, pose.lfw] = goal;
  else [pose.rfx, pose.rfy, pose.rfz, pose.rfp, pose.rfw] = goal;
}
/** So hoch sitzt der Knöchel über der Sohle. */
export const ANKLE = SOLE;
/** Die Hüfte am Becken, für die Beine. Im Sitzen kommen sie weiter vorn heraus. */
export const hipOf = (pose: Pose, side: -1 | 1): V3 => {
  const [s, c] = [Math.sin(pose.hips), Math.cos(pose.hips)], x = JOINTS.leg[0] * side, z = 8 * pose.seat;
  return [x * c + z * s + pose.hipX, JOINTS.leg[1] + RISE + pose.hip + 1.5 * pose.seat + x * Math.sin(pose.hipRoll), pose.hipZ - x * s + z * c];
};

/** Der Schweif: aus dem Rücken heraus, nach rechts und hinauf. Die Spitze kommt später an als der Ansatz. */
export function tailLine(root: V3, pose: Pick<Pose, "tailA" | "tailB" | "tailUp" | "tailSide" | "tailLag" | "tailDrop" | "tailOver">, steps: number): V3[] {
  const { tailA, tailB, tailUp, tailSide, tailLag, tailDrop, tailOver } = pose;
  const knots = ([[0, 0, 0], [21, -11, -11], [49, -8, -7], [63, 12, 2], [65, 34, 8]] as V3[]).map((knot, place): V3 => {
    const a = tailA * [0, 1, 4, 7, 6][place], b = tailB * [0, 0, 1, 4, 11][place], up = tailUp * [0, 1, 4, 10, 14][place] + tailDrop * [0, 0.1, 0.45, 0.8, 1][place];
    // Sonst hängt er hinter ihm in einem Bogen durch. Über einer Kante oder auf einem Polster bleibt der Bogen weg.
    const over = tailOver * [0, 18, 22, 12, 4][place], near = tailOver * [0, 5, 4, 0, 0][place];
    const [x, y, z] = add(knot, [a * 0.5 + b * 0.8, up + over - a * 0.3, a + b * 0.4 + near]);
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
