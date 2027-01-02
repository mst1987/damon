import { clamp, ease } from "@/figur3d/mathe";
import { canvas } from "@/wohnung/bilder";
import { INK, write } from "@/wohnung/bogen";
import { chance, type P2 } from "@/wohnung/pinsel";

/**
 * Was auf Damons Schirm läuft, wenn er spielt: ein Schlachtzug, Fussball, ein
 * Verlies und eine Taktikrunde. Alles selbst erfunden und selbst gezeichnet.
 * Jedes Spiel hat einen echten Ablauf: `advance` nimmt einen Stand und eine
 * Zeitspanne und gibt den nächsten Stand zurück, ohne den alten anzufassen; der
 * Zufall steckt im Stand. `feelOf` sagt, was er dabei mit Händen und Körper tut,
 * `paintGame` malt den Schirm, aus vorgemalten Teilen, damit es schnell geht.
 */
export type GameName = "schlachtzug" | "fussball" | "verlies" | "taktik";
/** Was gerade geschehen ist. `treffer` heisst: Er hat etwas abbekommen. `punkt` ist ein kleiner Erfolg, `tor` ein grosser mitten im Spiel. */
export type GameEvent = "links" | "rechts" | "treffer" | "punkt" | "tor" | "knapp" | "gewonnen" | "verloren";
export const GAMES: Record<GameName, { /** Was im Auswahlbild steht. */ title: string; /** Maus und Tastatur, oder der Controller. */ with: "maus" | "pad" }> = {
  schlachtzug: { title: "Schlachtzug", with: "maus" }, fussball: { title: "Fußball", with: "pad" }, verlies: { title: "Verlies", with: "maus" }, taktik: { title: "Taktikrunde", with: "maus" },
};
export const GAME_NAMES = Object.keys(GAMES) as GameName[];

type Base = {
  seed: number; /** Wie oft schon gewürfelt wurde. */ dice: number; /** Sekunden in dieser Partie, und was vom letzten Schritt übrig ist. */ time: number; rest: number;
  /** So lange ist sie vorbei, und wie sie ausging. */ over: number; result: "gewonnen" | "verloren" | "unentschieden" | null;
  events: GameEvent[]; /** Wohin er zieht (-1 bis 1) und wie knapp es ist (0 bis 1). */ lane: number; tight: number;
  /** Wo seine Maus auf der Unterlage ist (-1 bis 1), wie frisch der letzte Klick, und welche der Tasten W A S D unten sind. */ mouse: { x: number; y: number }; click: number; keys: readonly [number, number, number, number];
};
/** Was sein Körper vom Spiel mitbekommt. */
export type Feel = Pick<Base, "lane" | "tight" | "mouse" | "click" | "keys">;
export const feelOf = ({ lane, tight, mouse, click, keys }: Base): Feel => ({ lane, tight, mouse, click, keys });

/** Breite und Höhe, in denen gemalt wird. */
export const VIEW = { w: 768, h: 365 };
const STEP = 1 / 20, TAU = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t, towards = (at: number, goal: number, most: number) => at + clamp(goal - at, -most, most), soft = (at: number, goal: number, dt: number, rate: number) => at + (goal - at) * (1 - Math.exp(-dt * rate));
const wave = (time: number, period: number, shift = 0) => Math.sin((time / period + shift) * TAU);
const baseOf = (seed: number): Base => ({ seed, dice: 0, time: 0, rest: 0, over: -1, result: null, events: [], lane: 0, tight: 0, mouse: { x: 0, y: 0 }, click: 0, keys: [0, 0, 0, 0] });
/** Wie schwer es ihm diesmal gemacht wird (0 bis 1): Manche Partie ist leicht, manche geht verloren. */
const rough = (state: Base) => chance(state.seed * 5.91 + 1.37);
/** Würfeln: immer dieselbe Folge, solange der Anfang derselbe ist. */
const roll = (state: Base) => chance(state.seed * 13.7 + (state.dice += 1) * 0.731);
const ends = (state: Base, result: Base["result"]) => { if (state.over >= 0) return; state.over = 0; state.result = result; if (result === "gewonnen" || result === "verloren") state.events.push(result); };

// --- Malen: das Gemeinsame ------------------------------------------------------------------------------
type C = CanvasRenderingContext2D;
/** Ein Umriss durch diese Punkte, eckig oder rund. */
function trace(c: C, points: readonly P2[], round = false) {
  c.beginPath();
  if (!round) { points.forEach(([x, y], n) => (n ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); return; }
  const count = points.length, half = (a: P2, b: P2): P2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  c.moveTo(...half(points[count - 1], points[0])); points.forEach((at, n) => c.quadraticCurveTo(at[0], at[1], ...half(at, points[(n + 1) % count]))); c.closePath();
}
type Ink = { round?: boolean; width?: number; /** Wohin das Licht den Körper versetzt: Der Rest bleibt im Schatten. */ light?: P2 };
/** Ein Körper in Tusche: eine Farbe, ein harter Schatten, eine Kontur. */
function inked(c: C, points: readonly P2[], base: string, dark = "", { round = false, width = 3.5, light = [-5, -4] }: Ink = {}) {
  trace(c, points, round); c.fillStyle = dark || base; c.fill();
  if (dark) { c.save(); c.clip(); c.translate(...light); trace(c, points, round); c.fillStyle = base; c.fill(); c.restore(); trace(c, points, round); }
  if (width > 0) { c.strokeStyle = INK; c.lineWidth = width; c.lineJoin = "round"; c.stroke(); }
}
const oval = (x: number, y: number, rx: number, ry = rx, count = 12, turn = 0): P2[] => Array.from({ length: count }, (_, n): P2 => { const a = (n / count) * TAU, [u, v] = [Math.cos(a) * rx * 1.04, Math.sin(a) * ry * 1.04]; return [x + u * Math.cos(turn) - v * Math.sin(turn), y + u * Math.sin(turn) + v * Math.cos(turn)]; });
const box = (l: number, t: number, r: number, b: number): P2[] => [[l, t], [r, t], [r, b], [l, b]];
function stroke(c: C, points: readonly P2[], color: string, width: number) { c.beginPath(); points.forEach(([x, y], n) => (n ? c.lineTo(x, y) : c.moveTo(x, y))); c.strokeStyle = color; c.lineWidth = width; c.lineCap = c.lineJoin = "round"; c.stroke(); }
const fill = (c: C, color: string, l: number, t: number, r: number, b: number) => { c.fillStyle = color; c.fillRect(l, t, r - l, b - t); };
const disc = (c: C, color: string, x: number, y: number, rx: number, ry = rx) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); };
/** Was sich nicht bewegt, wird einmal gemalt und dann nur noch hingelegt. */
const made = new Map<string, HTMLCanvasElement>();
function part(key: string, w: number, h: number, draw: (c: C) => void): HTMLCanvasElement {
  let sheet = made.get(key); if (!sheet) { sheet = canvas(w, h); draw(sheet.getContext("2d")!); made.set(key, sheet); }
  return sheet;
}
/** Ein Balken mit dickem Rand; oben liegt ein heller Streifen. */
function gauge(c: C, l: number, t: number, w: number, h: number, share: number, color: string, back = "#2a2633") {
  fill(c, INK, l - 3, t - 3, l + w + 3, t + h + 3); fill(c, back, l, t, l + w, t + h); const r = l + w * clamp(share, 0, 1);
  if (r > l + 0.5) { fill(c, color, l, t, r, t + h); fill(c, "rgba(255,255,255,.32)", l, t, r, t + Math.max(2, h * 0.28)); }
}
/** Schrift mit Tuscherand, damit man sie auf allem liest. */
function shout(c: C, text: string, x: number, y: number, size: number, color: string, weight = 850) { write(c, "", 0, 0, { size, weight, color }); c.textAlign = "center"; c.lineJoin = "round"; c.strokeStyle = INK; c.lineWidth = Math.max(3, size * 0.2); c.strokeText(text, x, y); c.fillStyle = color; c.fillText(text, x, y); c.textAlign = "left"; }
/** Ein breites Band mit grosser Schrift: das Ende einer Partie. */
function banner(c: C, text: string, t: number, color: string, y = 176) {
  const open = ease(t, 0, 0.28), { w } = VIEW; c.save(); c.translate(0, y); c.transform(1, -0.035, 0, 1, 0, w * 0.0175); fill(c, INK, 0, -44 * open, w, 44 * open); fill(c, color, 0, -36 * open, w, 36 * open);
  if (open > 0.9) { write(c, "", 0, 0, { size: 62, weight: 850, color: INK }); c.textAlign = "center"; c.fillText(text, w / 2 - 30 * (1 - ease(t, 0.2, 0.5)), 22); c.textAlign = "left"; } c.restore();
}
const GOLD = "#ffc94a", PAPER = "#fffdf2", LIFE = "#e8432e", MANA = "#3f86e8", GREEN = "#58b368";

// --- Der Schlachtzug ------------------------------------------------------------------------------------
type Role = "schild" | "magie" | "schwert" | "bogen" | "heilung";
type Hero = { role: Role; home: P2; x: number; y: number; to: number; hp: number; next: number; swing: number };
type Pop = { x: number; y: number; t: number; text: string; color: string };
type Raid = Base & {
  game: "schlachtzug"; look: number;
  boss: { hp: number; hurt: number; next: number; slam: number; cast: { kind: "schlag" | "beben"; x: number; t: number; lasts: number } | null };
  heroes: Hero[]; skills: number[]; used: number; wait: number; chant: { t: number; lasts: number } | null; mana: number; bolts: { from: P2; to: P2; t: number; lasts: number; color: string }[]; pops: Pop[];
};
/** Er selbst ist der Zweite: in Rot. */
const MINE = 1, ZONE = 104, COOLS = [3, 7, 11, 16, 24, 38, 60], ROLES: readonly (readonly [Role, number, number])[] = [["schild", 384, 232], ["magie", 268, 282], ["schwert", 486, 240], ["bogen", 536, 290], ["heilung", 396, 300]];
const startRaid = (seed: number): Raid => ({
  ...baseOf(seed), game: "schlachtzug", look: Math.floor(chance(seed * 3.3) * 3), boss: { hp: 1, hurt: 0, next: 6, slam: 0, cast: null },
  heroes: ROLES.map(([role, x, y], n) => ({ role, home: [x, y], x, y: y + 60, to: x, hp: 1, next: 1 + 0.3 * n, swing: 0 })), skills: COOLS.map(() => 0), used: -1, wait: 1.6, chant: null, mana: 1, bolts: [], pops: [],
});
function stepRaid(s: Raid, dt: number) {
  const { boss, heroes } = s, me = heroes[MINE], up = heroes.filter(({ hp }) => hp > 0), dice = () => roll(s), fights = s.over < 0 && s.time > 1.4;
  const pop = (x: number, y: number, text: string, color: string) => { s.pops.push({ x, y, t: 0, text, color }); }, head: P2 = [384 + 40 * (dice() - 0.5), 130];
  const hits = (amount: number, x: number, color: string) => { boss.hp = Math.max(0, boss.hp - amount); boss.hurt = 1; pop(x, 128 + 30 * dice(), String(Math.round(amount * 700_000 + 90 * dice())), color); };
  const hurts = (hero: Hero, base: number) => { const amount = base * mix(0.8, 3.3, rough(s) ** 2); if (hero.hp <= 0) return; hero.hp = Math.max(0, hero.hp - amount); pop(hero.x, hero.y - 66, `-${Math.round(amount * 900)}`, "#ff8f7a"); if (hero === me) { s.events.push("treffer"); if (hero.hp > 0 && hero.hp < 0.3) s.events.push("knapp"); } };
  for (const one of s.pops) one.t += dt; s.pops = s.pops.filter(({ t }) => t < 1.1);
  for (const one of s.bolts) { one.t += dt; if (one.t >= one.lasts) hits(0.0034, one.to[0] + 40, one.color); } s.bolts = s.bolts.filter(({ t, lasts }) => t < lasts);
  boss.hurt = Math.max(0, boss.hurt - dt * 5); boss.slam = Math.max(0, boss.slam - dt * 1.6); s.click = Math.max(0, s.click - dt * 5); s.keys = [0, 0, 0, 0];
  for (const hero of heroes) {
    hero.swing = Math.max(0, hero.swing - dt * 3.2); hero.y = soft(hero.y, hero.home[1], dt, 2.4);
    if (hero.hp <= 0) continue;
    const far = hero.to - hero.x, most = 190 * dt; if (Math.abs(far) > 1 && hero === me) s.keys = far < 0 ? [0, 1, 0, 0] : [0, 0, 0, 1]; hero.x += clamp(far, -most, most);
    // Die anderen schlagen und schiessen im eigenen Takt; einer heilt.
    if (!fights || hero === me || boss.cast?.kind === "schlag") continue;
    hero.next -= dt; if (hero.next > 0) continue; hero.next = 1.1 + 0.7 * dice(); hero.swing = 1;
    if (hero.role === "heilung") { const weak = [...up].sort((a, b) => a.hp - b.hp)[0]; if (weak.hp < 0.96) { weak.hp = Math.min(1, weak.hp + 0.15); pop(weak.x, weak.y - 66, "+", "#8fe07f"); } }
    else if (hero.role === "bogen") s.bolts.push({ from: [hero.x, hero.y - 40], to: head, t: 0, lasts: 0.35, color: "#cfe86a" }); else hits(0.0021, hero.x, PAPER);
  }
  const { x: lane } = s.mouse; s.lane = soft(s.lane, clamp((me.to - me.x) / 60, -1, 1), dt, 9); s.tight = soft(s.tight, s.over >= 0 ? 0 : clamp(1.3 - 2.4 * me.hp, 0, 1) * 0.8 + (boss.hp < 0.12 ? 0.6 : 0) + (boss.cast?.kind === "schlag" ? 0.35 : 0), dt, 4);
  s.mouse = { x: soft(lane, 0.7 * wave(s.time, 3.7) * (0.4 + 0.6 * s.click), dt, 6), y: soft(s.mouse.y, 0.5 * wave(s.time, 2.9) * s.click, dt, 6) };
  if (!fights) return;
  // Seine eigenen Fähigkeiten: eine nach der anderen, die grosse Kugel muss er erst sprechen.
  s.skills = s.skills.map((left) => Math.max(0, left - dt)); s.mana = Math.min(1, s.mana + 0.02 * dt); s.wait -= dt;
  const shoots = (color: string) => { me.swing = 1; s.bolts.push({ from: [me.x + 14, me.y - 58], to: head, t: 0, lasts: 0.42, color }); };
  if (s.chant) { s.chant.t += dt; if (Math.abs(me.to - me.x) > 4) s.chant = null; else if (s.chant.t >= s.chant.lasts) { s.chant = null; shoots("#ff9a3c"); hits(0.004, 384, GOLD); } }
  else if (me.hp > 0 && s.wait <= 0) {
    const ready = s.skills.flatMap((left, n) => (left === 0 ? [n] : [])), n = ready.length ? ready[Math.floor(dice() ** 1.6 * ready.length)] : -1; s.wait = 1.1 + 0.5 * dice();
    if (n >= 0) { s.used = n; s.click = 1; s.skills[n] = COOLS[n]; s.mana = Math.max(0.1, s.mana - 0.05); if (n % 3 === 0) s.chant = { t: 0, lasts: 1.5 }; else if (n === 4) { me.hp = Math.min(1, me.hp + 0.35); pop(me.x, me.y - 70, "+", "#8fe07f"); } else shoots(["#ff9a3c", "#8fd8ff", "#c79bff"][n % 3]); }
  }
  // Der Gegner holt aus: Wer im Kreis steht, muss zur Seite. Oder er stampft, dann trifft es alle.
  if (boss.cast) {
    const { cast } = boss; cast.t += dt;
    if (cast.t >= cast.lasts) { boss.cast = null; boss.slam = 1; for (const hero of up) { if (cast.kind === "beben") hurts(hero, 0.1 + 0.16 * dice()); else if (Math.abs(hero.x - cast.x) < ZONE) hurts(hero, hero.role === "schild" ? 0.16 : 0.42); hero.to = hero.home[0]; } boss.next = 5 + 4 * dice(); }
  } else if ((boss.next -= dt) <= 0) {
    const kind = dice() < 0.68 ? "schlag" : "beben", x = dice() < 0.6 ? me.home[0] + 24 : 500; boss.cast = { kind, x, t: 0, lasts: kind === "schlag" ? 2.3 : 1.6 };
    if (kind === "schlag") for (const hero of up) { if (Math.abs(hero.x - x) > ZONE || (hero.role === "schild" && dice() < 0.5)) continue; if (dice() < (hero === me ? 0.22 : 0.16)) continue; const side = hero.x < x ? -1 : 1, off = side * (ZONE + 18 + 20 * dice()), to = x + off < 110 || x + off > 660 ? x - off : x + off; hero.to = to; if (hero === me) s.events.push(to < hero.x ? "links" : "rechts"); }
  }
  if (boss.hp < 0.12 && boss.hp + 0.02 > 0.12 && s.tight < 0.55 && s.dice % 7 === 0) s.events.push("knapp");
  if (boss.hp <= 0) { boss.cast = s.chant = null; boss.slam = 0; ends(s, "gewonnen"); } else if (me.hp <= 0) { boss.cast = s.chant = null; ends(s, "verloren"); }
}

