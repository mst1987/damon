import { HOLD } from "@/figur3d/hand";
import type { Look } from "@/figur3d/haltung";
import { add, between, chain, clamp, ease, length, move, normal, sub, times, turn, type M4, type V3 } from "@/figur3d/mathe";
import { grasp, watch } from "@/figur3d/taetigkeit";

/**
 * Wie er Briefe in Fächer legt: Im linken Arm hat er den Stoss, dicht am Körper.
 * Mit rechts nimmt er den obersten, hält ihn neben sich und liest, schiebt ihn
 * ins Fach und greift zum nächsten. Der Brief ist nie vor seinem Gesicht, und die
 * Füsse bleiben stehen. Orte wie in `taetigkeit.ts`: in seinen Massen, gerade vor ihm.
 */
type Key = { t: number; at: V3; palm: V3; ahead: V3 };
/** So lange dauert ein Brief, wenn er sofort weiss, wohin. */
export const ROUND = 4;
/** Über manche denkt er länger nach: So gleicht keine Runde der vorigen. */
const THINKS = [0.2, 1, 0, 1.7, 0.5, 2.6], READS = 1.4, BLOCK = THINKS.reduce((sum, more) => sum + ROUND + more, 0);
const BUNDLE: V3 = [-17, 53, 33], /** Hier hält er den Brief, während er uns zuhört. */ RESTS: Key = { t: 0, at: [24, 62, 42], palm: [0.5, -0.1, -0.85], ahead: [-0.8, 0.1, -0.3] };
const wave = (time: number, period: number, shift = 0) => Math.sin((time / period + shift) * Math.PI * 2);

/** Der wievielte Brief, wie weit er damit ist (0 bis `ROUND`), und wie sehr er gerade überlegt. */
export function beat(time: number): { letter: number; t: number; thinks: number } {
  const block = Math.floor(time / BLOCK); let rest = time - block * BLOCK, n = 0;
  while (n < THINKS.length - 1 && rest >= ROUND + THINKS[n]) { rest -= ROUND + THINKS[n]; n += 1; }
  const more = THINKS[n]; return { letter: block * THINKS.length + n, t: Math.min(ROUND, rest < READS ? rest : Math.max(READS, rest - more)), thinks: more < 1.5 ? 0 : ease(rest, READS, READS + 0.5) * (1 - ease(rest, READS + more - 0.4, READS + more)) };
}
/** Die Stationen der rechten Hand. */
function keysFor(slot: V3, front: V3): Key[] {
  const into = normal([slot[0] - front[0], 0, slot[2] - front[2]]), inside = add(slot, [0, -1, 0]), flat: V3 = [0.15, -0.8, 0.5];
  return [
    { t: 0.5, at: add(BUNDLE, [11, 6, 5]), palm: [0.1, -1, 0], ahead: [-0.8, 0, 0.5] }, { t: 1.05, at: [23, 70, 47], palm: [0.62, 0.25, -0.75], ahead: [-0.78, 0.1, -0.6] }, { t: 1.7, at: [24, 71, 47], palm: [0.62, 0.25, -0.75], ahead: [-0.78, 0.12, -0.6] },
    { t: 2.25, at: front, palm: flat, ahead: into }, { t: 2.6, at: inside, palm: flat, ahead: into }, { t: 2.95, at: front, palm: [0.1, -0.8, 0.5], ahead: into }, { t: 3.5, at: [18, 66, 42], palm: [0, -1, 0], ahead: [-0.4, 0, 0.9] },
  ];
}
/** Zwischen den Stationen weich hindurch und in kleinen Bögen, am Ende wieder an den Anfang. */
function along(keys: readonly Key[], t: number): Key {
  const n = keys.findLastIndex((one) => one.t <= t), end = keys[keys.length - 1], a = n < 0 ? { ...end, t: end.t - ROUND } : keys[n], b = n === keys.length - 1 ? { ...keys[0], t: keys[0].t + ROUND } : keys[n + 1], k = ease(t, a.t, b.t), lift = 5 * Math.sin(Math.PI * k) * Math.min(1, length(sub(b.at, a.at)) / 24);
  return { t, at: add(between(a.at, b.at, k), [0, lift, 0]), palm: normal(between(a.palm, b.palm, k)), ahead: normal(between(a.ahead, b.ahead, k)) };
}

