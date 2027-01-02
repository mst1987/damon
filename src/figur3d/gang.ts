import { clamp, ease, type V3 } from "@/figur3d/mathe";

/**
 * Wie ein Mensch geht, als Zahlen. Ein Zyklus reicht vom Aufsetzen einer Ferse
 * bis zum nächsten Aufsetzen derselben Ferse, von 0 bis 1; das andere Bein ist
 * einen halben voraus. Winkel und Zeitpunkte sind die der Ganganalyse, die Wege
 * passen zu seinen kurzen Beinen und langen Schuhen. `bewegung.ts` stellt die
 * Füsse danach hin und legt den Takt über alles, was die Federn führen: Durch
 * eine Feder hindurch käme er zu spät und zu schwach an.
 */

/** Eine glatte Kurve im Kreis durch Stützwerte `[Stelle, Wert]`. Gerechnet wird sie einmal, nachgelesen oft. */
function curve(...keys: readonly (readonly [number, number])[]): (at: number) => number {
  const count = keys.length, fine = 128, turn = (step: number) => Math.floor(step / count), key = (step: number) => keys[step - turn(step) * count];
  const x = (step: number) => key(step)[0] + turn(step), y = (step: number) => key(step)[1], rise = (step: number) => (y(step + 1) - y(step)) / (x(step + 1) - x(step));
  // An einer Spitze ist die Kurve flach, dazwischen schiesst sie nie über ihre Werte hinaus.
  const slope = (step: number) => { const a = rise(step - 1), b = rise(step); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const table = Float32Array.from({ length: fine + 1 }, (_, place) => {
    const at = place / fine; let step = -1;
    while (step + 1 < count && x(step + 1) <= at) step += 1;
    const long = x(step + 1) - x(step), t = (at - x(step)) / long;
    return y(step) * (1 + 2 * t) * (1 - t) ** 2 + y(step + 1) * t * t * (3 - 2 * t) + long * t * (1 - t) * (slope(step) * (1 - t) - slope(step + 1) * t);
  });
  return (at) => { const way = (at - Math.floor(at)) * fine, low = Math.min(fine - 1, Math.floor(way)); return table[low] + (table[low + 1] - table[low]) * (way - low); };
}

/** So lange steht ein Fuss beim Gehen. Die Kurven unten sind darauf bezogen; läuft er, rücken sie zusammen. */
const STAND = 0.6;
/** Der Fuss: die Ferse zuerst, flach, dann hebt sie ab, und er drückt sich über die Zehen ab. Unter 0 zeigt die Spitze nach oben. */
const TIP = { walk: curve([0, -0.32], [0.08, -0.12], [0.34, 0.02], [0.5, 0.11], [0.6, 0.4], [0.66, 0.54], [0.78, 0.04], [0.9, -0.16]), run: curve([0, -0.1], [0.12, 0], [0.3, 0.1], [0.5, 0.5], [0.58, 0.64], [0.68, 0.5], [0.8, 0.15], [0.9, -0.05]) };
/** So hoch ist er dabei über dem Boden, von 0 (hebt ab) bis 1 (setzt auf): die Spitze beim Gehen nur knapp. */
const LIFT = { walk: curve([0, 0], [0.16, 1.3], [0.6, 2.4], [0.84, 2.1]), run: curve([0, 0], [0.32, 7], [0.62, 7], [0.86, 2.5]) };
const wave = (at: number) => Math.cos(at * Math.PI * 2);

export type Gait = { /** Wie lange ein Fuss steht. */ duty: number; /** Wie lang ein Zyklus ist. */ stride: number; /** So weit vor dem Körper setzt er auf. */ land: number; /** 0 geht er, 1 läuft er. */ run: number; /** Wie ausladend alles ist, 1 beim gemütlichen Gehen. */ size: number };
/** Der Gang zu einem Tempo in Einheiten je Sekunde. */
export function gaitFor(speed: number, run = ease(speed, 190, 265)): Gait {
  const walks = clamp(88 * Math.sqrt(speed / 110), 30, 110), runs = 98 + 0.17 * speed, stride = walks + (runs - walks) * run;
  return { run, stride, duty: (STAND - 0.04 * ease(speed, 130, 190)) * (1 - run) + 0.37 * run, land: stride * (0.296 - 0.16 * run), size: clamp(walks / 88, 0.35, 1.15) };
}

/** Was ein Fuss zu einem Zeitpunkt tut: Steht er? Wie ist er gekippt, wie hoch ist er, und wie weit ist er auf dem Weg nach vorn? */
export function footIn({ duty, run }: Gait, at: number): { stands: boolean; tip: number; up: number; gone: number } {
  const stands = at < duty, t = stands ? 0 : (at - duty) / (1 - duty), same = stands ? (at / duty) * STAND : STAND + t * (1 - STAND);
  return { stands, tip: TIP.walk(same) * (1 - run) + TIP.run(same) * run, up: stands ? 0 : LIFT.walk(t) * (1 - run) + LIFT.run(t) * run, gone: t * t * (3 - 2 * t) };
}

/** Der Takt des Körpers. Was hier steht, kommt zu der Haltung dazu. `at` zählt ab dem Aufsetzen des linken Fusses. */
export function bodyIn({ size, run }: Gait, at: number) {
  const walks = size * (1 - run), both = size + 0.15 * run, twist = -both * (0.15 + 0.06 * run) * wave(at - 0.03), sway = both * (0.035 - 0.015 * run) * wave(at - 0.3), lean = 0.022 * both * wave(2 * (at - 0.07));
  return {
    // Das Becken, zweimal je Zyklus: am höchsten über dem stehenden Bein, am tiefsten, wenn beide Füsse stehen. Beim Laufen ist es umgekehrt.
    hip: walks * (1.2 * wave(2 * (at - 0.37)) + 0.11 * wave(6 * (at - 0.04)) + 0.06 * wave(4 * (at + 0.04)) - 1.43) - run * (4 + 2.2 * wave(2 * (at - 0.18))),
    // Er geht über das Standbein, die andere Seite sinkt, und das vordere Bein nimmt seine Seite mit.
    hipX: -both * (3.4 - 2 * run) * wave(at - 0.28), hipRoll: -both * (0.1 - 0.05 * run) * wave(at - 0.2), hips: both * 0.17 * wave(at),
    // Die Schultern drehen sich dagegen, und der Kopf gleicht alles aus.
    twist, sway, lean, turn: -0.92 * twist, tilt: -0.8 * sway, nod: -0.75 * lean + 0.016 * both * wave(2 * (at - 0.16)), press: -0.02 * both * wave(2 * (at - 0.1)),
    tailA: 1.1 * both * wave(at - 0.25), tailB: 1.2 * both * wave(at - 0.42), tailUp: 0.35 * both * wave(2 * (at - 0.2)),
  };
}
export type Beat = ReturnType<typeof bodyIn>;

/** Der Arm zu einem Bein derselben Seite: Er pendelt aus der Schulter dagegen, der Ellbogen kommt etwas später und beugt sich vorn mehr. Zurück kommen die Wege von der Schulter zum Ellbogen und von dort zum Handgelenk. */
export function armIn({ size, run }: Gait, at: number, side: -1 | 1, upper: number, lower: number): { elbow: V3; hand: V3 } {
  const far = size * (1 - run) + run, swing = 0.02 + 0.04 * run - far * (0.38 + 0.14 * run) * wave(at - 0.03), bent = 0.44 + 1.16 * run - far * (0.27 - 0.08 * run) * wave(at - 0.1), out = 0.42, near = 0.05 - 0.3 * Math.max(0, swing) + 0.12 * Math.min(0, swing) - 0.1 * run;
  const way = (aside: number, ahead: number, long: number): V3 => [side * Math.sin(aside) * long, -Math.cos(aside) * Math.cos(ahead) * long, Math.cos(aside) * Math.sin(ahead) * long], elbow = way(out, swing, upper), rest = way(near, swing + bent, lower);
  return { elbow, hand: [elbow[0] + rest[0], elbow[1] + rest[1], elbow[2] + rest[2]] };
}

/** Gemütlich für seine Beine, in Einheiten je Sekunde: gut ein Schritt von jedem Fuss in der Sekunde. */
export const STROLL = 112;
/**
 * Das nächste Tempo für jemanden, der ihn durch den Raum führt: Er kommt in einem
 * Schritt in Gang und läuft über die letzten beiden aus. `left` ist der Weg, der
 * noch bleibt. Alles in Einheiten der Figur und je Sekunde.
 */
export function paceTo(speed: number, top: number, left: number, dt: number): number {
  const goal = Math.min(top, 9 + Math.sqrt(2 * 165 * Math.max(0, left))), change = (goal - speed) * 9;
  return Math.max(0, speed + clamp(change, -620, 240 + top) * dt);
}