const STONE = [["#8f86b8", "#5d5487", "#ffb13c"], ["#a3b565", "#66783f", "#ffe066"], ["#8fb4cf", "#54789c", "#ff7fb0"]] as const, ROBES: Record<Role, readonly [string, string]> = { schild: ["#5b8fd6", "#3560a3"], magie: ["#f04a31", "#a82a1a"], schwert: ["#f0a63c", "#b06f1d"], bogen: ["#62b36c", "#3a7d48"], heilung: ["#fff3d6", "#cdb98c"] };
/** Die Halle: Pfeiler, Bögen, ein heller Platz in der Mitte. */
const hall = (look: number) => part(`halle${look}`, VIEW.w, VIEW.h, (c) => {
  const [far, wall, floor, pale, line] = ([["#2b2850", "#3d3970", "#6a63a0", "#8781bd", "#4b4681"], ["#21413c", "#2f5a50", "#6f8a62", "#90a87c", "#4d6a4b"], ["#213a5c", "#2f5480", "#6d93b8", "#93b5d3", "#4b7299"]] as const)[look];
  fill(c, far, 0, 0, 768, 365);
  for (let n = 0; n < 5; n += 1) { const x = -20 + n * 202; inked(c, [[x + 40, 214], [x + 40, 90], [x + 62, 46], [x + 101, 26], [x + 140, 46], [x + 162, 90], [x + 162, 214]], n % 2 ? "#181531" : "#1d1a3b", "", { width: 3 }); }
  for (let n = 0; n < 5; n += 1) { const x = -18 + n * 200; inked(c, box(x, -6, x + 42, 216), wall, far, { light: [-13, 0], width: 3.5 }); inked(c, box(x - 7, 196, x + 49, 222), wall, far, { light: [-13, -4] }); inked(c, box(x - 7, -8, x + 49, 18), wall, far, { light: [-13, -4] }); }
  inked(c, [[-10, 214], [778, 214], [778, 375], [-10, 375]], floor, "", { width: 4 });
  trace(c, oval(384, 284, 330, 84, 28), true); c.fillStyle = pale; c.fill(); c.strokeStyle = line; c.lineWidth = 4; c.stroke(); trace(c, oval(384, 284, 262, 64, 28), true); c.lineWidth = 2; c.stroke();
  for (let n = 0; n < 15; n += 1) { const a = (n / 15) * TAU; stroke(c, [[384 + Math.cos(a) * 262, 284 + Math.sin(a) * 64], [384 + Math.cos(a) * 330, 284 + Math.sin(a) * 84]], line, 2); }
  for (const x of [84, 684]) { inked(c, [[x - 22, 236], [x + 22, 236], [x + 12, 258], [x - 12, 258]], "#57506f", "#35304c", { width: 3 }); inked(c, box(x - 6, 256, x + 6, 290), "#57506f", "#35304c", { width: 3 }); }
});
const flame = (n: number) => part(`flamme${n}`, 48, 60, (c) => { const k = [0, 4, -4][n]; inked(c, [[8, 56], [4, 36], [14 + k, 20], [22 - k, 2], [34 + k, 20], [44, 36], [40, 56]], "#ff9a3c", "", { round: true, width: 3 }); trace(c, [[16, 56], [15, 40], [24 + k / 2, 22], [33, 40], [32, 56]], true); c.fillStyle = "#ffe48a"; c.fill(); });
/** Der Riese aus Stein, in Stücken: Leib mit Kopf, und ein Arm. */
const giant = (look: number, angry: boolean) => part(`riese${look}${angry}`, 300, 262, (c) => {
  const [base, dark, glow] = STONE[look]; c.translate(0, 26);
  for (const side of [-1, 1]) { const x = 150 + side * 42; inked(c, [[x - 30, 172], [x + 28, 168], [x + 34, 226], [x - 34, 230]], base, dark, { width: 5 }); }
  inked(c, [[62, 92], [96, 58], [150, 48], [206, 58], [240, 94], [226, 158], [186, 196], [116, 196], [76, 160]], base, dark, { width: 6, light: [-20, -12] });
  // Risse, in denen es glimmt
  for (const crack of [[[120, 112], [142, 128], [134, 148], [158, 170]], [[182, 108], [166, 124], [178, 142]], [[98, 124], [108, 140]]] as const) { stroke(c, crack, INK, 11); stroke(c, crack, glow, 5); }
  inked(c, [[104, 62], [108, 24], [132, 8], [168, 8], [192, 24], [196, 62], [172, 86], [128, 86]], base, dark, { width: 6, light: [-14, -8] });
  for (const side of [-1, 1]) inked(c, [[150 + side * 36, 22], [150 + side * 62, 6], [150 + side * 74, -22], [150 + side * 84, 12], [150 + side * 52, 44]], "#efe6d2", "#b7a988", { width: 5, light: [-4, -4] });
  for (const side of [-1, 1]) { const x = 150 + side * 20; inked(c, angry ? [[x - side * 13, 50], [x + side * 15, 34], [x + side * 13, 56]] : [[x - 12, 42], [x + 12, 42], [x + 9, 55], [x - 9, 55]], glow, "", { width: 4 }); }
  inked(c, [[128, 68], [172, 68], [166, angry ? 84 : 76], [134, angry ? 84 : 76]], angry ? glow : INK, "", { width: 4 });
});
const fist = (look: number) => part(`faust${look}`, 120, 190, (c) => {
  const [base, dark, glow] = STONE[look];
  inked(c, [[30, 20], [62, 8], [92, 26], [94, 62], [70, 84], [36, 78], [22, 50]], base, dark, { width: 6, light: [-12, -8] }); inked(c, [[40, 72], [80, 72], [84, 122], [38, 122]], dark, "", { width: 5 });
  inked(c, [[20, 120], [44, 104], [84, 106], [104, 126], [102, 164], [78, 182], [38, 180], [16, 156]], base, dark, { width: 6, light: [-14, -9] }); for (const x of [44, 64, 84]) stroke(c, [[x, 150], [x + 1, 172]], INK, 4); stroke(c, [[36, 126], [58, 134]], INK, 9); stroke(c, [[36, 126], [58, 134]], glow, 4);
});
/** Die Helden von hinten: am Umhang und an dem, was sie tragen, erkennt man sie. */
const hero = (role: Role) => part(`held-${role}`, 84, 92, (c) => {
  const [base, dark] = ROBES[role], skin = "#4b4341", o = { width: 3.5 } as const;
  for (const x of [32, 48]) inked(c, box(x - 6, 70, x + 6, 86), "#4a3a5c", "", o);
  if (role === "bogen") { stroke(c, [[68, 18], [78, 46], [68, 76]], INK, 9); stroke(c, [[68, 18], [78, 46], [68, 76]], "#c98d4f", 4); stroke(c, [[68, 18], [68, 76]], PAPER, 1.5); }
  if (role === "magie" || role === "heilung") { stroke(c, [[67, 18], [66, 82]], INK, 8); stroke(c, [[67, 18], [66, 82]], "#b98549", 4); inked(c, oval(67, 14, 8), role === "magie" ? "#8fd8ff" : GOLD, "", { round: true, width: 3.5 }); }
  if (role === "schwert") { inked(c, [[62, 6], [70, 2], [74, 10], [66, 58], [58, 56]], "#eef4fa", "#a9bccb", { width: 3.5, light: [-4, 0] }); stroke(c, [[54, 56], [72, 60]], INK, 8); stroke(c, [[54, 56], [72, 60]], GOLD, 3.5); }
  inked(c, [[22, 40], [40, 32], [58, 40], [66, 78], [40, 83], [14, 78]], base, dark, { width: 4, light: [-9, -2] });
  inked(c, oval(40, 24, 15, 15), role === "schwert" || role === "schild" ? "#dbe5ef" : skin, role === "schwert" || role === "schild" ? "#9db2c6" : "", { round: true, width: 4 });
  if (role === "magie") inked(c, [[14, 24], [30, 15], [36, 1], [52, -4], [48, 14], [66, 23], [40, 31]], base, dark, { width: 4, light: [-7, -2] });
  if (role === "bogen") inked(c, [[24, 30], [24, 12], [40, 4], [56, 12], [57, 30], [40, 36]], base, dark, { width: 4, light: [-7, -2] });
  if (role === "heilung") stroke(c, [[26, 18], [40, 13], [54, 18]], GOLD, 5);
  if (role === "schild") { inked(c, [[-2, 38], [14, 32], [30, 38], [29, 62], [14, 76], [-1, 62]].map(([x, y]): P2 => [x + 4, y]), "#eef4fa", "#a9bccb", { width: 4, light: [-6, -3] }); stroke(c, [[18, 42], [18, 64]], base, 6); stroke(c, [[9, 52], [27, 52]], base, 6); stroke(c, [[33, 9], [40, 2], [47, 9]], LIFE, 6); }
});
/** Die Bilder in der Leiste. */
const skill = (n: number) => part(`zauber${n}`, 42, 42, (c) => {
  fill(c, INK, 0, 0, 42, 42); fill(c, ["#b5391f", "#255f96", "#6a3fa0", "#a8561b", "#2f7d4a", "#31405e", "#8c2f5c"][n], 3, 3, 39, 39); fill(c, "rgba(255,255,255,.2)", 3, 3, 39, 8);
  const o = { width: 2.5 } as const;
  if (n === 0) { inked(c, [[10, 32], [8, 20], [17, 15], [22, 6], [28, 15], [34, 22], [31, 34], [20, 37]], "#ffb14a", "", { ...o, round: true }); disc(c, "#fff0b0", 21, 28, 5, 6); }
  if (n === 1) for (const a of [0, 1, 2]) stroke(c, [[21 - 13 * Math.cos(a * 1.047), 22 - 13 * Math.sin(a * 1.047)], [21 + 13 * Math.cos(a * 1.047), 22 + 13 * Math.sin(a * 1.047)]], "#cfefff", 4);
  if (n === 2) inked(c, [[24, 6], [12, 24], [20, 24], [16, 37], [31, 18], [22, 18]], "#ffe066", "", o);
  if (n === 3) { for (const r of [14, 8]) { c.beginPath(); c.arc(21, 22, r, 0.3, 5.2); c.strokeStyle = "#ffd98a"; c.lineWidth = 4; c.stroke(); } }
  if (n === 4) { fill(c, PAPER, 17, 10, 26, 34); fill(c, PAPER, 9, 18, 34, 26); }
  if (n === 5) inked(c, [[21, 7], [34, 12], [32, 26], [21, 36], [10, 26], [8, 12]], "#9fc4ec", "#5f86b5", o);
  if (n === 6) inked(c, [[21, 6], [25, 17], [36, 18], [27, 25], [30, 36], [21, 29], [12, 36], [15, 25], [6, 18], [17, 17]], "#ffd3e6", "", o);
});
/** Was über der Halle steht, wenn es losgeht: die Rahmen, leer. */
const KEYS_X = 222, KEYS_Y = 316;
function paintRaid(c: C, s: Raid) {
  const { boss, heroes, time, look } = s, { cast } = boss, me = heroes[MINE], beat = Math.floor(time * 7), gone = s.result === "gewonnen" ? ease(s.over, 0.1, 1.4) : 0;
  c.drawImage(hall(look), 0, 0); for (const [n, x] of [84, 684].entries()) c.drawImage(flame((beat + n) % 3), x - 24, 182);
  // Die Warnung am Boden
  if (cast?.kind === "schlag") { const k = clamp(cast.t / cast.lasts, 0, 1); trace(c, oval(cast.x, 284, ZONE, 42, 20), true); c.fillStyle = "rgba(232,67,46,.5)"; c.fill(); c.strokeStyle = "#ffe48a"; c.lineWidth = 4; c.stroke(); trace(c, oval(cast.x, 284, ZONE * k, 42 * k, 20), true); c.fillStyle = "rgba(255,138,60,.75)"; c.fill(); }
  // Der Riese: holt aus, schlägt zu, zuckt, und sackt am Ende in sich zusammen.
  const shake = boss.hurt > 0.5 ? 3 * (beat % 2 ? 1 : -1) : 0, heave = cast ? ease(cast.t / cast.lasts, 0, 0.7) : 0, drop = boss.slam ** 2, low = 8 * drop + 3 * wave(time, 2.6) + 290 * gone, reach = cast?.kind === "beben" || boss.slam > 0 ? 1 : 0.4;
  c.save(); if (gone > 0) { c.beginPath(); c.rect(0, 0, VIEW.w, 246); c.clip(); }
  for (const side of [-1, 1]) { const strikes = cast?.kind !== "schlag" || (cast.x < 384 ? side < 0 : side > 0), lift = heave * (strikes ? 1 : reach); c.save(); c.translate(384 + side * 95 + shake, 106 + low - 12 * lift); c.scale(-side * 0.9, 0.9); c.rotate(-0.08 + 0.04 * wave(time, 2.6, 0.2) + 2.35 * lift - 0.45 * drop); c.drawImage(fist(look), -60, -30); c.restore(); }
  c.drawImage(giant(look, cast !== null || boss.slam > 0), 249 + shake, 22 + low - 7 * heave, 270, 236); c.restore();
  if (gone > 0) for (let n = 0; n < 9; n += 1) disc(c, n % 2 ? "#d8d2e6" : "#b9b1cf", 270 + n * 28 + 10 * wave(n, 2.7), 236 - 26 * Math.sin(Math.min(1, gone) * Math.PI) * chance(n), 26 * (1 - 0.6 * gone), 15 * (1 - 0.6 * gone));
  if (gone >= 1) {
    // Da bleibt eine Kiste stehen, der Deckel ist schon offen.
    const k = ease(s.over, 1.4, 1.8); disc(c, "rgba(20,19,28,.34)", 384, 246, 62, 9); inked(c, [[334, 206], [330, 206 - 30 * k], [384, 196 - 44 * k], [438, 206 - 30 * k], [434, 206]], "#8f5a29", "", { width: 4 });
    for (const [n, x] of [352, 372, 394, 416].entries()) inked(c, oval(x, 202 - 7 * k - 4 * Math.abs(wave(time, 1.3, n / 4)), 12), n % 2 ? "#ffe48a" : GOLD, "", { width: 3 }); inked(c, box(332, 206, 436, 246), "#c98d4f", "#8f5a29", { width: 4, light: [-14, -5] }); inked(c, box(376, 200, 392, 220), GOLD, "", { width: 3 });
  }
  if (boss.slam > 0.3) { const r = 1.2 - boss.slam; c.strokeStyle = "#fff4cf"; c.lineWidth = 7 * boss.slam; c.beginPath(); c.ellipse(384, 262, 130 + 260 * r, 26 + 60 * r, 0, 0, TAU); c.stroke(); }
  for (const one of [...heroes].sort((a, b) => a.y - b.y)) {
    const { role, x, y, hp, swing, to } = one, runs = Math.abs(to - x) > 2, hop = runs ? 5 * Math.abs(wave(time, 0.34)) : s.result === "gewonnen" ? 16 * Math.abs(wave(time + x, 0.7)) : 1.5 * wave(time, 1.7, x / 99); disc(c, "rgba(20,19,28,.34)", x, y, 25, 7);
    c.save(); c.translate(x, y - hop); if (hp <= 0) { c.globalAlpha = 0.6; c.rotate(-1.45); } else c.rotate((runs ? Math.sign(to - x) * 0.14 : 0) + 0.16 * swing); c.drawImage(hero(role), -40, -84); c.restore();
    if (swing > 0.25 && (role === "schwert" || role === "schild")) { c.strokeStyle = PAPER; c.lineWidth = 8 * swing; c.lineCap = "round"; c.beginPath(); c.arc(x, y - 52, 36, -2.5 + 1.6 * (1 - swing), -1 + 1.6 * (1 - swing)); c.stroke(); }
    if (one === me && hp > 0) { c.fillStyle = GOLD; trace(c, [[x - 9, y - 104 - hop], [x + 9, y - 104 - hop], [x, y - 92 - hop]]); c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke(); }
  }
  if (s.chant) { const k = s.chant.t / s.chant.lasts; disc(c, INK, me.x + 27, me.y - 74, 7 + 11 * k); disc(c, "#ff9a3c", me.x + 27, me.y - 74, 4 + 10 * k); disc(c, "#fff0b0", me.x + 25, me.y - 77, 1 + 5 * k); }
  for (const { from, to, t, lasts, color } of s.bolts) { const k = t / lasts, x = mix(from[0], to[0], k), y = mix(from[1], to[1], k) - 34 * Math.sin(k * Math.PI), dx = (to[0] - from[0]) * 0.14, dy = (to[1] - from[1]) * 0.14; stroke(c, [[x - dx, y - dy], [x, y]], INK, 17); stroke(c, [[x - dx, y - dy], [x, y]], color, 10); disc(c, "#fff7d8", x, y, 5); }
  for (const { x, y, t, text, color } of s.pops) shout(c, text, x, y - 34 * ease(t, 0, 0.9), (text === "+" ? 34 : 21) * (1 + 0.5 * (1 - ease(t, 0, 0.16))), color);
  // Die Anzeigen: oben der Gegner, links die Gruppe, unten seine Leiste
  gauge(c, 206, 12, 356, 20, boss.hp, LIFE); write(c, ["Der Steinriese", "Der Moosriese", "Der Eisriese"][look], 216, 28, { size: 17, weight: 800, color: "#fff" }); write(c, `${Math.ceil(boss.hp * 100)} %`, 506, 28, { size: 17, weight: 800, color: "#fff" });
  if (cast) { gauge(c, 264, 42, 240, 11, cast.t / cast.lasts, "#ffab3d"); }
  heroes.forEach(({ hp, role }, n) => { gauge(c, 14, 14 + n * 25, 92, 15, hp, hp < 0.3 ? "#ff6a4f" : ROBES[role][0]); if (n === MINE) { c.fillStyle = GOLD; trace(c, [[114, 14 + n * 25], [124, 21.5 + n * 25], [114, 29 + n * 25]]); c.fill(); } });
  disc(c, INK, 712, 54, 46); disc(c, "#8fa873", 712, 54, 41); disc(c, "#b9c99a", 712, 56, 27, 24); disc(c, LIFE, 712, 42, 7); heroes.forEach((one, n) => { if (one.hp > 0) disc(c, n === MINE ? GOLD : PAPER, 712 + (one.x - 384) * 0.11, 66 + (one.y - 270) * 0.24, n === MINE ? 4.5 : 3.5); });
  fill(c, INK, KEYS_X - 7, KEYS_Y - 7, KEYS_X + 7 * 46 + 3, VIEW.h);
  s.skills.forEach((left, n) => {
    const x = KEYS_X + n * 46, share = left / COOLS[n]; c.drawImage(skill(n), x, KEYS_Y);
    if (left > 0) { c.save(); c.beginPath(); c.rect(x + 3, KEYS_Y + 3, 36, 36); c.clip(); c.fillStyle = "rgba(15,13,24,.72)"; c.beginPath(); c.moveTo(x + 21, KEYS_Y + 21); c.arc(x + 21, KEYS_Y + 21, 32, -Math.PI / 2 + TAU * (1 - share), TAU * 0.75); c.fill(); c.restore(); if (left > 1.2) shout(c, String(Math.ceil(left)), x + 21, KEYS_Y + 28, 19, "#fff"); }
    if (s.used === n && s.click > 0) { c.strokeStyle = "#fff6c8"; c.lineWidth = 4; c.strokeRect(x + 1, KEYS_Y + 1, 40, 40); }
  });
  gauge(c, 62, 334, 138, 15, me.hp, LIFE); gauge(c, 566, 334, 138, 15, s.mana, MANA);
  if (s.chant) gauge(c, 296, 292, 176, 11, s.chant.t / s.chant.lasts, GOLD);
  if (s.over > 0.9) { if (s.result === "gewonnen") banner(c, "Geschafft!", s.over - 0.9, GOLD, 92); else banner(c, "Nochmal von vorn", s.over - 0.9, "#b9b3c9"); }
}