/** Hat er gerade einen Brief in der rechten Hand? */
export const holds = (time: number) => { const { t } = beat(time); return t > 0.5 && t < 2.62; };
/**
 * `slot` ist die Öffnung des Fachs, `front` die Stelle ein Stück davor. `rests` heisst, er hört uns zu:
 * Die Hand kommt an den Körper, und er schaut her. Seine Zeit soll dabei stehen bleiben.
 */
export function sorting(look: Look, time: number, { slot, front, rests = 0, on = 1, breath = time }: { slot: V3; front: V3; rests?: number; /** Fängt er gerade erst an, kommen die Hände weich dazu: 0 bis 1. */ on?: number; /** Läuft auch weiter, während er zuhört. */ breath?: number }) {
  const { pose } = look, { t, thinks } = beat(time), hand = along(keysFor(slot, front), t), busy = 1 - rests, puts = ease(t, 1.75, 2.3) * (1 - ease(t, 2.9, 3.4)) * busy, reads = ease(t, 0.7, 1.05) * (1 - ease(t, 1.7, 1.95)) * busy;
  Object.assign(pose, {
    hip: -2, hipX: 3.4 * puts - 1.2 * reads + 0.5 * wave(breath, 7.3), hips: -0.06 * puts, twist: 0.16 * puts, lean: 0.05 + 0.03 * puts, tilt: 0.1 * thinks,
    breath: 0.016 * wave(breath, 3.8), tailUp: 0.6, tailSide: -1, tailA: 0.7 * wave(breath, 3.3), tailB: 0.7 * wave(breath, 3.3, -0.16),
  });
  grasp(look, -1, add(BUNDLE, [0, 0.7 * wave(breath, 3.8), 0]), [0.1, 1, -0.2], [0.35, 0.16, 0.9], "steckt", { elbow: 0.8, share: on });
  const at = add(between(hand.at, RESTS.at, rests), times([0, 1.5, 0], thinks * busy)), wrist = grasp(look, 1, at, normal(between(hand.palm, RESTS.palm, rests)), normal(between(hand.ahead, RESTS.ahead, rests)), "blatt", { elbow: 0.55 - 0.3 * puts, share: on });
  if (on === 1) look.fixed = [null, wrist];
  // Erst schaut er auf den Stoss, dann auf den Brief, dann auf das Fach. Hört er zu, schaut er her.
  watch(pose, between(between([-6, 60, 36], [8, 74, 42], reads), add(slot, [0, 6, 0]), puts), busy); pose.nod += 0.04 * (1 - puts) * busy - 0.08 * thinks * busy;
  const shown = Math.atan2(Math.sin(pose.yaw), Math.cos(pose.yaw)); pose.turn -= clamp(shown, -0.9, 0.9) * 0.7 * rests;
  if (rests < 0.5) look.face = reads > 0.5 ? "arbeitet" : "bereit";
}
/** Der Stoss im Arm, und der Brief zwischen Daumen und Fingern. */
export function sortingProps(time: number, [left, right]: readonly [M4, M4]): { name: "buendel" | "brief"; model: M4 }[] {
  const pile = { name: "buendel" as const, model: chain(left, move(HOLD[0], HOLD[1] + 6, HOLD[2] + 1.5), turn(Math.PI / 2, 0, 0)) };
  return holds(time) ? [pile, { name: "brief" as const, model: chain(right, move(HOLD[0], HOLD[1] + 11, HOLD[2] - 2.2), turn(0, 0, Math.PI / 2)) }] : [pile];
}