// --- Fussball -------------------------------------------------------------------------------------------
type Player = { x: number; y: number; vx: number; vy: number; team: 0 | 1; role: number; run: number };
type Football = Base & {
  game: "fussball"; kit: number; score: [number, number]; minute: number; half: 1 | 2; players: Player[]; /** Wer sie am Fuss hat; -1: Sie ist unterwegs. */ holder: number;
  ball: { x: number; y: number; z: number; spin: number }; flight: { from: P2; to: P2; t: number; lasts: number; high: number; next: number; shot: "tor" | "gehalten" | "daneben" | null } | null;
  think: number; still: { kind: "anstoss" | "tor" | "pause"; t: number; team: 0 | 1 } | null; camera: number; mine: number;
};
/** Das Feld ist 100 lang und 64 breit. Der Torwart zuerst: wie weit vorn, wie weit rechts. Die anderen stehen anders, sonst liefen alle zu zweit. */
const FIELD = { long: 100, wide: 64, k: 13, ky: 3.72, top: 102 }, SIDE = 11, FORMATIONS: readonly (readonly P2[])[] = [[[0.03, 0.5], [0.22, 0.14], [0.17, 0.38], [0.17, 0.62], [0.22, 0.86], [0.42, 0.26], [0.35, 0.5], [0.42, 0.74], [0.63, 0.16], [0.66, 0.48], [0.63, 0.84]], [[0.03, 0.5], [0.25, 0.1], [0.2, 0.34], [0.2, 0.68], [0.26, 0.93], [0.47, 0.06], [0.42, 0.4], [0.43, 0.62], [0.48, 0.92], [0.69, 0.34], [0.73, 0.64]]];
const ahead = (half: 1 | 2, team: 0 | 1) => ((team === 0) === (half === 1) ? 1 : -1), homeOf = (role: number, way: number, team: 0 | 1): P2 => { const [x, y] = FORMATIONS[team][role]; return [way > 0 ? x * 100 : 100 - x * 100, way > 0 ? y * 64 : 64 - y * 64]; };
function startFootball(seed: number): Football {
  const players = ([0, 1] as const).flatMap((team) => FORMATIONS[team].map((_, role): Player => { const [x, y] = homeOf(role, ahead(1, team), team); return { x: ahead(1, team) > 0 ? Math.min(x, 49) : Math.max(x, 51), y, vx: 0, vy: 0, team, role, run: role * 0.37 }; }));
  return { ...baseOf(seed), game: "fussball", kit: Math.floor(chance(seed * 7.7) * 3), score: [0, 0], minute: 0, half: 1, players, holder: -1, ball: { x: 50, y: 32, z: 0, spin: 0 }, flight: null, think: 0, still: { kind: "anstoss", t: 0, team: 0 }, camera: 50, mine: 9 };
}
function stepFootball(s: Football, dt: number) {
  const { players, ball } = s, dice = () => roll(s), way = (team: 0 | 1) => ahead(s.half, team), far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  s.click = Math.max(0, s.click - dt * 6); const seen = s.camera; s.camera = soft(s.camera, clamp(ball.x + (s.holder >= 0 ? 5 * way(players[s.holder].team) : 0), 27, 73), dt, 2.6);
  s.lane = soft(s.lane, clamp((s.camera - seen) / dt / 9, -1, 1), dt, 5); s.tight = soft(s.tight, s.over >= 0 ? 0 : s.flight?.shot ? 1 : s.minute > 78 && Math.abs(s.score[0] - s.score[1]) < 2 ? 0.6 : 0, dt, s.flight?.shot ? 12 : 2);
  const kicks = (to: P2, next: number, shot: NonNullable<Football["flight"]>["shot"], speed: number, high: number) => { const long = Math.hypot(to[0] - ball.x, to[1] - ball.y); s.flight = { from: [ball.x, ball.y], to, t: 0, lasts: 0.3 + long / speed, high, next, shot }; s.holder = -1; };
  // Wer wohin will: jeder hält seinen Platz und rückt mit dem Ball, der Nächste stört.
  const still = s.still, rests = s.over >= 0 || still?.kind === "pause", chaser = players.reduce<Player | null>((best, one) => (s.holder < 0 || one.team === players[s.holder].team || one.role === 0 ? best : !best || far(one, ball) < far(best, ball) ? one : best), null);
  players.forEach((one, n) => {
    const go = way(one.team), [hx, hy] = homeOf(one.role, go, one.team); let x = one.role === 0 ? hx + go * clamp((ball.x - hx) * go * 0.06, 0, 5) : clamp(hx + (ball.x - 50) * 0.46, 3, 97), y = one.role === 0 ? 32 + clamp((ball.y - 32) * 0.22, -5, 5) : hy + (ball.y - 32) * 0.22 + 2.5 * wave(s.time + n * 3.1, 7), most = 8;
    if (rests) { x = one.x; y = one.y; } else if (still?.kind === "tor") { if (one.team === still.team && one.role > 4) { x = ball.x - go * (8 + (n % 3) * 2.6); y = 32 + ((n % 5) - 2) * 4.4; most = 10; } else { x = one.x; y = one.y; } }
    else if (still) { x = go > 0 ? Math.min(hx, 48) : Math.max(hx, 52); y = hy; if (one.role === 9 && one.team === still.team) [x, y] = [50 - go * 1.2, 32]; most = 22; }
    else if (n === s.holder) { const open = Math.abs((go > 0 ? 97 : 3) - one.x); x = one.x + go * 9; y = one.y + clamp((32 - one.y) * (open < 30 ? 0.5 : 0.08), -6, 6) + 4 * wave(s.time, 1.9, n); most = 8.6; }
    else if (s.flight?.next === n) { [x, y] = s.flight.to; most = 15; } else if (one === chaser) { x = ball.x - way(players[s.holder].team) * -1.6; y = ball.y; most = 9.6; }
    // Niemand steht in einem anderen.
    if (!rests && n !== s.holder && one.role > 0) for (const other of players) { const near = Math.hypot(one.x - other.x, (one.y - other.y) * 0.6); if (other !== one && near < 3) { x += ((one.x - other.x + 0.01 * (n - 9)) / (near + 0.3)) * 2.4; y += ((one.y - other.y) / (near + 0.3)) * 1.6; } }
    const dx = x - one.x, dy = y - one.y, d = Math.hypot(dx, dy), speed = Math.min(most, d * 3); one.vx = soft(one.vx, d > 0.1 ? (dx / d) * speed : 0, dt, 6); one.vy = soft(one.vy, d > 0.1 ? (dy / d) * speed : 0, dt, 6); one.x += one.vx * dt; one.y += one.vy * dt; one.run += Math.hypot(one.vx, one.vy) * dt * 0.34;
  });
  if (s.holder >= 0) { const one = players[s.holder]; ball.x = soft(ball.x, one.x + way(one.team) * (1.1 + 0.5 * Math.max(0, wave(one.run, 1))), dt, 16); ball.y = soft(ball.y, one.y + 0.5, dt, 16); ball.z = 0; ball.spin += one.vx * dt; if (one.team === 0) s.mine = s.holder; }
  if (s.over >= 0) return;
  if (still) {
    still.t += dt; if (still.kind === "anstoss" && still.t > 1.5) { s.still = null; s.holder = (still.team ? SIDE : 0) + 9; s.think = 0.5; }
    if (still.kind === "tor" && still.t > 3.6) { s.still = { kind: "anstoss", t: 0, team: still.team ? 0 : 1 }; Object.assign(ball, { x: 50, y: 32, z: 0 }); }
    if (still.kind === "pause" && still.t > 3) { s.half = 2; s.still = { kind: "anstoss", t: 0, team: 1 }; Object.assign(ball, { x: 50, y: 32, z: 0 }); }
    return;
  }
  s.minute += dt * 0.34;
  if (s.minute >= 90) return ends(s, s.score[0] > s.score[1] ? "gewonnen" : s.score[0] < s.score[1] ? "verloren" : "unentschieden");
  if (s.minute >= 45 && s.half === 1 && !s.flight) { s.still = { kind: "pause", t: 0, team: 0 }; return; }
  if (s.flight) {
    const { flight } = s; flight.t += dt; const k = Math.min(1, flight.t / flight.lasts); ball.x = mix(flight.from[0], flight.to[0], k); ball.y = mix(flight.from[1], flight.to[1], k); ball.z = flight.high * 4 * k * (1 - k) + (flight.shot ? 1.2 * k : 0); ball.spin += 20 * dt; if (k < 1) return;
    s.flight = null; const { shot, next } = flight;
    if (shot === "tor") { const team: 0 | 1 = ball.x > 50 === (way(0) > 0) ? 0 : 1; s.score[team] += 1; s.still = { kind: "tor", t: 0, team }; s.events.push(team === 0 ? "tor" : "treffer"); return; }
    s.holder = next; s.think = shot ? 1.5 : 0.5 + 0.9 * dice(); return;
  }
  const one = players[s.holder], go = way(one.team), goal = go > 0 ? 100 : 0, open = Math.abs(goal - one.x); s.think -= dt; if (s.think > 0) return;
  const foes = players.flatMap((other, n) => (other.team !== one.team ? [n] : [])), nearest = (x: number, y: number, list: readonly number[]) => list.reduce((best, n) => (Math.hypot(players[n].x - x, players[n].y - y) < Math.hypot(players[best].x - x, players[best].y - y) ? n : best));
  if (one.role > 0 && open < 24 && (open < 12 || dice() < 0.45)) {
    const luck = dice() + (one.team === 0 ? 0.05 : -0.03), shot = luck > 0.8 ? "tor" : luck > 0.27 ? "gehalten" : "daneben", y = shot === "daneben" ? 32 + (dice() < 0.5 ? -1 : 1) * (7.5 + 2 * dice()) : 32 + 8 * (dice() - 0.5);
    s.events.push("knapp"); s.click = 1; return kicks([goal + go * (shot === "tor" ? 1.6 : shot === "daneben" ? 2.5 : -2), y], one.team === 0 ? SIDE : 0, shot, 46, 1.6);
  }
  if (one.role > 0 && open > 20 && dice() < 0.3) { s.think = 0.5; return; }
  const mates = players.flatMap((other, n) => { const d = far(other, one); return other.team === one.team && n !== s.holder && other.role > 0 && d > 7 && d < (one.role ? 32 : 52) ? [n] : []; }); if (!mates.length) { s.think = 0.4; return; }
  const value = mates.map((n) => (players[n].x - one.x) * go * 0.55 - Math.abs(far(players[n], one) - 17) * 0.5 + 15 * dice()), to = mates[value.indexOf(Math.max(...value))], mate = players[to], spot: P2 = [clamp(mate.x + mate.vx * 0.4 + go * 2, 3, 97), clamp(mate.y + mate.vy * 0.4, 3, 61)], long = Math.hypot(spot[0] - ball.x, spot[1] - ball.y), lost = dice() < 0.13 + 0.006 * long;
  if (one.team === 0) { s.click = 1; if (Math.abs(spot[0] - ball.x) > 8) s.events.push(spot[0] < ball.x ? "links" : "rechts"); }
  kicks(spot, lost ? nearest(...spot, foes) : to, null, 34, long > 24 ? 5 : 0.3);
}

/** Ein Spieler: Stand und drei Bilder vom Laufen, dazu einmal Jubeln. Nach links wird gespiegelt. */
const KITS = [["#3f7fe0", "#2553a0", "#fffdf2"], ["#f5b730", "#b97f16", "#31405e"], ["#fffdf2", "#cfc9bd", "#31405e"]] as const;
const runner = (kit: number, pose: number, keeper: boolean, left: boolean) => part(`spieler${kit}.${pose}.${keeper}.${left}`, 48, 56, (c) => {
  const [base, dark, shorts] = keeper ? (kit < 0 ? ["#3fbf9a", "#26806a", "#26233a"] : ["#b58cf0", "#7a55b5", "#26233a"]) : kit < 0 ? ["#f04a31", "#a82a1a", "#fffdf2"] : KITS[kit], hair = ["#3a2b28", "#8a5a2c", "#26233a"][(kit + 4) % 3], skin = kit % 2 ? "#e9b68c" : "#c98d63";
  c.translate(24, 0); if (left) c.scale(-1, 1); const leg = [[0, 0], [9, -8], [1, -1], [-8, 9]][pose] ?? [0, 0], line = (points: readonly P2[], color: string, w: number) => { stroke(c, points, INK, w + 5); stroke(c, points, color, w); };
  for (const [n, x] of [-4, 4].entries()) line([[x, 34], [x + leg[n] * 0.6 + 2, 42], [x + leg[n], 49]], skin, 5); for (const [n, x] of [-4, 4].entries()) line([[x + leg[n], 50], [x + leg[n] + 4, 51]], INK, 4);
  if (pose === 4) for (const side of [-1, 1]) line([[side * 7, 20], [side * 15, 6]], base, 6); else line([[-6, 21], [-12 + leg[1] * 0.4, 30]], dark, 5);
  inked(c, [[-9, 32], [9, 32], [10, 40], [1, 39], [-9, 40]], shorts, "", { width: 3 }); inked(c, [[-10, 18], [0, 15], [10, 18], [10, 34], [-10, 34]], base, dark, { width: 3, light: [-5, -1] });
  if (pose !== 4) line([[5, 21], [11 - leg[0] * 0.5, 29]], base, 5);
  inked(c, oval(1, 9, 8, 8.5), skin, "", { round: true, width: 3 }); inked(c, [[-8, 11], [-8, 2], [0, -1], [9, 2], [9, 7], [2, 5], [-2, 12]], hair, "", { width: 2.5, round: true });
});
const px = (x: number) => x * FIELD.k, py = (y: number) => FIELD.top + y * FIELD.ky, EDGE = 300;
/** Der Platz in einem Stück: Streifen im Gras, Linien, Tore, Banden. Gezeigt wird immer nur ein Ausschnitt. */
const pitch = () => part("platz", 100 * FIELD.k + 2 * EDGE, VIEW.h, (c) => {
  const wide = 100 * FIELD.k + 2 * EDGE; fill(c, "#3c8f54", 0, 0, wide, 365); c.translate(EDGE, 0);
  for (let n = -3; n < 15; n += 1) { c.fillStyle = n % 2 ? "#4fa863" : "#5cb870"; trace(c, [[px(n * 8.33) + 22, 84], [px((n + 1) * 8.33) + 22, 84], [px((n + 1) * 8.33) - 26, 365], [px(n * 8.33) - 26, 365]]); c.fill(); }
  c.strokeStyle = "#f2fbef"; c.lineWidth = 4; c.lineJoin = "round"; const frame = (l: number, t: number, r: number, b: number) => c.strokeRect(px(l), py(t), px(r) - px(l), py(b) - py(t));
  frame(0, 0, 100, 64); frame(0, 12, 16, 52); frame(84, 12, 100, 52); frame(0, 23, 6, 41); frame(94, 23, 100, 41); stroke(c, [[px(50), py(0)], [px(50), py(64)]], "#f2fbef", 4);
  c.lineWidth = 4; c.beginPath(); c.ellipse(px(50), py(32), 9 * FIELD.k, 9 * FIELD.ky, 0, 0, TAU); c.stroke(); for (const [x, from] of [[11, -0.95], [89, Math.PI - 0.95]]) { disc(c, "#f2fbef", px(x), py(32), 5, 3); c.beginPath(); c.ellipse(px(x), py(32), 9 * FIELD.k, 9 * FIELD.ky, 0, from, from + 1.9); c.stroke(); } disc(c, "#f2fbef", px(50), py(32), 6, 4);
  // Zuschauer und Banden
  fill(c, "#2c2a4a", -EDGE, 0, wide, 62); for (let row = 0; row < 4; row += 1) for (let n = 0; n < wide / 15; n += 1) { const x = -EDGE + n * 15 + (row % 2) * 7, tone = chance(n * 3.1 + row * 17); disc(c, INK, x, 12 + row * 15, 7.5, 8); disc(c, tone < 0.34 ? "#f04a31" : tone < 0.5 ? "#fffdf2" : tone < 0.66 ? GOLD : "#5a5486", x, 17 + row * 15, 6, 7); disc(c, chance(n + row) > 0.5 ? "#e9b68c" : "#a87450", x, 9 + row * 15, 4.5); }
  for (let n = 0; n < 12; n += 1) { const l = -EDGE + n * 160; fill(c, INK, l, 60, l + 160, 92); fill(c, ["#fffdf2", "#f04a31", "#ffc94a", "#3f86e8"][n % 4], l + 3, 63, l + 157, 88); const ink = n % 4 === 1 ? "#fffdf2" : INK; for (let k = 0; k < 3; k += 1) { const x = l + 30 + k * 46; if (n % 2) stroke(c, [[x, 69], [x + 9, 75.5], [x, 82]], ink, 4.5); else disc(c, ink, x + 4, 75.5, 7); } }
});
/** Ein Tor von der Seite; das Netz liegt über dem, der darin steht. */
const goalOf = (left: boolean) => part(`tor${left}`, 92, 122, (c) => {
  if (left) { c.translate(92, 0); c.scale(-1, 1); } const near = 110, far = near - 12 * FIELD.ky, top = 50, deep = 58, post: P2[] = [[6, far], [6, far - top], [6, near - top], [6, near]]; c.fillStyle = "rgba(255,255,255,.2)"; trace(c, [[6, far - top], [deep - 14, far - top + 6], [deep, far], [deep, near], [6, near]]); c.fill();
  c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 1.5; for (let n = 1; n < 6; n += 1) { const k = n / 6; c.beginPath(); c.moveTo(6 + k * deep * 0.72, mix(far - top, far - top + 6, k)); c.lineTo(6 + k * deep * 0.72, mix(near - top, near - top + 6, k)); c.lineTo(6 + k * (deep - 6), near); c.stroke(); } for (let n = 0; n < 7; n += 1) { const y = mix(0, 1, n / 6); c.beginPath(); c.moveTo(6, mix(far - top, near - top, y)); c.lineTo(deep - 14, mix(far - top + 6, near - top + 6, y)); c.lineTo(deep, mix(far, near, y)); c.stroke(); } for (let n = 1; n < 4; n += 1) { c.beginPath(); c.moveTo(6, near - (top * n) / 4); c.lineTo(mix(deep, deep - 14, n / 4), near - ((top - 6) * n) / 4); c.stroke(); }
  stroke(c, post, INK, 10); stroke(c, post, "#ffffff", 5);
});
const SHORT = ["BLA", "GEL", "WEI"];
function paintFootball(c: C, s: Football) {
  const { ball, players, camera, kit, still, score, time } = s, from = px(camera) - VIEW.w / 2, sx = (x: number) => px(x) - from, cheers = still?.kind === "tor" ? still.team : s.over >= 0 ? (s.result === "gewonnen" ? 0 : s.result === "verloren" ? 1 : -1) : -1, goes = (left: number) => c.drawImage(goalOf(left === 0), left === 0 ? sx(0) - 86 : sx(100) - 6, py(38) - 110);
  c.drawImage(pitch(), Math.round(from + EDGE), 0, VIEW.w, VIEW.h, 0, 0, VIEW.w, VIEW.h);
  // Bei einem Tor springen die Ränge.
  if (cheers === 0) for (let n = 0; n < 8; n += 1) { const up = 7 * Math.abs(wave(time, 0.5, n * 0.27)); c.drawImage(pitch(), Math.round(from + EDGE) + n * 96, 6, 96, 52, n * 96, 6 - up, 96, 52); }
  for (const { x, y } of players) { const u = sx(x); if (u > -30 && u < 798) disc(c, "rgba(20,32,24,.34)", u + 5, py(y), 15, 5); } disc(c, "rgba(20,32,24,.4)", sx(ball.x) + 2 + ball.z * 2, py(ball.y) + 1, 6.5, 3);
  const drawBall = () => { const x = sx(ball.x), y = py(ball.y) - 6 - ball.z * 9; disc(c, INK, x, y, 9); disc(c, "#ffffff", x, y, 6.5); disc(c, INK, x + 3 * Math.cos(ball.spin * 2), y + 2.4 * Math.sin(ball.spin * 2), 2.2); }; let laid = false;
  const scored = still?.kind === "tor"; if (scored) { drawBall(); laid = true; } for (const left of [0, 100]) if (Math.abs(sx(left) - 384) < 480) goes(left);
  players.map((one, n) => ({ one, n })).sort((a, b) => a.one.y - b.one.y).forEach(({ one, n }) => {
    if (!laid && ball.y < one.y) { drawBall(); laid = true; } const u = sx(one.x); if (u < -40 || u > 808) return;
    const moves = Math.hypot(one.vx, one.vy) > 1, joy = cheers === one.team && one.role > 0, hop = joy ? 12 * Math.abs(wave(time, 0.62, n * 0.21)) : 0, left = moves ? one.vx < 0 : ball.x < one.x; c.drawImage(runner(one.team ? kit : -1, joy ? 4 : moves ? 1 + (Math.floor(one.run * 3) % 3) : 0, one.role === 0, left), u - 24, py(one.y) - 52 - hop);
    if (n === s.mine && s.over < 0 && !scored) { trace(c, [[u - 9, py(one.y) - 72], [u + 9, py(one.y) - 72], [u, py(one.y) - 59]]); c.fillStyle = GOLD; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke(); }
  }); if (!laid) drawBall();
  // Anzeigetafel, kleine Karte, wen er führt
  fill(c, INK, 14, 12, 314, 50); fill(c, LIFE, 18, 16, 26, 46); fill(c, KITS[kit][0], 192, 16, 200, 46); write(c, "ROT", 34, 41, { size: 25, weight: 800, color: "#fff" }); write(c, SHORT[kit], 206, 41, { size: 25, weight: 800, color: "#fff" }); fill(c, PAPER, 94, 16, 186, 46); write(c, `${score[0]} : ${score[1]}`, 140, 41, { size: 29, weight: 850, color: INK, center: true });
  write(c, `${Math.min(90, Math.floor(s.minute))}'`, 285, 41, { size: 22, weight: 750, color: GOLD, center: true });
  const [mx, my] = [310, 306]; c.globalAlpha = 0.86; fill(c, INK, mx - 4, my - 4, mx + 152, my + 52); fill(c, "#3c8f54", mx, my, mx + 148, my + 48); c.globalAlpha = 1; for (const { x, y, team } of players) fill(c, team ? "#dfe9ff" : "#ff6a4f", mx + x * 1.48 - 2.5, my + y * 0.75 - 2.5, mx + x * 1.48 + 2.5, my + y * 0.75 + 2.5); disc(c, GOLD, mx + ball.x * 1.48, my + ball.y * 0.75, 3.5);
  const { role } = players[s.mine]; fill(c, INK, 14, 318, 132, 350); fill(c, LIFE, 18, 322, 46, 346); write(c, String([1, 2, 4, 5, 3, 8, 6, 10, 7, 9, 11][role]), 32, 342, { size: 20, weight: 850, color: "#fff", center: true }); write(c, "Damon", 53, 342, { size: 20, weight: 750, color: "#fff" });
  if (scored && still.t > 0.25) banner(c, still.team === 0 ? "TOOOR!" : "Gegentor", still.t - 0.25, still.team === 0 ? GOLD : "#b9c7d6", 176); if (still?.kind === "pause") banner(c, `Halbzeit ${score[0]} : ${score[1]}`, still.t, PAPER);
  if (s.over > 0.6) banner(c, s.result === "gewonnen" ? `Gewonnen ${score[0]} : ${score[1]}` : s.result === "verloren" ? `Verloren ${score[0]} : ${score[1]}` : `${score[0]} : ${score[1]}`, s.over - 0.6, s.result === "gewonnen" ? GOLD : PAPER);
}

// --- Das Verlies ----------------------------------------------------------------------------------------
type Foe = { u: number; v: number; kind: 0 | 1 | 2; hp: number; most: number; next: number; lunge: number; hurt: number; side: -1 | 1 };
type Loot = { u: number; v: number; t: number; kind: number; rare: boolean };
type Dungeon = Base & {
  game: "verlies"; /** Wie weit er auf dem Weg ist, und wohin er schaut. */ at: number; facing: number; life: number; mana: number; foes: Foe[]; pack: number; loot: Loot[]; puffs: { u: number; v: number; t: number; big: boolean }[]; pops: { u: number; v: number; t: number; text: string; color: string }[];
  swing: number; next: number; nova: number; drink: number; gold: number; lost: number;
};
type Level = { path: readonly P2[]; marks: readonly number[]; long: number; packs: readonly { at: number; size: number; boss: boolean }[]; /** 0 nichts, 1 Boden, 2 hohe Mauer hinten, 3 niedrige vorn. */ cell: (u: number, v: number) => number };
const LEVELS = new Map<number, Level>(), WIDE = 4;
/** Der Plan einer Ebene: ein Weg aus geraden Stücken, und überall, wo er zu weit weg ist, Mauern. Er folgt allein aus der Zahl am Anfang. */
function levelOf(seed: number): Level {
  const known = LEVELS.get(seed); if (known) return known;
  const path: P2[] = [[0, 0]], ways = [[1, 0], [0, 1], [-1, 0], [0, -1]]; let way = Math.floor(chance(seed * 5.1) * 2);
  for (let n = 0; n < 11; n += 1) { const [u, v] = path[n], long = 8 + Math.floor(5 * chance(seed * 2.3 + n)); path.push([u + ways[way][0] * long, v + ways[way][1] * long]); const [a, b] = [(way + 1) % 4, (way + 3) % 4], open = (k: number) => { const [pu, pv] = path[n + 1]; return Math.min(...path.slice(0, n).map(([x, y]) => Math.hypot(pu + ways[k][0] * 12 - x, pv + ways[k][1] * 12 - y)), 40) + 6 * chance(seed + n * 3 + k); }; way = open(a) > open(b) ? a : b; }
  const marks = [0]; for (let n = 1; n < path.length; n += 1) marks.push(marks[n - 1] + Math.abs(path[n][0] - path[n - 1][0]) + Math.abs(path[n][1] - path[n - 1][1]));
  const far = (u: number, v: number) => { let best = 99; for (let n = 1; n < path.length; n += 1) { const [a, b] = [path[n - 1], path[n]], du = Math.max(Math.min(a[0], b[0]) - u, 0, u - Math.max(a[0], b[0])), dv = Math.max(Math.min(a[1], b[1]) - v, 0, v - Math.max(a[1], b[1])); best = Math.min(best, Math.max(du, dv)); } return best; };
  const cells = new Map<number, number>(), long = marks[marks.length - 1], level: Level = {
    path, marks, long, packs: Array.from({ length: 10 }, (_, n) => ({ at: 7 + (n * (long - 8)) / 9.4, size: n === 9 ? 6 : 8 + Math.floor(6 * chance(seed + n * 9.1)), boss: n === 9 })),
    cell: (u, v) => { const key = u * 4096 + v; let one = cells.get(key); if (one === undefined) { const d = far(u, v); one = d < WIDE ? 1 : d >= WIDE + 1 ? 0 : far(u + 1, v) < WIDE || far(u, v + 1) < WIDE || far(u + 1, v + 1) < WIDE ? 2 : 3; cells.set(key, one); } return one; },
  };
  if (LEVELS.size > 6) LEVELS.clear(); LEVELS.set(seed, level); return level;
}
function walked({ path, marks, long }: Level, at: number): { u: number; v: number; du: number; dv: number } { const s = clamp(at, 0, long); let n = 1; while (n < marks.length - 1 && marks[n] < s) n += 1; const [a, b] = [path[n - 1], path[n]], k = (s - marks[n - 1]) / (marks[n] - marks[n - 1]); return { u: mix(a[0], b[0], k), v: mix(a[1], b[1], k), du: Math.sign(b[0] - a[0]), dv: Math.sign(b[1] - a[1]) }; }
const FINDS = ["Gold", "Trank", "Ring", "Helm", "Stiefel", "Schriftrolle"];
const startDungeon = (seed: number): Dungeon => ({ ...baseOf(seed), game: "verlies", at: 0, facing: 1, life: 1, mana: 1, foes: [], pack: 0, loot: [], puffs: [], pops: [], swing: 0, next: 0, nova: 3, drink: 0, gold: 0, lost: 0 });
function stepDungeon(s: Dungeon, dt: number) {
  const level = levelOf(s.seed), dice = () => roll(s), me = walked(level, s.at), heading = (me.du - me.dv) * 0.7; for (const list of [s.puffs, s.pops, s.loot]) for (const one of list) one.t += dt;
  s.puffs = s.puffs.filter(({ t }) => t < 0.7); s.pops = s.pops.filter(({ t }) => t < 1); s.swing = Math.max(0, s.swing - dt * 4); s.click = Math.max(0, s.click - dt * 5); s.keys = [0, 0, 0, 0]; s.mana = Math.min(1, s.mana + 0.035 * dt); s.nova -= dt; s.drink -= dt; s.lost = Math.max(0, s.lost - dt * 0.05);
  s.tight = soft(s.tight, s.over >= 0 ? 0 : clamp(1.35 - 2.2 * s.life, 0, 1) + (s.foes.some(({ kind }) => kind === 2) ? 0.25 : 0), dt, 3);
  // Bald kommt die nächste Horde aus dem Dunkel.
  const group = level.packs[s.pack];
  if (group && s.at > group.at - 5.5) { s.pack += 1; for (let n = 0; n < group.size; n += 1) { const a = TAU * dice(), far = 6 + 2.5 * dice(), kind = group.boss && n === 0 ? 2 : dice() < 0.68 ? 0 : 1; let [u, v] = [me.u + Math.cos(a) * far, me.v + Math.sin(a) * far]; if (level.cell(Math.round(u), Math.round(v)) !== 1) { const there = walked(level, Math.min(level.long, s.at + 4 + 3 * dice())); [u, v] = [there.u + 4 * (dice() - 0.5), there.v + 4 * (dice() - 0.5)]; } s.foes.push({ u, v, kind, hp: kind === 2 ? 50 : 3.5, most: kind === 2 ? 50 : 3.5, next: 0.6 + dice(), lunge: 0, hurt: 0, side: dice() < 0.5 ? -1 : 1 }); } }
  const gone = (one: Foe) => { s.puffs.push({ u: one.u, v: one.v, t: 0, big: one.kind === 2 }); if (one.kind === 2 || dice() < 0.34) { const rare = one.kind === 2 || dice() < 0.1, kind = rare ? 2 + Math.floor(4 * dice()) : dice() < 0.6 ? 0 : 1; s.loot.push({ u: one.u, v: one.v, t: 0, kind, rare }); if (rare && one.kind !== 2) s.events.push("punkt"); } };
  const strikes = (one: Foe, power: number) => { one.hp -= power; one.hurt = 1; s.pops.push({ u: one.u, v: one.v, t: 0, text: String(Math.round(power * 37 + 20 * dice())), color: PAPER }); };
  const hurts = (base: number) => { if (s.over >= 0) return; const before = s.life, amount = base * mix(0.85, 2.7, rough(s) ** 2); s.life = Math.max(0, s.life - amount); s.lost += amount; if (s.lost > 0.16) { s.lost = 0; s.events.push("treffer"); } if (before >= 0.34 && s.life < 0.34) s.events.push("knapp"); };
  let near: Foe | null = null, close = 99;
  for (const one of s.foes) {
    const du = me.u - one.u, dv = me.v - one.v, d = Math.hypot(du, dv), stay = one.kind === 2 ? 1.5 : 1.05, pace = (one.kind === 2 ? 1.5 : one.kind ? 1.9 : 2.5) * dt; one.hurt = Math.max(0, one.hurt - dt * 5); one.lunge = Math.max(0, one.lunge - dt * 3); if (d > stay) { one.u += (du / d) * pace; one.v += (dv / d) * pace; } if (Math.abs(du - dv) > 0.3) one.side = du - dv > 0 ? 1 : -1;
    for (const other of s.foes) { const u = one.u - other.u, v = one.v - other.v, gap = Math.hypot(u, v), room = one.kind === 2 || other.kind === 2 ? 1.25 : 0.8; if (other !== one && gap < room && gap > 0.001) { one.u += (u / gap) * (room - gap) * 0.25; one.v += (v / gap) * (room - gap) * 0.25; } }
    if (d < stay + 0.5 && (one.next -= dt) <= 0) { one.next = 1.1 + dice(); one.lunge = 1; if (dice() < 0.5) hurts(one.kind === 2 ? 0.14 : 0.034); } if (d < close) { close = d; near = one; }
  }
  const dx = near ? near.u - near.v - me.u + me.v : 0;
  if (s.over < 0) {
    if (near && close < 1.9) {
      // Er schlägt auf den Nächsten ein; wird es eng, kommt der Ring.
      s.facing = dx < 0 ? -1 : 1; s.next -= dt; if (s.next <= 0) { s.next = 0.36 + 0.16 * dice(); s.swing = 1; s.click = 1; for (const one of s.foes.filter((other) => other === near || (Math.hypot(other.u - me.u, other.v - me.v) < 1.6 && dice() < 0.25))) strikes(one, 0.8 + 0.5 * dice()); }
      if (s.nova <= 0 && s.mana > 0.25 && s.foes.filter(({ u, v }) => Math.hypot(u - me.u, v - me.v) < 3).length > 3) { s.nova = 4.2 + 2 * dice(); s.mana -= 0.24; s.keys = [1, 0, 0, 0]; s.puffs.push({ u: me.u, v: me.v, t: -9, big: true }); for (const one of s.foes) if (Math.hypot(one.u - me.u, one.v - me.v) < 3.6) strikes(one, one.kind === 2 ? 2.4 : 1.2 + dice()); }
      if (s.life < 0.36 && s.drink <= 0) { s.drink = 9; s.life = Math.min(1, s.life + 0.55); s.keys = [0, 1, 0, 0]; s.pops.push({ u: me.u, v: me.v, t: 0, text: "+", color: "#ff9a8a" }); }
    } else { const before = walked(level, s.at), went = s.foes.length && close < 4 ? 1.2 : 2.8; s.at = Math.min(level.long, s.at + went * dt); const now = walked(level, s.at), side = now.du - now.dv; if (now.du !== before.du || now.dv !== before.dv) s.events.push(side < 0 ? "links" : "rechts"); s.facing = side < 0 ? -1 : 1; s.life = Math.min(1, s.life + 0.02 * dt); }
  }
  for (const one of s.foes) if (one.hp <= 0) gone(one); s.foes = s.foes.filter(({ hp }) => hp > 0);
  s.loot = s.loot.filter((one) => { const d = Math.hypot(one.u - me.u, one.v - me.v); if (d < 1.3 && one.t > 1.1 && !s.foes.length) { s.pops.push({ u: one.u, v: one.v, t: 0, text: one.kind === 0 ? "+" : FINDS[one.kind], color: one.rare ? GOLD : one.kind === 0 ? "#ffe48a" : PAPER }); s.gold += one.kind === 0 ? 20 + Math.floor(60 * dice()) : 0; return false; } return d < 14; });
  const fights = near !== null && close < 1.9, hand = fights && near ? { x: clamp(dx * 0.4, -0.8, 0.8), y: clamp((near.u + near.v - me.u - me.v) * 0.3, -0.6, 0.6) } : { x: heading, y: (me.du + me.dv) * 0.4 }; s.mouse = { x: soft(s.mouse.x, hand.x, dt, 9), y: soft(s.mouse.y, hand.y, dt, 9) }; s.lane = soft(s.lane, fights ? 0.25 * hand.x : heading, dt, 4);
  if (s.life <= 0) ends(s, "verloren"); else if (s.pack >= level.packs.length && s.foes.length === 0) ends(s, "gewonnen");
}

const ISO = { u: 34, v: 17, x: 384, y: 186 }, SLATE = ["#6c7196", "#656a8e", "#757aa0", "#5f6486"];
const slate = (n: number) => part(`platte${n}`, 72, 38, (c) => { const d: P2[] = [[36, 1], [71, 19], [36, 37], [1, 19]]; trace(c, d); c.fillStyle = SLATE[n % 4]; c.fill(); c.strokeStyle = "#464a6b"; c.lineWidth = 2; c.stroke(); if (n === 2) stroke(c, [[28, 13], [38, 20], [34, 27]], "#464a6b", 2); if (n === 5) { disc(c, "#585d80", 42, 21, 9, 4.5); } });
/** Ein Stück Mauer: oben, linke Seite im Licht, rechte im Schatten. */
const wall = (high: number, n: number) => part(`mauer${high}${n}`, 72, 42 + high, (c) => {
  const o = { width: 3 } as const, y = 19 + high; inked(c, [[1, 19], [36, 37], [36, 37 + high], [1, y]], "#8d84ac", "", o); inked(c, [[71, 19], [36, 37], [36, 37 + high], [71, y]], "#5f5780", "", o); inked(c, [[36, 1], [71, 19], [36, 37], [1, 19]], "#a79fc4", "", o);
  for (let row = 1; row * 15 < high; row += 1) { const d = row * 15; stroke(c, [[2, 19 + d], [36, 37 + d]], "#6a6189", 2); stroke(c, [[70, 19 + d], [36, 37 + d]], "#463f63", 2); const k = row % 2 ? 12 : 23; stroke(c, [[k, 24 + d + (k - 12) * 0.5], [k, 11 + d + (k - 12) * 0.5]], "#6a6189", 2); stroke(c, [[72 - k, 24 + d + (k - 12) * 0.5], [72 - k, 11 + d + (k - 12) * 0.5]], "#463f63", 2); }
});
const wanderer = (back: boolean, left: boolean, step: number) => part(`wanderer${back}${left}${step}`, 78, 88, (c) => {
  c.translate(38, 0); if (left) c.scale(-1, 1); const o = { width: 3.5 } as const, [a, b] = [[0, 0], [6, -5], [-5, 6]][step]; for (const [n, x] of [-7, 7].entries()) inked(c, box(x - 5 + [a, b][n] * 0.5, 62, x + 5 + [a, b][n] * 0.5, 80 - Math.max(0, [a, b][n]) * 0.5), "#4a3a5c", "", o);
  inked(c, [[-15, 32], [0, 26], [15, 32], [21, 70], [0, 75], [-21, 70]], "#f04a31", "#a82a1a", { width: 4, light: [-8, -2] }); inked(c, oval(0, 20, 16, 16), "#f04a31", "#a82a1a", { round: true, width: 4 }); for (const s of [-1, 1]) inked(c, [[s * 9, 8], [s * 15, -1], [s * 18, 3], [s * 15, 12]], "#3a3436", "", { width: 2.5 });
  if (!back) { inked(c, oval(2, 22, 11, 9.5), "#1d1a22", "", { round: true, width: 2.5 }); stroke(c, [[-3, 18], [1, 22], [-3, 26]], PAPER, 2.6); fill(c, "#ff6a4f", 6, 18, 10, 26); } else stroke(c, [[-6, 34], [0, 40], [6, 34]], "#a82a1a", 3);
});
const sword = () => part("schwert", 30, 70, (c) => { inked(c, [[10, 50], [9, 12], [15, 2], [21, 12], [20, 50]], "#f1f6fb", "#a9bccb", { width: 3.5, light: [-4, 0] }); stroke(c, [[5, 52], [25, 52]], INK, 9); stroke(c, [[5, 52], [25, 52]], GOLD, 4); stroke(c, [[15, 54], [15, 64]], INK, 8); });
/** Wer ihm entgegenkommt: knochige Masken im Umhang, grüner Schleim, und am Ende einer mit Krone. */
const foeOf = (kind: 0 | 1 | 2, left: boolean) => part(`feind${kind}${left}`, 64, 78, (c) => {
  c.translate(32, 0); if (left) c.scale(-1, 1); const o = { width: 3.5 } as const;
  if (kind === 1) { inked(c, [[-24, 70], [-25, 46], [-14, 30], [2, 26], [17, 32], [25, 48], [24, 70], [0, 74]], "#7fc95a", "#4b8f38", { ...o, round: true, light: [-7, -5] }); for (const x of [-4, 11]) { disc(c, INK, x, 48, 5, 6.5); disc(c, "#fff", x + 1.5, 46, 1.8); } stroke(c, [[-2, 60], [4, 62.5], [10, 60]], INK, 3); return; }
  for (const x of [-7, 7]) stroke(c, [[x, 62], [x + 1, 74]], INK, 9); inked(c, [[-14, 32], [0, 27], [14, 32], [19, 64], [10, 60], [5, 68], [-2, 61], [-9, 68], [-19, 63]], kind ? "#7c4fb0" : "#8a78b8", kind ? "#4f2f78" : "#5d4d88", { ...o, light: [-7, -2] });
  inked(c, [[-13, 16], [-9, 6], [4, 3], [15, 9], [16, 22], [9, 27], [8, 33], [-3, 33], [-4, 27], [-12, 25]], "#f6efdc", "#c8bca0", { ...o, light: [-5, -3] }); for (const x of [-2, 9]) disc(c, INK, x, 17, 3.8, 4.6); stroke(c, [[0, 27], [0, 31]], INK, 2); stroke(c, [[4, 27], [4, 31]], INK, 2);
  if (kind) inked(c, [[-14, 8], [-15, -4], [-7, 2], [1, -6], [8, 2], [17, -4], [17, 9]].map(([x, y]): P2 => [x, y + 2]), GOLD, "#c48a1e", { width: 3, light: [-3, -2] }); else { stroke(c, [[15, 38], [28, 30]], INK, 8); stroke(c, [[15, 38], [28, 30]], "#f6efdc", 3.5); stroke(c, [[28, 42], [28, 10]], INK, 7); stroke(c, [[28, 42], [28, 10]], "#a9bccb", 3); }
});
/** Das Dunkel um ihn herum: in harten Stufen, mit unruhigem Rand. */
const night = () => part("dunkel", VIEW.w, VIEW.h, (c) => { for (const [n, [rx, ry]] of [[232, 138], [286, 172], [352, 212]].entries()) { c.beginPath(); c.rect(0, 0, VIEW.w, VIEW.h); for (let k = 0; k <= 72; k += 1) { const a = -(k / 72) * TAU, r = 1 + 0.035 * Math.sin(k * 2.2 + n) + 0.025 * chance(k % 72 + n * 80); c[k ? "lineTo" : "moveTo"](ISO.x + Math.cos(a) * rx * r, ISO.y - 6 + Math.sin(a) * ry * r); } c.closePath(); c.fillStyle = ["rgba(18,14,34,.5)", "rgba(16,12,30,.55)", "rgba(12,9,24,.7)"][n]; c.fill("evenodd"); } });
/** Eine Kugel: wie voll sie ist, sagt der Spiegel darin. */
function globe(c: C, x: number, y: number, r: number, share: number, color: string, dark: string, time: number) {
  disc(c, INK, x, y, r + 7); disc(c, "#8d84ac", x, y, r + 3.5); disc(c, INK, x, y, r); c.save(); c.beginPath(); c.arc(x, y, r - 3, 0, TAU); c.clip(); fill(c, "#1f1a2e", x - r, y - r, x + r, y + r); const top = y + r - 2 * r * clamp(share, 0, 1);
  for (const [n, tone] of [dark, color].entries()) { c.fillStyle = tone; c.beginPath(); c.moveTo(x - r, y + r); for (let k = 0; k <= 10; k += 1) c.lineTo(x - r + (k / 10) * 2 * r, top + n * 5 + 2.6 * Math.sin(k * 1.1 + time * 2.4 + n * 2)); c.lineTo(x + r, y + r); c.fill(); } c.restore(); c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.ellipse(x - r * 0.38, y - r * 0.45, r * 0.27, r * 0.15, -0.7, 0, TAU); c.fill();
}
const belt = () => part("gurt", 560, 70, (c) => { inked(c, [[0, 70], [22, 18], [538, 18], [560, 70]], "#57506f", "#3b3552", { width: 4, light: [0, -9] }); for (let n = 0; n < 8; n += 1) { const x = 84 + n * 50; fill(c, INK, x - 2, 24, x + 42, 68); fill(c, "#29243c", x + 2, 28, x + 38, 64); if (n < 4) { inked(c, [[x + 15, 36], [x + 15, 31], [x + 25, 31], [x + 25, 36], [x + 32, 48], [x + 28, 60], [x + 12, 60], [x + 8, 48]], n % 2 ? MANA : LIFE, n % 2 ? "#2559a8" : "#a82a1a", { width: 3, light: [-4, -2] }); } else c.drawImage(skill([2, 6, 1, 5][n - 4]), x + 2, 28, 36, 36); } });
function paintDungeon(c: C, s: Dungeon) {
  const level = levelOf(s.seed), me = walked(level, s.at), { time } = s, sx = (u: number, v: number) => ISO.x + (u - v - me.u + me.v) * ISO.u, sy = (u: number, v: number) => ISO.y + (u + v - me.u - me.v) * ISO.v; fill(c, "#120f20", 0, 0, 768, 365);
  type Item = { deep: number; draw: () => void }; const items: Item[] = [], fights = s.foes.some(({ u, v }) => Math.hypot(u - me.u, v - me.v) < 2), walks = !fights && s.over < 0, lights: P2[] = [];
  for (let sum = -12; sum <= 15; sum += 1) for (let gap = -11; gap <= 11; gap += 1) {
    if ((sum + gap) % 2) continue; const u = Math.floor(me.u) + (sum + gap) / 2, v = Math.floor(me.v) + (sum - gap) / 2, kind = level.cell(u, v); if (!kind) continue; const x = sx(u, v), y = sy(u, v), luck = chance(u * 3.1 + v * 17.3 + s.seed);
    if (kind === 1) { c.drawImage(slate(luck < 0.72 ? Math.floor(luck * 5.5) % 4 : luck < 0.86 ? 2 : 5), x - 36, y - 19); if (luck > 0.985) items.push({ deep: u + v, draw: () => { disc(c, "rgba(12,9,24,.4)", x, y + 2, 17, 7); inked(c, [[x - 10, y - 28], [x + 10, y - 28], [x + 15, y - 12], [x + 8, y + 3], [x - 8, y + 3], [x - 15, y - 12]], "#c98d4f", "#8f5a29", { width: 3.5 }); } }); }
    else { const high = kind === 2 ? 62 : 14, torch = kind === 2 && (u * 2 + v * 3) % 7 === 0; items.push({ deep: u + v - (kind === 2 ? 0.2 : 0), draw: () => { c.drawImage(wall(high, 0), x - 36, y - 19 - high); if (torch) { const at = level.cell(u + 1, v) === 1 ? 17 : -17; stroke(c, [[x + at * 0.85, y - 18], [x + at, y - 32]], INK, 8); stroke(c, [[x + at * 0.85, y - 18], [x + at, y - 32]], "#b98549", 3.5); } } }); if (torch) lights.push([x + (level.cell(u + 1, v) === 1 ? 17 : -17), y]); }
  }
  for (const [x, y] of lights) disc(c, "rgba(255,190,96,.28)", x, y + 30, 66, 31); disc(c, "rgba(255,226,164,.16)", ISO.x, ISO.y, 168, 84);
  for (const one of s.loot) items.push({ deep: one.u + one.v, draw: () => { const x = sx(one.u, one.v), y = sy(one.u, one.v) - 26 * Math.sin(Math.PI * clamp(one.t / 0.5, 0, 1)), shine = one.rare ? GOLD : one.kind === 0 ? "#ffe48a" : PAPER; if (one.kind === 0) for (const [a, b] of [[-7, 2], [5, 3], [0, -3]]) inked(c, oval(x + a, y + b, 6, 4), GOLD, "", { width: 2.5 }); else if (one.kind === 1) inked(c, oval(x, y, 7, 9), LIFE, "", { width: 3, round: true }); else inked(c, [[x, y - 11], [x + 9, y], [x, y + 8], [x - 9, y]], "#b9a2ff", "#7d5fd0", { width: 3 }); if (one.t > 0.5) { const text = FINDS[one.kind], w = 9.6 * text.length + 14; fill(c, INK, x - w / 2, y - 36, x + w / 2, y - 16); write(c, text, x, y - 21, { size: 15, weight: 750, color: shine, center: true }); } } });
  for (const one of s.foes) items.push({ deep: one.u + one.v, draw: () => { const k = one.kind === 2 ? 1.7 : 0.94, to = one.lunge * 9, x = sx(one.u, one.v) + to * one.side, y = sy(one.u, one.v) + 5, hop = one.kind === 1 ? 9 * Math.abs(wave(time + one.most * one.u, 0.8)) : 3 * Math.abs(wave(time + one.u, 0.5)); disc(c, "rgba(12,9,24,.45)", x, y, 19 * k, 8 * k); c.globalAlpha = one.hurt > 0.6 ? 0.55 : 1; c.drawImage(foeOf(one.kind, one.side < 0), x - 32 * k, y - 76 * k - hop, 64 * k, 78 * k); c.globalAlpha = 1; } });
  items.push({ deep: me.u + me.v + 0.1, draw: () => {
    const x = ISO.x, y = ISO.y + 5, back = walks && me.du + me.dv < 0, left = s.facing < 0, step = walks ? 1 + (Math.floor(time * 6) % 2) : 0, fell = s.result === "verloren"; disc(c, "rgba(12,9,24,.5)", x, y, 22, 9); c.save(); c.translate(x, y); if (fell) c.rotate(-1.4); const a = s.result === "gewonnen" ? -0.15 : 0.5 + (1 - s.swing) * 1.9 * Math.sign(s.swing) - 1.2 * s.swing; c.save(); c.translate((left ? -1 : 1) * 19, -36); c.rotate((left ? -1 : 1) * a); c.drawImage(sword(), -15, -60); c.restore(); c.drawImage(wanderer(back, left, step), -38, -80 - (walks ? 2 * (step % 2) : 0) - (s.result === "gewonnen" ? 9 * Math.abs(wave(time, 0.6)) : 0)); c.restore();
    if (s.swing > 0.3) { c.strokeStyle = "#fff7df"; c.lineWidth = 10 * s.swing; c.lineCap = "round"; c.beginPath(); c.arc(x, y - 36, 58, left ? Math.PI - 0.7 + 1.1 * (1 - s.swing) : -0.9 + 1.1 * (1 - s.swing), left ? Math.PI + 0.9 - 0.3 * s.swing : 0.7 + 0.3 * (1 - s.swing)); c.stroke(); }
  } });
  items.sort((a, b) => a.deep - b.deep).forEach(({ draw }) => draw());
  for (const { u, v, t, big } of s.puffs) { const x = sx(u, v), y = sy(u, v) - 20; if (t < -1) { const k = (t + 9) / 0.55; if (k < 1) { c.strokeStyle = INK; c.lineWidth = 20 * (1 - k); c.beginPath(); c.ellipse(x, y + 20, 30 + 140 * k, 15 + 70 * k, 0, 0, TAU); c.stroke(); c.strokeStyle = "#8fd8ff"; c.lineWidth = 13 * (1 - k); c.stroke(); } continue; } const k = t / 0.7; for (let n = 0; n < 5; n += 1) { const a = n * 1.26 + u, r = (big ? 46 : 22) * k; disc(c, n % 2 ? "#d9cfee" : "#b7a9d6", x + Math.cos(a) * r, y + Math.sin(a) * r * 0.6 - 8 * k, (big ? 22 : 11) * (1 - k)); } }
  c.drawImage(night(), 0, 0); for (const [n, [x, y]] of lights.entries()) if (y > 50) c.drawImage(flame((Math.floor(time * 7) + n) % 3), x - 13, y - 64, 26, 33); for (const { u, v, t, text, color } of s.pops) shout(c, text, sx(u, v), sy(u, v) - 62 - 24 * ease(t, 0, 0.8), text === "+" ? 34 : 18, color);
  // Die kleine Karte liegt dünn über dem Bild: der Weg bis hierher.
  c.save(); c.beginPath(); c.rect(598, 12, 158, 96); c.clip(); c.strokeStyle = "rgba(255,236,190,.75)"; c.lineWidth = 5; c.lineJoin = "round"; c.beginPath(); const spot = (u: number, v: number): P2 => [677 + (u - v - me.u + me.v) * 4, 60 + (u + v - me.u - me.v) * 2]; level.path.forEach(([u, v], n) => { if (level.marks[n] <= s.at) c[n ? "lineTo" : "moveTo"](...spot(u, v)); }); c.lineTo(...spot(me.u, me.v)); c.stroke(); c.restore(); disc(c, LIFE, 677, 60, 5);
  const boss = s.foes.find(({ kind }) => kind === 2); if (boss) { gauge(c, 254, 14, 260, 18, boss.hp / boss.most, LIFE); write(c, "Der Knochenkönig", 384, 29, { size: 16, weight: 800, color: "#fff", center: true }); }
  c.drawImage(belt(), 104, 296); if (s.drink > 0) { fill(c, "rgba(20,17,32,.72)", 190, 324 + 36 * (1 - s.drink / 9), 226, 360); } if (s.nova > 0) fill(c, "rgba(20,17,32,.72)", 390, 324 + 36 * (1 - clamp(s.nova / 5, 0, 1)), 426, 360);
  globe(c, 66, 302, 52, s.life, LIFE, "#8f2316", time); globe(c, 702, 302, 52, s.mana, MANA, "#234f96", time + 1); write(c, String(s.gold), 46, 34, { size: 22, weight: 800, color: GOLD }); inked(c, oval(28, 27, 10), GOLD, "#c48a1e", { width: 3, light: [-3, -2] });
  if (s.over > 0.9) banner(c, s.result === "gewonnen" ? "Ebene geschafft!" : "Zurück ins Dorf", s.over - 0.9, s.result === "gewonnen" ? GOLD : "#b9b3c9", s.result === "gewonnen" ? 58 : 176);
}

// --- Die Taktikrunde ------------------------------------------------------------------------------------
/** Zwei Mannschaften mit Farbmarkierern: Wer einen Klecks abbekommt, hebt die Hände und ist für diese Runde raus. */
type Rival = { x: number; y: number; out: number; seen: number; next: number; marks: number };
type Tactics = Base & {
  game: "taktik"; x: number; y: number; look: number; spin: number; /** Zur wievielten Ecke er gerade läuft. */ leg: number; health: number; ammo: number; reload: number; burst: number; next: number; flash: number;
  rivals: Rival[]; mates: number; timer: number; left: number; score: [number, number]; pause: { t: number; won: boolean } | null; splats: { x: number; y: number; h: number; size: number; mine: boolean }[]; smear: number; news: { t: number; out: string; mine: boolean }[]; stride: number;
};
/** Das Viertel von oben: Ziffern sind Häuser in drei Farben, Buchstaben haben ein Tor, Punkte sind Gassen. */
const TOWN = ["1111112221111111", "1....12221....31", "1....12221....31", "1....B..A.....31", "1..322222......3", "1..3222C2......3", "1..322222..33..3", "A..........3B..3", "1....1111..33..3", "1....1111......3", "1111111111111133"], FINISH = 7;
const ROUTE: readonly P2[] = [[2, 8.8], [2.1, 3.4], [7, 3.5], [10.6, 3.4], [10.3, 5.3], [13.9, 5.2], [14, 9.1], [10, 9.1], [9.9, 7.5], [2.2, 7.5]], CORNERS: readonly P2[] = [[1.5, 1.6], [4.4, 2.4], [8.6, 1.6], [12.6, 1.6], [14.4, 2.2], [14.5, 9.4], [12.2, 9.5], [4.4, 9.4], [1.6, 9.4], [9.5, 9.5]];
const solid = (x: number, y: number) => { const row = TOWN[Math.floor(y)]; return !row || (row[Math.floor(x)] ?? "1") !== "."; }, bearing = (from: { x: number; y: number }, x: number, y: number) => Math.atan2(y - from.y, x - from.x), off = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const sees = (ax: number, ay: number, bx: number, by: number) => { const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.12); for (let n = 1; n < steps; n += 1) if (solid(ax + ((bx - ax) * n) / steps, ay + ((by - ay) * n) / steps)) return false; return true; };
function freshRound(s: Tactics) {
  const from = Math.floor(roll(s) * ROUTE.length), [x, y] = ROUTE[from], [nx, ny] = ROUTE[(from + 1) % ROUTE.length], spots = CORNERS.map((at) => ({ at, rank: roll(s) + (Math.hypot(at[0] - x, at[1] - y) < 4 ? 9 : 0) })).sort((a, b) => a.rank - b.rank).slice(0, 5);
  Object.assign(s, { x, y, look: Math.atan2(ny - y, nx - x), spin: 0, leg: (from + 1) % ROUTE.length, health: 1, ammo: 24, reload: 0, burst: 0, next: 0, flash: 0, mates: 4, timer: 90, left: 11 + 8 * roll(s), pause: null, splats: [], smear: 0, news: [], rivals: spots.map(({ at: [u, v] }): Rival => ({ x: u, y: v, out: -1, seen: 0, next: 0.9 + 0.6 * roll(s), marks: 0 })) });
}
function startTactics(seed: number): Tactics { const s = { ...baseOf(seed), game: "taktik", score: [3 + Math.floor(chance(seed * 2.9) * 2), 3 + Math.floor(chance(seed * 4.7) * 2)], stride: 0 } as unknown as Tactics; freshRound(s); return s; }
const NAMES = ["Mika", "Juri", "Nele", "Toni", "Alex", "Kim", "Robin", "Sam"];
function stepTactics(s: Tactics, dt: number) {
  const dice = () => roll(s), hard = rough(s); s.flash = Math.max(0, s.flash - dt * 9); s.click = Math.max(0, s.click - dt * 7); s.smear = Math.max(0, s.smear - dt * 0.5); for (const one of s.news) one.t += dt; s.news = s.news.filter(({ t }) => t < 5).slice(-3); for (const one of s.rivals) if (one.out >= 0) one.out += dt; s.keys = [0, 0, 0, 0];
  s.tight = soft(s.tight, s.over >= 0 || s.pause ? 0 : clamp(1.2 - 1.7 * s.health, 0, 1) + (s.mates === 0 ? 0.35 : 0) + (s.timer < 15 ? 0.3 : 0), dt, 3);
  if (s.over >= 0) { s.lane = soft(s.lane, 0, dt, 4); return; }
  if (s.pause) { s.pause.t += dt; s.lane = soft(s.lane, 0, dt, 4); if (s.pause.t > 4.2) { if (Math.max(...s.score) >= FINISH) ends(s, s.score[0] > s.score[1] ? "gewonnen" : "verloren"); else freshRound(s); } return; }
  const there = s.rivals.filter(({ out }) => out < 0), closes = (won: boolean) => { s.score[won ? 0 : 1] += 1; s.pause = { t: 0, won }; if (Math.max(...s.score) < FINISH) s.events.push(won ? "punkt" : "treffer"); };
  s.timer -= dt; s.left -= dt;
  // Die anderen spielen auch: Mal erwischt es einen von ihnen, mal einen von uns.
  if (s.left <= 0) { s.left = 10 + 9 * dice(); const hidden = there.filter((one) => one.seen === 0 && !sees(s.x, s.y, one.x, one.y)); if (dice() < mix(0.62, 0.34, hard) && hidden.length) { hidden[0].out = 9; s.news.push({ t: 0, out: NAMES[Math.floor(dice() * 8)], mine: true }); } else if (s.mates > 0) { s.mates -= 1; s.news.push({ t: 0, out: NAMES[Math.floor(dice() * 8)], mine: false }); } }
  const open = there.filter((one) => Math.hypot(one.x - s.x, one.y - s.y) < 9 && sees(s.x, s.y, one.x, one.y)).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y)), foe = open.find((one) => Math.abs(off(bearing(s, one.x, one.y) - s.look)) < 1.1);
  const turns = (to: number, most: number) => { const gap = off(to - s.look); s.spin = soft(s.spin, clamp(gap * 5.5, -most, most), dt, 11); s.look = off(s.look + s.spin * dt); return Math.abs(gap); };
  if (foe) {
    // Er bleibt stehen, zielt und drückt ab; der andere wehrt sich.
    foe.seen += dt; const gap = turns(bearing(s, foe.x, foe.y) + 0.012 * wave(s.time, 0.9), 3.4), side = wave(s.time, 1.9); s.keys = side > 0.3 ? [0, 1, 0, 0] : side < -0.3 ? [0, 0, 0, 1] : [0, 0, 0, 0]; const sx = s.x + Math.sin(s.look) * side * 0.9 * dt, sy = s.y - Math.cos(s.look) * side * 0.9 * dt; if (!solid(sx + Math.sign(sx - s.x) * 0.3, s.y)) s.x = sx; if (!solid(s.x, sy + Math.sign(sy - s.y) * 0.3)) s.y = sy;
    s.next -= dt; if (gap < 0.07 && s.ammo > 0 && s.next <= 0 && foe.seen > 0.35) { s.next = s.burst % 4 === 3 ? 0.42 : 0.14; s.burst += 1; s.ammo -= 1; s.flash = 1; s.click = 1; if (dice() < mix(0.3, 0.15, hard)) { foe.marks += 1; if (foe.marks > 1) { foe.out = 0; s.news.push({ t: 0, out: NAMES[Math.floor(foe.x * 3.7) % 8], mine: true }); } } else { const far = Math.hypot(foe.x - s.x, foe.y - s.y), wide = s.look + 0.09 * (dice() - 0.5); let d = far; while (d < 14 && !solid(s.x + Math.cos(wide) * d, s.y + Math.sin(wide) * d)) d += 0.08; d -= 0.1; s.splats.push({ x: s.x + Math.cos(wide) * d, y: s.y + Math.sin(wide) * d, h: 0.35 + 0.35 * dice(), size: 0.07 + 0.05 * dice(), mine: true }); if (s.splats.length > 12) s.splats.shift(); } }
    foe.next -= dt; if (foe.out < 0 && foe.next <= 0) { foe.next = 0.5 + 0.5 * dice(); if (dice() < mix(0.34, 0.68, hard)) { const before = s.health; s.health = Math.max(0, s.health - 0.13 - 0.12 * dice()); s.smear = 1; s.events.push("treffer"); if (before >= 0.35 && s.health < 0.35 && s.health > 0) s.events.push("knapp"); } }
  } else {
    const [gx, gy] = ROUTE[s.leg], far = Math.hypot(gx - s.x, gy - s.y), gap = turns(bearing(s, gx, gy) + (far > 2 ? 0.2 * wave(s.time, 4.3) * wave(s.time, 1.7) : 0), 2.5), pace = 1.9 * (1 - 0.75 * clamp(gap / 0.9, 0, 1)) * dt, go = bearing(s, gx, gy); s.x += Math.cos(go) * pace; s.y += Math.sin(go) * pace; s.stride += pace; s.keys = [1, 0, 0, 0]; s.burst = 0;
    if (far < 0.45) { s.leg = (s.leg + 1) % ROUTE.length; const [hx, hy] = ROUTE[s.leg], side = off(bearing(s, hx, hy) - s.look); if (Math.abs(side) > 0.5) s.events.push(side < 0 ? "links" : "rechts"); }
    if (s.reload > 0) { s.reload -= dt; if (s.reload <= 0) s.ammo = 24; } else if (s.ammo < 9) s.reload = 1.5;
  }
  if (s.ammo === 0 && s.reload <= 0) s.reload = 1.5; else if (foe && s.reload > 0) { s.reload -= dt; if (s.reload <= 0) s.ammo = 24; }
  s.mouse = { x: soft(s.mouse.x, clamp(s.spin * 0.45, -1, 1), dt, 10), y: soft(s.mouse.y, foe ? 0.35 * s.flash : 0, dt, 8) }; s.lane = soft(s.lane, clamp(s.spin / 2, -1, 1), dt, 7);
  if (s.health <= 0) { s.news.push({ t: 0, out: "Damon", mine: false }); closes(false); } else if (!s.rivals.some(({ out }) => out < 0)) closes(true); else if (s.timer <= 0) closes(false);
}

const HOUSES: Record<string, readonly [lit: string, dark: string, band: string, bandDark: string]> = { 1: ["#f2dcb0", "#c9a877", "#d98a5a", "#a8623c"], 2: ["#f7efe0", "#c4b6a8", "#4f9fb5", "#33738a"], 3: ["#eec48c", "#b98c5c", "#c0613f", "#8c4129"] }; HOUSES.A = HOUSES[1]; HOUSES.B = HOUSES[3]; HOUSES.C = HOUSES[2];
const FOCUS = 420, EYE = 0.52, HIGH = 1.32, SKYLINE = 182;
/** Ringsum: Himmel, Wolken, ferne Dächer und Türme. Zweimal nebeneinander, damit man sich drehen kann. */
const sky = () => part("himmel", 2048, 190, (c) => {
  fill(c, "#8fd3e8", 0, 0, 2048, 190); for (let n = 0; n < 9; n += 1) { const x = (n * 0.113 + 0.03) * 2048 + 40 * chance(n), y = 26 + 62 * chance(n + 5), w = 54 + 46 * chance(n + 9); c.fillStyle = "#e9f8fb"; trace(c, [[x - w, y + 10], [x - w * 0.5, y - 8], [x, y - 20], [x + w * 0.5, y - 6], [x + w, y + 10], [x, y + 14]], true); c.fill(); }
  for (let n = 0; n < 22; n += 1) { const x = n * 93 + 30 * chance(n * 3), w = 46 + 40 * chance(n + 2), h = 26 + 44 * chance(n * 1.7); inked(c, [[x, 190], [x, 190 - h], [x + w / 2, 190 - h - (n % 3 ? 0 : 18)], [x + w, 190 - h], [x + w, 190]], n % 2 ? "#b8cfd0" : "#a3c0c8", "", { width: 2.5 }); if (n % 5 === 2) inked(c, [[x + 14, 190 - h], [x + 14, 128 - h * 0.8], [x + 24, 112 - h * 0.8], [x + 34, 128 - h * 0.8], [x + 34, 190 - h]], "#a3c0c8", "", { width: 2.5 }); }
});
/** Wer auf der anderen Seite spielt: Brille, blaue Weste. Mit Klecks hebt er die Hände. */
const rival = (out: boolean) => part(`gegner${out}`, 150, 230, (c) => {
  const o = { width: 5 } as const; for (const s of [-1, 1]) { inked(c, [[75 + s * 6, 138], [75 + s * 30, 138], [75 + s * 32, 206], [75 + s * 12, 206]], "#3c4560", "#282f45", { ...o, light: [-5, 0] }); inked(c, box(75 + s * 22 - 16, 202, 75 + s * 22 + 16, 222), "#2a2633", "", o); }
  const arm = (points: readonly P2[]) => { stroke(c, points, INK, 27); stroke(c, points, "#3f7fe0", 17); };
  if (out) for (const s of [-1, 1]) { arm([[75 + s * 30, 84], [75 + s * 54, 62], [75 + s * 50, 26]]); inked(c, oval(75 + s * 50, 18, 11), "#4b4341", "", o); } else arm([[106, 84], [120, 112], [88, 118]]);
  inked(c, [[40, 76], [75, 66], [110, 76], [110, 146], [40, 146]], "#3f7fe0", "#2553a0", { ...o, light: [-16, -4] }); inked(c, [[52, 90], [98, 90], [98, 132], [52, 132]], "#3c4560", "#282f45", { ...o, light: [-10, -3] });
  inked(c, oval(75, 42, 27, 28), "#3c4560", "#282f45", { ...o, round: true, light: [-9, -5] }); inked(c, [[52, 38], [98, 38], [96, 54], [54, 54]], "#9fe3f0", "#5fb3c8", { width: 4.5, light: [-10, -3] });
  if (out) { for (const [x, y, r] of [[70, 104, 17], [86, 116, 11], [58, 118, 8], [84, 92, 7], [66, 130, 5]]) disc(c, "#ff5a3c", x, y, r); } else { arm([[44, 84], [34, 112], [64, 122]]); inked(c, [[22, 108], [104, 108], [104, 122], [70, 124], [66, 142], [54, 142], [52, 124], [22, 120]], "#4a4560", "#2f2b41", { ...o, light: [-6, -3] }); inked(c, oval(72, 98, 14, 11), "#58b368", "#3a7d48", { ...o, light: [-4, -3] }); for (const x of [52, 96]) inked(c, oval(x, 122, 9), "#4b4341", "", { width: 4 }); }
});
const splat = (mine: boolean) => part(`klecks${mine}`, 64, 64, (c) => { c.fillStyle = mine ? "#ff5a3c" : "#3f86e8"; trace(c, Array.from({ length: 15 }, (_, n): P2 => { const a = (n / 15) * TAU, r = 15 + 13 * chance(n * 3.1 + 2); return [32 + Math.cos(a) * r, 31 + Math.sin(a) * r]; }), true); c.fill(); c.strokeStyle = INK; c.lineWidth = 2.2; c.stroke(); for (const [x, y, r] of [[56, 14, 4], [9, 50, 3.5], [52, 56, 3]]) { disc(c, INK, x, y, r + 1.4); disc(c, mine ? "#ff5a3c" : "#3f86e8", x, y, r); } });
/** Was er selbst in den Händen hält: den Markierer, oben der Behälter mit Farbkugeln. Rote Ärmel, dunkle Hände. */
const marker = () => part("markierer", 340, 240, (c) => {
  const o = { width: 5 } as const; inked(c, [[250, 240], [214, 168], [252, 146], [340, 196], [340, 240]], "#f04a31", "#a82a1a", { ...o, light: [-10, -8] }); inked(c, [[20, 240], [72, 176], [108, 198], [92, 240]], "#f04a31", "#a82a1a", { ...o, light: [-8, -6] });
  inked(c, [[66, 44], [88, 34], [268, 138], [276, 186], [236, 190], [70, 72]], "#57506f", "#383350", { ...o, light: [0, -12] }); inked(c, [[40, 26], [56, 18], [98, 44], [84, 60]], "#9aa4c0", "#6a7391", { ...o, light: [0, -6] }); inked(c, [[196, 168], [232, 176], [238, 234], [204, 240]], "#383350", "", o);
  inked(c, [[150, 66], [172, 32], [216, 32], [240, 62], [226, 104], [182, 100]], "#58b368", "#3a7d48", { ...o, round: true, light: [-9, -7] }); for (const [x, y] of [[178, 58], [196, 50], [212, 62], [194, 70]]) inked(c, oval(x, y, 8), "#ff5a3c", "", { width: 3 });
  inked(c, [[88, 176], [102, 142], [130, 122], [152, 130], [150, 156], [116, 198]], "#4b4341", "#332d2c", { ...o, round: true, light: [-5, -5] }); inked(c, [[206, 190], [200, 162], [222, 148], [254, 154], [262, 182], [236, 204]], "#4b4341", "#332d2c", { ...o, round: true, light: [-5, -5] }); for (const y of [164, 176]) stroke(c, [[208, y], [224, y + 3]], INK, 3.5);
});
const townMap = () => part("stadtplan", 16 * 7 + 8, 11 * 7 + 8, (c) => { fill(c, INK, 0, 0, 120, 85); TOWN.forEach((row, y) => [...row].forEach((cell, x) => fill(c, cell === "." ? "#e9dcc0" : "#6b6478", 4 + x * 7, 4 + y * 7, 4 + x * 7 + 7.2, 4 + y * 7 + 7.2))); });
type Face = { ax: number; ay: number; bx: number; by: number; cell: string; dark: boolean; deep: number; part: number };
function paintTactics(c: C, s: Tactics) {
  const { look, time } = s, cos = Math.cos(look), sin = Math.sin(look), mid = VIEW.w / 2, bob = s.keys[0] ? 3.2 * Math.abs(Math.sin(s.stride * 5)) : 0, horizon = SKYLINE + bob - 5 * s.flash;
  /** In sein Bild: wie weit zur Seite, wie tief. */
  const seen = (x: number, y: number): P2 => [-(x - s.x) * sin + (y - s.y) * cos, (x - s.x) * cos + (y - s.y) * sin], turnAt = ((look / TAU) % 1 + 1) % 1, strip = turnAt * 2048 * 1;
  for (const shift of [0, 2048]) { const x = shift - strip; if (x < VIEW.w && x > -2048) c.drawImage(sky(), x, horizon - 188); } fill(c, "#e3c48d", 0, horizon, VIEW.w, VIEW.h);
  // Welche Wände man sieht: ein Strahl alle acht Bildpunkte, jede getroffene Seite einmal.
  const faces = new Map<number, Face>();
  for (let px0 = 4; px0 < VIEW.w; px0 += 8) {
    const k = (px0 - mid) / FOCUS, dx = cos - sin * k, dy = sin + cos * k; let [mx, my] = [Math.floor(s.x), Math.floor(s.y)], side = 0; const [stepX, stepY, deltaX, deltaY] = [Math.sign(dx) || 1, Math.sign(dy) || 1, Math.abs(1 / (dx || 1e-9)), Math.abs(1 / (dy || 1e-9))]; let nextX = (dx < 0 ? s.x - mx : mx + 1 - s.x) * deltaX, nextY = (dy < 0 ? s.y - my : my + 1 - s.y) * deltaY;
    for (let n = 0; n < 40; n += 1) { if (nextX < nextY) { nextX += deltaX; mx += stepX; side = 0; } else { nextY += deltaY; my += stepY; side = 1; } if (TOWN[my]?.[mx] !== ".") break; }
    const key = my * 64 + mx * 4 + side * 2 + (side ? Number(stepY > 0) : Number(stepX > 0)); if (faces.has(key) || !TOWN[my]?.[mx]) continue; const [ax, ay, bx, by] = side ? (stepY > 0 ? [mx, my, mx + 1, my] : [mx + 1, my + 1, mx, my + 1]) : stepX > 0 ? [mx, my + 1, mx, my] : [mx + 1, my, mx + 1, my + 1];
    const [, da] = seen(ax, ay), [, db] = seen(bx, by); faces.set(key, { ax, ay, bx, by, cell: TOWN[my][mx], dark: side === 0 ? stepX > 0 : stepY < 0, deep: (Math.max(da, 0.05) + Math.max(db, 0.05)) / 2, part: mx * 3 + my * 5 });
  }
  const edges = new Map<string, number>(); for (const { ax, ay, bx, by } of faces.values()) for (const key of [`${ax} ${ay} ${ax === bx}`, `${bx} ${by} ${ax === bx}`]) edges.set(key, (edges.get(key) ?? 0) + 1);
  /** Eine Strecke am Boden, vorn abgeschnitten: zwei Stellen im Bild, und wie nah jede ist. */
  const line = (ax: number, ay: number, bx: number, by: number): readonly [number, number, number, number] | null => { let [xa, za] = seen(ax, ay), [xb, zb] = seen(bx, by); const near = 0.08; if (za < near && zb < near) return null; if (za < near) { const k = (near - za) / (zb - za); xa += (xb - xa) * k; za = near; } else if (zb < near) { const k = (near - zb) / (za - zb); xb += (xa - xb) * k; zb = near; } return [mid + (xa / za) * FOCUS, FOCUS / za, mid + (xb / zb) * FOCUS, FOCUS / zb]; };
  const quad = (l: readonly [number, number, number, number], from: number, to: number, a = 0, b = 1) => { const [xa, ka, xb, kb] = l, lap = a === 0 && b === 1 ? 0.7 * Math.sign(xb - xa) : 0, at = (k: number): P2 => [mix(xa, xb, k), mix(ka, kb, k)], [pa, qa] = at(a), [pb, qb] = at(b); trace(c, [[pa - lap, horizon + (EYE - to) * qa], [pb + lap, horizon + (EYE - to) * qb], [pb + lap, horizon + (EYE - from) * qb], [pa - lap, horizon + (EYE - from) * qa]]); };
  /** So weit entlang der Wand ist es im Bild: Was näher ist, wird breiter. */
  const along = ([, ka, , kb]: readonly [number, number, number, number], t: number) => (t * ka) / (kb + t * (ka - kb) || 1);
  // Der Schatten der Häuser auf dem Boden, mit harter Kante
  c.fillStyle = "#b9925f"; for (const { ax, ay, bx, by, dark } of faces.values()) if (dark) { const nx = (by - ay) * 0.62, ny = (ax - bx) * 0.62, corners = [[ax, ay], [bx, by], [bx + nx, by + ny], [ax + nx, ay + ny]].map(([x, y]) => seen(x, y)); if (corners.every(([, z]) => z > 0.1)) { trace(c, corners.map(([x, z]): P2 => [mid + (x / z) * FOCUS, horizon + (EYE * FOCUS) / z])); c.fill(); } }
  type Item = { deep: number; draw: () => void }; const items: Item[] = [...faces.values()].map(({ ax, ay, bx, by, cell, dark, deep, part: luck }) => ({ deep, draw: () => {
    const l = line(ax, ay, bx, by); if (!l) return; const [lit, shade, band, bandDark] = HOUSES[cell], thin = clamp(Math.max(l[1], l[3]) / 90, 0.8, 4); c.lineJoin = "round"; quad(l, 0, HIGH); c.fillStyle = dark ? shade : lit; c.fill(); quad(l, 0, 0.3); c.fillStyle = dark ? bandDark : band; c.fill(); quad(l, HIGH - 0.1, HIGH + 0.03); c.fillStyle = dark ? bandDark : band; c.fill(); c.strokeStyle = INK; c.lineWidth = thin; c.stroke();
    if (cell > "9") { const [a, b] = [along(l, 0.16), along(l, 0.84)]; quad(l, 0, 0.92, a, b); c.fillStyle = dark ? "#2c5a62" : "#3f8a8f"; c.fill(); c.stroke(); for (const h of [0.3, 0.6]) { quad(l, h, h + 0.012, a, b); c.fillStyle = INK; c.fill(); } } else if (luck % 3 === 0) { const [a, b] = [along(l, 0.3), along(l, 0.7)]; quad(l, 0.56, 0.98, a, b); c.fillStyle = "#31405e"; c.fill(); c.stroke(); quad(l, 0.53, 0.57, along(l, 0.24), along(l, 0.76)); c.fillStyle = dark ? bandDark : band; c.fill(); c.stroke(); }
    quad(l, 0, 0.005); c.lineWidth = thin; c.stroke();
    // Wo die Hauswand aufhört, steht eine Linie.
    for (const [x, y, at, k] of [[ax, ay, l[0], l[1]], [bx, by, l[2], l[3]]]) if (edges.get(`${x} ${y} ${ax === bx}`) === 1) stroke(c, [[at, horizon + (EYE - HIGH - 0.03) * k], [at, horizon + EYE * k]], INK, clamp(k / 90, 0.8, 5));
  } }));
  const stands = (x: number, y: number, wide: number, high: number, picture: () => HTMLCanvasElement, lift = 0, sway = 0, nearer = 0) => { const [u, z] = seen(x, y); if (z > 0.3) items.push({ deep: z - nearer, draw: () => { const k = FOCUS / z; c.drawImage(picture(), mid + (u - wide / 2 + sway) * k, horizon + (EYE - lift - high) * k, wide * k, high * k); } }); };
  for (const [n, [x, y]] of CRATES.entries()) stands(x, y, 0.56, 0.5, n % 2 ? barrel : crate);
  for (const one of s.rivals) if (one.out < 1.6) stands(one.x, one.y, 0.56, 0.86, () => rival(one.out >= 0), one.out > 0.9 ? -0.9 * ease(one.out, 0.9, 1.6) : 0, one.out < 0 ? 0.1 * wave(time + one.x, 1.7) : 0);
  for (const { x, y, h, size, mine } of s.splats) stands(x, y, size * 2, size * 2, () => splat(mine), h, 0, 0.6);
  items.sort((a, b) => b.deep - a.deep).forEach(({ draw }) => draw());
  // Die Kugel fliegt, und der Markierer ruckt.
  const low = (s.reload > 0 ? 70 * Math.sin(Math.PI * clamp(s.reload / 1.5, 0, 1)) : 0) + bob * 1.6, sway = 9 * s.lane + 5 * Math.sin(s.stride * 2.5), { flash } = s; if (flash > 0.2) { const k = 1 - flash; disc(c, INK, mix(474, 388, k), mix(196, SKYLINE + 2, k), 9 * flash + 2); disc(c, "#ff5a3c", mix(474, 388, k), mix(196, SKYLINE + 2, k), 7 * flash + 1); }
  c.drawImage(marker(), 428 + sway + 12 * flash, 150 + low + 9 * flash);
  const wide = 9 + 9 * flash + (s.keys[0] ? 5 : 0); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { stroke(c, [[mid + a * wide, SKYLINE + b * wide], [mid + a * (wide + 13), SKYLINE + b * (wide + 13)]], INK, 6.5); stroke(c, [[mid + a * wide, SKYLINE + b * wide], [mid + a * (wide + 13), SKYLINE + b * (wide + 13)]], "#7dffb0", 3); }
  if (s.smear > 0) { c.globalAlpha = clamp(s.smear * 1.6, 0, 1); for (const [x, y, r] of [[40, 226, 150], [716, 126, 170], [610, 20, 92]]) c.drawImage(splat(false), x - r / 2, y - r / 2, r, r); c.globalAlpha = 1; }
  // Die Anzeigen
  c.drawImage(townMap(), 12, 12); const [hx, hy] = [16 + s.x * 7, 16 + s.y * 7]; for (const one of s.rivals) if (one.out < 0 && one.seen > 0) disc(c, "#3f7fe0", 16 + one.x * 7, 16 + one.y * 7, 4); c.save(); c.translate(hx, hy); c.rotate(look); inked(c, [[9, 0], [-6, -6], [-3, 0], [-6, 6]], LIFE, "", { width: 2.5 }); c.restore();
  const up = s.rivals.filter(({ out }) => out < 0).length; fill(c, INK, 272, 8, 496, 46); fill(c, LIFE, 276, 12, 334, 42); fill(c, "#3f7fe0", 434, 12, 492, 42); write(c, String(s.score[0]), 305, 36, { size: 27, weight: 850, color: "#fff", center: true }); write(c, String(s.score[1]), 463, 36, { size: 27, weight: 850, color: "#fff", center: true }); write(c, `${Math.floor(Math.max(0, s.timer) / 60)}:${String(Math.floor(Math.max(0, s.timer) % 60)).padStart(2, "0")}`, 384, 35, { size: 23, weight: 750, color: s.timer < 15 ? "#ff8f7a" : PAPER, center: true });
  for (let n = 0; n < 5; n += 1) { disc(c, INK, 258 - n * 17, 26, 8); disc(c, n < s.mates + Number(s.health > 0) ? LIFE : "#5b5668", 258 - n * 17, 26, 5); disc(c, INK, 510 + n * 17, 26, 8); disc(c, n < up ? "#3f7fe0" : "#5b5668", 510 + n * 17, 26, 5); }
  s.news.forEach(({ out, mine }, n) => { const w = 82 + out.length * 9.5; fill(c, INK, 756 - w, 54 + n * 29, 756, 78 + n * 29); disc(c, mine ? "#ff5a3c" : "#3f86e8", 756 - w + 16, 66 + n * 29, 7); write(c, `${out} raus`, 756 - w + 30, 72 + n * 29, { size: 16, weight: 700, color: mine ? PAPER : "#ffb3a3" }); });
  fill(c, INK, 12, 318, 176, 354); fill(c, PAPER, 22, 332, 40, 340); fill(c, PAPER, 27, 327, 35, 345); gauge(c, 50, 328, 114, 15, s.health, s.health < 0.35 ? "#ff6a4f" : GREEN); fill(c, INK, 642, 318, 756, 354); write(c, s.reload > 0 ? "…" : String(s.ammo), 672, 345, { size: 27, weight: 850, color: s.ammo < 7 ? "#ff8f7a" : PAPER, center: true }); write(c, "| 96", 698, 344, { size: 20, weight: 700, color: "#b9b3c9" });
  if (s.pause && s.pause.t > 0.5 && s.over < 0) banner(c, s.pause.won ? "Runde gewonnen!" : s.health <= 0 ? "Erwischt!" : "Runde verloren", s.pause.t - 0.5, s.pause.won ? GOLD : "#9fc0ee", 118); if (s.over >= 0) banner(c, s.result === "gewonnen" ? `Gewonnen ${s.score[0]} : ${s.score[1]}` : `Verloren ${s.score[0]} : ${s.score[1]}`, s.over + 0.3, s.result === "gewonnen" ? GOLD : "#9fc0ee", 118);
}
const CRATES: readonly P2[] = [[1.4, 2.6], [4.5, 1.5], [6.4, 3.25], [9.5, 2.7], [14.6, 1.5], [9.5, 5.6], [11.4, 4.3], [14.6, 7.3], [12.4, 9.6], [9.4, 8.4], [4.6, 7.25], [1.4, 9.5], [3.3, 9.6], [6.9, 7.75]];
const crate = () => part("kiste", 112, 100, (c) => { inked(c, [[8, 18], [104, 18], [104, 96], [8, 96]], "#d09a5a", "#9a6632", { width: 5, light: [-16, -6] }); inked(c, [[8, 18], [20, 4], [92, 4], [104, 18]], "#e6b878", "", { width: 5 }); stroke(c, [[14, 24], [98, 90]], INK, 13); stroke(c, [[14, 24], [98, 90]], "#e0ad6c", 6); inked(c, box(8, 18, 104, 30), "#e0ad6c", "", { width: 4 }); inked(c, box(8, 84, 104, 96), "#b97f45", "", { width: 4 }); });
const barrel = () => part("fass", 112, 100, (c) => { inked(c, [[26, 12], [86, 12], [94, 50], [86, 94], [26, 94], [18, 50]], "#4f9fb5", "#33738a", { width: 5, light: [-16, -3], round: false }); inked(c, oval(56, 13, 30, 8), "#7cc0d0", "", { width: 4.5 }); for (const y of [36, 68]) stroke(c, [[20, y], [92, y]], INK, 5); });

// --- Alle zusammen --------------------------------------------------------------------------------------
export type Game = Raid | Football | Dungeon | Tactics;
const STARTS: Record<GameName, (seed: number) => Game> = { schlachtzug: startRaid, fussball: startFootball, verlies: startDungeon, taktik: startTactics };
const steps = (state: Game, dt: number) => { switch (state.game) { case "schlachtzug": return stepRaid(state, dt); case "fussball": return stepFootball(state, dt); case "verlies": return stepDungeon(state, dt); case "taktik": return stepTactics(state, dt); } };
/** Eine neue Partie. */
export const startGame = (game: GameName, seed: number): Game => STARTS[game](seed);
/** Eine eigene Kopie, damit der alte Stand bleibt, wie er war. */
const copied = <T,>(value: T): T => (Array.isArray(value) ? value.map(copied) : value !== null && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, copied(one)])) : value) as T;
/** Der Stand nach so vielen Sekunden. In `events` steht, was dabei geschehen ist. Gerechnet wird in festen Schritten: Ob man oft oder selten fragt, ändert nichts. */
export function advance<T extends Game>(state: T, seconds: number): T {
  const next = copied(state) as Game; next.events = []; next.rest += Math.max(0, seconds);
  while (next.rest >= STEP - 1e-9) { next.rest -= STEP; next.time += STEP; if (next.over >= 0) next.over += STEP; steps(next, STEP); }
  return next as T;
}
function drawGame(c: C, state: Game) { switch (state.game) { case "schlachtzug": return paintRaid(c, state); case "fussball": return paintFootball(c, state); case "verlies": return paintDungeon(c, state); case "taktik": return paintTactics(c, state); } }
const sheetOf = (sheet: HTMLCanvasElement) => { const c = sheet.getContext("2d")!; c.setTransform(sheet.width / VIEW.w, 0, 0, sheet.height / VIEW.h, 0, 0); c.globalAlpha = 1; return c; };
export const paintGame = (sheet: HTMLCanvasElement, state: Game) => drawGame(sheetOf(sheet), state);

// --- Welches Spiel, und wie lange -----------------------------------------------------------------------
/** Was er gern spielt: 2 heisst doppelt so oft wie 1, 0 heisst nie. Was fehlt, zählt 1. */
export type Favourites = Partial<Record<GameName, number>>;
/** So lange bleibt er bei einem Spiel, und so weit rückt der Wechsel vor oder zurück (Sekunden): eine gute Viertelstunde bis gut eine halbe. */
export const SPELL = { mean: 25 * 60, sway: 5 * 60 };
const turnsAt = (n: number) => n * SPELL.mean + (chance(n * 0.73 + 2.1) * 2 - 1) * SPELL.sway;
function drawn(n: number, from: readonly GameName[], likes: Favourites): GameName | null {
  const weight = (name: GameName) => Math.max(0, likes[name] ?? 1), sum = from.reduce((all, name) => all + weight(name), 0); let left = chance(n * 1.37 + 5.3) * sum;
  for (const name of from) { left -= weight(name); if (left < 0 && weight(name) > 0) return name; } return null;
}
/**
 * Welches Spiel zu dieser Uhrzeit läuft (Sekunden, egal ab wann gezählt). Es hängt nur an der Uhr: Wer die App schliesst und wieder öffnet,
 * findet ihn beim selben Spiel. Zweimal hintereinander kommt dasselbe nur, wenn es keine andere Wahl gibt.
 */
export function gameAt(seconds: number, choice: readonly GameName[] = GAME_NAMES, likes: Favourites = {}): GameName {
  let n = Math.floor(seconds / SPELL.mean); if (seconds < turnsAt(n)) n -= 1; else if (seconds >= turnsAt(n + 1)) n += 1;
  const able = choice.filter((name) => (likes[name] ?? 1) > 0), from = able.length ? able : choice; if (from.length < 3) return from[((n % from.length) + from.length) % from.length];
  // Die geraden Abschnitte würfeln frei, die ungeraden nehmen etwas anderes als ihre Nachbarn.
  const free = (k: number) => drawn(k, from, likes) ?? from[0]; if (n % 2 === 0) return free(n);
  const beside = [free(n - 1), free(n + 1)]; return drawn(n, from.filter((name) => !beside.includes(name)), likes) ?? from.find((name) => !beside.includes(name)) ?? from[0];
}

// --- Die Konsole: Partie an Partie ----------------------------------------------------------------------
/** `nochmal`: Die nächste Partie geht los. `wechsel`: Er nimmt ein anderes Spiel. */
export type ConsoleEvent = GameEvent | "nochmal" | "wechsel";
export type Console = {
  game: Game; /** Die wievielte Partie. */ round: number; /** Das Auswahlbild: seit wann, woher und wohin; null: Es wird gespielt. */ menu: { t: number; from: GameName; to: GameName } | null;
  /** Wie weit das Pausenbild zu ist. */ hold: number; /** Sekunden seit dem letzten Jubel (und wie gross er war), der letzten Niederlage und dem letzten Treffer. */ joy: number; glee: number; grief: number; jolt: number; events: ConsoleEvent[];
};
/** So lange bleibt das Ergebnis stehen, und so lange sucht er aus. */
const RESULT = 5.5, MENU = 3.6, LONG_AGO = 99;
/** Einschalten. `warm`: So viele Sekunden läuft die Partie schon, damit man mitten hineinkommt. */
export const startConsole = (game: GameName, seed: number, warm = 0): Console => ({ game: warm > 0 ? advance(startGame(game, seed), warm) : startGame(game, seed), round: 0, menu: null, hold: 0, joy: LONG_AGO, glee: 0, grief: LONG_AGO, jolt: LONG_AGO, events: [] });
/** Weiterspielen. `want` ist das Spiel, das dran ist: Gewechselt wird erst, wenn die Partie zu Ende ist. In der Pause steht alles. */
export function play(console: Console, seconds: number, { want = console.game.game, paused = false }: { want?: GameName; paused?: boolean } = {}): Console {
  const next: Console = { ...console, hold: towards(console.hold, paused ? 1 : 0, seconds * 4), events: [] }; if (paused || next.hold > 0) return next;
  for (const key of ["joy", "grief", "jolt"] as const) next[key] = Math.min(LONG_AGO, next[key] + seconds);
  const fresh = (game: GameName) => { next.round += 1; next.game = startGame(game, next.game.seed + 1); };
  if (next.menu) { const t = next.menu.t + seconds; next.menu = { ...next.menu, t }; if (t >= MENU) { fresh(next.menu.to); next.menu = null; } return next; }
  next.game = advance(next.game, seconds); next.events = [...next.game.events];
  for (const event of next.events) { if (event === "gewonnen" || event === "tor") { next.joy = 0; next.glee = 1; } else if (event === "punkt" && next.joy > 2) { next.joy = 0; next.glee = 0.35; } else if (event === "verloren") next.grief = 0; else if (event === "treffer") next.jolt = 0; }
  if (next.game.over > RESULT) { if (want === next.game.game) { fresh(want); next.events.push("nochmal"); } else { next.menu = { t: 0, from: next.game.game, to: want }; next.events.push("wechsel"); } }
  return next;
}
/** Was er mit Händen und Körper tut, dazu Jubel, Zusammensacken und Zucken (0 bis 1). */
export type Body = Feel & { cheer: number; slump: number; flinch: number; /** Er spielt gerade wirklich; sonst liegen die Hände still. */ busy: number };
const arc = (t: number, up: number, until: number, down: number) => ease(t, 0, up) * (1 - ease(t, until, until + down));
export function bodyOf({ game, menu, hold, joy, glee, grief, jolt }: Console): Body {
  const busy = (1 - hold) * (menu ? 0.4 : game.over >= 0 ? 0 : 1), { lane, tight, mouse, click, keys } = feelOf(game), browse = menu ? { x: wave(menu.t, 2.6) * 0.5, y: wave(menu.t, 1.9) * 0.3 } : mouse;
  return { lane: lane * busy, tight: tight * busy, mouse: browse, click: click * busy, keys: menu || busy < 1 ? [0, 0, 0, 0] : keys, cheer: glee * arc(joy, 0.3, glee > 0.6 ? 1.7 : 0.5, 0.6), slump: arc(grief, 0.5, 2.6, 1.1), flinch: (1 - ease(jolt, 0.05, 0.4)) * ease(jolt, -0.05, 0.05) * busy, busy };
}

/** Ein kleines Bild aus jedem Spiel, für die Auswahl. Je Durchgang wird höchstens eines neu gemalt, damit nichts stockt. */
function cover(name: GameName): HTMLCanvasElement { return part(`auswahl ${name}`, VIEW.w / 2, VIEW.h / 2, (c) => { c.scale(0.5, 0.5); drawGame(c, advance(startGame(name, 5), name === "fussball" ? 7 : 11)); }); }
const MENU_ORDER: readonly GameName[] = ["schlachtzug", "fussball", "verlies", "taktik"], TILE = { w: 286, h: 128, x: 90, y: 28, dx: 302, dy: 164 };
function paintMenu(c: C, { t, from, to }: NonNullable<Console["menu"]>) {
  const { w, h } = VIEW, start = MENU_ORDER.indexOf(from), goal = MENU_ORDER.indexOf(to), steps = (goal - start + 4) % 4, at = (start + Math.min(steps, Math.floor(clamp((t - 0.5) / 1.5, 0, 1) * (steps + 0.01)))) % 4, grow = ease(t, MENU - 0.75, MENU - 0.15); fill(c, "#2b2740", 0, 0, w, h); for (let n = 0; n < 9; n += 1) fill(c, "#322e4a", n * 96 - 20, 0, n * 96 + 28, h);
  let fresh = false; const spot = (n: number) => [TILE.x + (n % 2) * TILE.dx, TILE.y + Math.floor(n / 2) * TILE.dy] as const;
  const tile = (n: number, x: number, y: number, tw: number, th: number, line: number) => { const name = MENU_ORDER[n], ready = made.has(`auswahl ${name}`); fill(c, INK, x - line, y - line, x + tw + line, y + th + line); if (ready || !fresh) { c.drawImage(cover(name), x, y, tw, th); fresh ||= !ready; } };
  MENU_ORDER.forEach((name, n) => { const [x, y] = spot(n), chosen = n === at; if (chosen) fill(c, GOLD, x - 9, y - 9, x + TILE.w + 9, y + TILE.h + 9); tile(n, x, y, TILE.w, TILE.h, chosen ? 4 : 5); write(c, GAMES[name].title, x + 2, y + TILE.h + 25, { size: 20, weight: chosen ? 850 : 700, color: chosen ? GOLD : "#cfc8e6" }); });
  if (grow > 0) { const [x, y] = spot(goal); tile(goal, x * (1 - grow), y * (1 - grow), mix(TILE.w, w, grow), mix(TILE.h, h, grow), 5); }
}
/** Malt, was auf dem Schirm ist: die Partie, die Auswahl, darüber die Pause. */
export function paintConsole(sheet: HTMLCanvasElement, { game, menu, hold }: Console) {
  const c = sheetOf(sheet); if (menu) paintMenu(c, menu); else drawGame(c, game); if (hold <= 0) return;
  const { w, h } = VIEW, shut = ease(hold, 0, 1); c.globalAlpha = 0.6 * shut; fill(c, INK, 0, 0, w, h); c.globalAlpha = shut; const x = w / 2, y = h / 2 - 14;
  for (const side of [-1, 1]) { fill(c, INK, x + side * 24 - 18, y - 52, x + side * 24 + 18, y + 52); fill(c, PAPER, x + side * 24 - 13, y - 47, x + side * 24 + 13, y + 47); } shout(c, "Pause", x, y + 96, 32, PAPER); c.globalAlpha = 1;
}

// --- Was er dazu sagt -----------------------------------------------------------------------------------
const WORDS: Record<GameName, Partial<Record<ConsoleEvent, readonly string[]>>> = {
  schlachtzug: { gewonnen: ["Der Riese liegt. Noch eine Runde.", "Geschafft. Und alle stehen noch, fast."], verloren: ["Zu spät ausgewichen. Noch eine Runde.", "Das war nichts. Gleich nochmal."], knapp: ["Heilung. Heilung!"], wechsel: ["Genug Riesen für heute."] },
  fussball: { tor: ["Tor!", "Drin!", "So macht man das."], gewonnen: ["Gewonnen. Noch eine Runde.", "Abpfiff. Schönes Spiel."], verloren: ["Verloren. Revanche.", "Noch eine Runde. Die hole ich mir."], knapp: ["Uh, knapp."], wechsel: ["Genug gekickt."] },
  verlies: { gewonnen: ["Das Verlies ist leer. Noch eins.", "Unten angekommen. Und die Truhe ist meine."], verloren: ["Das waren zu viele. Noch eine Runde.", "Ich hätte früher trinken sollen."], punkt: ["Oh, was Seltenes."], knapp: ["Trank. Wo ist der Trank."], wechsel: ["Genug Verlies, ich brauche Licht."] },
  taktik: { gewonnen: ["Gewonnen. Noch eine Runde.", "Sieben Runden. Das reicht ihnen."], punkt: ["Runde gewonnen."], verloren: ["Die waren besser. Noch eine Runde.", "Verloren. Aber knapp."], knapp: ["Einer noch."], wechsel: ["Genug geschlichen."] },
};
/** Ein kurzer Satz zu dem, was gerade geschah, oder null. Grosses geht vor; `n` wählt die Fassung. Wie oft er redet, entscheidet der Aufrufer. */
export function remark({ game }: Console, events: readonly ConsoleEvent[], n: number): string | null {
  for (const event of ["wechsel", "gewonnen", "verloren", "tor", "knapp", "punkt"] as const) if (events.includes(event)) { const list = WORDS[game.game][event]; if (list) return list[Math.abs(Math.floor(n)) % list.length]; } return null;
}
/** Man spricht ihn an: Er drückt Pause. */
export const PAUSED = ["Moment, ich drücke Pause.", "Pause. Was gibt’s?", "Bin ganz da, es ist auf Pause."] as const;
/** „Was spielst du?“ Mit dem Stand der Partie. */
export function tellGame({ game }: Console): string {
  const ends = { gewonnen: "Gerade gewonnen.", verloren: "Gerade verloren.", unentschieden: "Gerade unentschieden." }, last = game.over >= 0 && game.result ? ` ${ends[game.result]}` : "";
  switch (game.game) {
    case "schlachtzug": return `Einen Schlachtzug.${last || ` Der Riese hat noch ${Math.max(1, Math.round(game.boss.hp * 100))} Prozent.`}`;
    case "fussball": { const [me, them] = game.score; return `Fußball.${last || ` Es steht ${me}:${them}${me > them ? " für mich" : me < them ? ", leider nicht für mich" : ""}.`}`; }
    case "verlies": { const left = levelOf(game.seed).packs.length - game.pack; return `Ich räume ein Verlies auf.${last || (left > 1 ? ` Noch ${left} Räume.` : " Gleich bin ich unten.")}`; }
    case "taktik": { const [me, them] = game.score; return `Eine Taktikrunde.${last || ` ${me}:${them}${me > them ? " für uns" : me < them ? " für die anderen" : ", alles offen"}.`}`; }
  }
}
