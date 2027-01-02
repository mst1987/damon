import { BRUSH, PAGES, SPOUT } from "@/figur3d/taetigkeit";
import { ball, join, loft, pill, ring, tone, tube, type Mesh } from "@/figur3d/formen";
import { turn, type V3 } from "@/figur3d/mathe";
import { block, CORAL, CREAM, GREEN, lathe, lit, many, mug, OAK, placed, settled, shellOf, shift, SKY, spun, stroke, SUN, toWorld, WHITE, group, type Shape, type Shell } from "@/wohnung/bauen";
import { onLeaf, OPEN, PAGE } from "@/wohnung/blatt";
import { paint } from "@/wohnung/farbe";
import { scarfParts } from "@/wohnung/schal";
import { bundle, envelope, POST, post, POST_CAN } from "@/wohnung/moebel-post";
import { PROJEKTE, projekte } from "@/wohnung/moebel-projekte";
import { boxInGroup, GROUPS, inGroup, STANDS, type GroupName } from "@/wohnung/lageplan";
import { DESK, DRAWERS, office } from "@/wohnung/moebel-arbeit";
import { BEANBAG, gaming, mouse, PC_CHAIR, PC_YAW, PLAY as GAMES, type Game } from "@/wohnung/moebel-gaming";
import { SHELF_AROUND, shelfParts } from "@/wohnung/moebel-hobby";
import { BASKET, DINNER, fridgeDoor, kitchen } from "@/wohnung/moebel-kueche";
import { AROUND, entrance, hall, living, NOOK, shelf, TELLY_GAME, TREE } from "@/wohnung/moebel-wohnen";
import type { RoomName } from "@/wohnung/vertrag";

export { ROOM } from "@/wohnung/bauen";
export { BOARD, OFFICE_SEAT } from "@/wohnung/moebel-arbeit";
export { BEANBAG, BEANBAG_YAW, MAT, PC_CHAIR, PC_PLACE, PC_YAW, SCREEN, TV, TV_PICTURE } from "@/wohnung/moebel-gaming";
export { BASKET, DINNER, FRIDGE, HANDLE, POT, POT_ROOM, SPLASH } from "@/wohnung/moebel-kueche";
export { DRESSER, NOOK, TELLY, TELLY_PICTURE, TV_SEAT } from "@/wohnung/moebel-wohnen";
export type { RoomName };

/**
 * Was in Damons Wohnung steht, in seinen Massen gebaut: Er ist gut 200 Einheiten
 * hoch. Jedes Zimmer hat eine Farbfamilie; Rot bleibt ihm vorbehalten. Alles
 * besteht aus einfachen Körpern, dazu kommen ein paar Tuschestriche auf den
 * Kanten. Die Zimmer haben eigene Dateien (`moebel-*.ts`), hier steht, was er in
 * die Hand nimmt, und worum er herumgeht. Ein Zimmer ohne Eintrag ist leer.
 */
/** Was man an welchem Platz spielt. */
export const PLAY: Readonly<Record<string, Game | undefined>> = { ...GAMES, fernseher: TELLY_GAME };

/** Mitte unten der Leinwand, wohin sie schaut, wie gross sie ist. Gemalt wird auf z = 1, davor ist nichts als der Pinsel. */
export const EASEL: V3 = inGroup("staffelei", [-108, 0, -222]), EASEL_YAW = GROUPS.staffelei.yaw - 0.8, PICTURE = { low: 56, wide: 70, high: 86 };
function easel(): Mesh[] {
  const put = (shape: Shape) => spun(shape, EASEL, EASEL_YAW), { low, wide, high } = PICTURE;
  return [// Die Beine lehnen hinter der Platte nach hinten, unten tragen sie die Leiste. So kann kein Holz durch das Bild kommen.
    ...[-1, 1].map((s) => paint(put(pill([s * 10, low + high + 22, -15], [s * 34, 0, -7], 2.6, 2.2, 8)), OAK)), paint(put(pill([0, low + high + 20, -17], [0, 0, -46], 2.4, 2, 8)), OAK), paint(put(block(0, low - 5, -1, wide + 14, 5, 17, 1.2, 9)), OAK), paint(put(block(0, low, -3, wide + 3, high + 3, 5, 0.8, 18)), CREAM),
    // Farbtöpfe am Boden
    ...([[30, 26, SKY], [48, 14, SUN], [20, 44, CORAL]] as const).flatMap(([x, z, color]) => [paint(put(lathe(x, 0, z, [[0, 8], [1, 9], [14, 9], [15, 9.6], [16, 8]])), WHITE), paint(put(lathe(x, 14.6, z, [[0, 7.8], [0.6, 2]])), { ...color, gloss: -1 })])];
}
/** Ein Punkt auf der Leinwand, von 0 bis 1 von oben links, in Einheiten der Welt (ohne das Zimmer). */
export function onPicture(u: number, v: number, before = 3): V3 {
  const x = (u - 0.5) * PICTURE.wide, [s, c] = [Math.sin(EASEL_YAW), Math.cos(EASEL_YAW)];
  return [(EASEL[0] + x * c + before * s) / 100, (PICTURE.low + (1 - v) * PICTURE.high) / 100, (EASEL[2] - x * s + before * c) / 100];
}
/** Die grosse Pflanze, die er giesst. */
export const PLANT: V3 = inGroup("pflanze", TREE);
export const READING_SEAT: V3 = inGroup("leseecke", NOOK.seat), READING_YAW = GROUPS.leseecke.yaw + NOOK.yaw;

// --- Was er in die Hand nimmt, jeweils um den Griff gebaut ----------------------------------------------
/** Was er beim Spielen in den Händen hält, um seine eigene Mitte gebaut. */
export function controller(): Mesh {
  const shell = tone("#f4f6ff", "#b9bfe6"), dark = tone("#2b2a3d", "#171624");
  return join(
    paint(placed(block(0, -4, 0, 30, 8, 16, 3, 3.4), turn(0.5, 0, 0)), shell),
    ...[-1, 1].flatMap((side) => [paint(tube([[side * 11, 0, 1], [side * 15, -1.5, 3], [side * 17, -6, 8]], [5.4, 5, 3.8], 12), shell), paint(pill([side * 7, 4, 0], [side * 7, 7.4, -1], 1.6, 2.6, 10), dark)]),
    paint(ball([12.5, 5.2, -2.5], [1.5, 1.2, 1.5], 8, 6), lit("#ff5fc0")), paint(ball([15.4, 4.6, 0], [1.5, 1.2, 1.5], 8, 6), lit("#4fe6ff")), paint(placed(block(-13.5, 3.8, -2.4, 5.4, 1.6, 1.8, 0.4), turn(0.3, 0, 0)), dark), paint(placed(block(-13.5, 3.8, -2.4, 1.8, 1.6, 5.4, 0.4), turn(0.3, 0, 0)), dark),
  );
}
function dumbbell(): Mesh { const dark = tone("#3d3a63", "#26233f"); return join(paint(pill([-15, 0, 0], [15, 0, 0], 2.6, 2.6, 10), tone("#dfe7ec", "#a9b8c4")), ...[-1, 1].flatMap((s) => [paint(spun(lathe(0, 0, 0, [[0, 9], [1, 10.5], [7, 10.5], [8, 9]], 18), [s * 11, 0, 0], 0, 0, -s * Math.PI / 2), dark), paint(spun(lathe(0, 0, 0, [[0, 6], [1, 7.5], [5, 7.5], [6, 6]], 16), [s * 19, 0, 0], 0, 0, -s * Math.PI / 2), CORAL)])); }
/** Ein Stück dickes Papier, gebogen wie eine Seite der Zeitung und knapp dahinter. */
function bent(side: -1 | 1): Shape {
  const [cols, rows] = [8, 7], points: V3[] = [], faces: [number, number, number][] = [], place = (layer: number, col: number, row: number) => layer * (cols + 1) * (rows + 1) + row * (cols + 1) + col, four = (a: number, b: number, c: number, d: number) => void (side > 0 ? faces.push([a, b, c], [a, c, d]) : faces.push([a, c, b], [a, d, c]));
  for (const back of [1.4, 2.3]) for (let row = 0; row <= rows; row += 1) for (let col = 0; col <= cols; col += 1) { const { at, facing } = onLeaf(OPEN, side, (col / cols) * 1.022, (row / rows) * 1.005 - 0.018); points.push([at[0] - facing[0] * back, at[1] - facing[1] * back, at[2] - facing[2] * back]); }
  for (let row = 0; row < rows; row += 1) for (let col = 0; col < cols; col += 1) { four(place(0, col, row), place(0, col + 1, row), place(0, col + 1, row + 1), place(0, col, row + 1)); four(place(1, col, row), place(1, col, row + 1), place(1, col + 1, row + 1), place(1, col + 1, row)); }
  for (let col = 0; col < cols; col += 1) { four(place(1, col, 0), place(1, col + 1, 0), place(0, col + 1, 0), place(0, col, 0)); four(place(0, col, rows), place(0, col + 1, rows), place(1, col + 1, rows), place(1, col, rows)); }
  for (let row = 0; row < rows; row += 1) { four(place(0, cols, row), place(1, cols, row), place(1, cols, row + 1), place(0, cols, row + 1)); four(place(1, 0, row), place(0, 0, row), place(0, 0, row + 1), place(1, 0, row + 1)); }
  return { points, faces };
}
const print = PAGES.buch, NEWS = tone("#f4f0e4", "#cfc8b4");
export const HELD = {
  controller, hantel: dumbbell, maus: mouse,
  /** Aufgeschlagen, die Mitte im Ursprung, die Seiten schauen zu ihm (-z). Gebaut nach `PAGES`. */
  buch: () => join(...[-1, 1].flatMap((s) => [
    paint(placed(block((s * print.wide) / 4, -print.high / 2, 0.4, print.wide / 2 + 0.6, print.high + 1.4, 1.8, 0.6, 9), turn(0, s * 0.1, 0)), SKY), paint(placed(block((s * print.wide) / 4, -print.high / 2 + 0.8, -1.5, print.wide / 2 - 1, print.high - 1, 2.4, 0.5, 9), turn(0, s * 0.1, 0)), CREAM),
    ...many(5, (n) => stroke([[s * 5, 11 - n * 5.2, -3.1 - 0.4 * Math.sign(s) * s], [s * 22, 11 - n * 5.2, -4.6]], 0.35)),
  ])),
  buchblatt: () => paint(block(print.wide / 4, -print.high / 2 + 1, 0, print.wide / 2 - 1, print.high - 2, 0.5, 0.2, 9), CREAM),
  /** Zusammengeklappt: der Falz bei x = 0, die Titelseite schaut nach +z. So liegt sie auf dem Sofa. */
  zeitung: () => join(paint(block(PAGE.wide / 2, -PAGE.high / 2, -1.1, PAGE.wide, PAGE.high, 2.2, 0.5, 14), NEWS), stroke([[5, 22, 0.2], [34, 22, 0.2]], 1.9), stroke([[4, 16, 0.2], [42, 16, 0.2]], 0.7), stroke([[5, 9, 0.2], [30, 9, 0.2]], 1.3), ...many(6, (n) => stroke([[5, 1 - n * 5, 0.2], [n % 2 ? 40 : 37, 1 - n * 5, 0.2]], 0.35))),
  /** Die inneren Seiten der aufgeschlagenen Zeitung: Sie schauen ringsum ein wenig heraus. Gebogen wie `OPEN`, der Ursprung ist unten am Falz. */
  zeitungblatt: () => join(...([-1, 1] as const).map((side) => paint(bent(side), NEWS))),
  /** Ein Umschlag und der Stoss im Arm, beide um ihre Mitte. */
  brief: () => join(...envelope(31, 20.5, undefined, { stamp: true, ink: 0.6 })), buendel: () => join(...bundle()),
  becher: () => join(...shift(0, 0, mug(0, -9, 0, tone("#eafaf6", "#8fc9bd")))),
  /** Der Henkel im Ursprung, die Spitze der Tülle bei `SPOUT`. */
  kanne: () => { const tin = tone("#4f9bd6", "#2f74b0"), dark = tone("#2f74b0", "#1f5488"); return join(paint(lathe(0, -36, 9, [[0, 14], [2, 15.5], [22, 13.5], [24, 11.5]]), tin), paint(tube([[0, -28, 22], [0, -18, 36], [0, -6, 47], SPOUT], [4, 3.2, 2.6, 2.6], 10), tin), paint(spun(lathe(0, 0, 0, [[0, 2.6], [4, 5.4], [5, 5.4]], 14), SPOUT, 0, 0.9, 0), dark), paint(tube([[0, -14, 22], [0, -3, 15], [0, 0, 4], [0, -2, -6], [0, -14, -6], [0, -26, -5]], [2, 2.2, 2.4, 2.4, 2.2, 2], 9), dark)); },
  /** Der Pinsel liegt längs der z-Achse: Die Spitze ist bei `BRUSH`, gehalten wird er im Ursprung. */
  pinsel: () => join(paint(pill([0, 0, -20], [0, 0, BRUSH - 15], 1.3, 1.9, 9), OAK), paint(pill([0, 0, BRUSH - 16], [0, 0, BRUSH - 12], 2.3, 2.5, 10), tone("#dfe7ec", "#a9b8c4")), paint(tube([[0, 0, BRUSH - 12.5], [0, 0, BRUSH - 9], [0, 0, BRUSH - 5], [0, 0, BRUSH]], [2.6, 3.3, 2.6, 0.5], 12), SKY)),
  /** Die Palette liegt auf seiner Hand, die Farben oben. */
  palette: () => join(paint(loft([[-0.9, 18, 13], [0, 19, 14], [0.9, 18.4, 13.4]].map(([y, a, b]) => ring(30, [a, b], 2.1, (u, v): V3 => [u, y, v]))), OAK), ...([[-11, 5, SKY], [-4, 9, SUN], [5, 9, CORAL], [12, 4, WHITE], [-12, -4, GREEN]] as const).map(([x, z, color]) => paint(ball([x, 1.3, z], [3.4, 1.2, 3], 10, 6), { ...color, gloss: -1 }))),
  /** Der Kochlöffel ist nach unten gebaut, gehalten im Ursprung. */
  kelle: () => join(paint(pill([0, 16, 0], [0, -36, 0], 1.9, 1.7, 8), OAK), paint(ball([0, -40, 0], [6, 5, 4], 12, 8), OAK)),
} as const satisfies Record<string, () => Mesh>;

/** Worum er herumgehen muss: links, rechts, hinten, vorn, im Zimmer gemessen. */
type Around = readonly [number, number, number, number];
export const SOLID: Record<string, readonly Around[]> = {
  kueche: [[-400, 90, -500, -392], [84, 218, -500, -380], [DINNER[0] - 46, DINNER[0] + 46, DINNER[2] + 30, DINNER[2] + 118], [DINNER[0] - 22, DINNER[0] + 22, DINNER[2] - 22, DINNER[2] + 22], [DINNER[0] - 98, DINNER[0] - 58, DINNER[2] + 76, DINNER[2] + 116], [-118, -50, -380, -336], [BASKET[0] - 42, BASKET[0] + 42, BASKET[2] - 28, BASKET[2] + 28]],
  heute: [...(Object.entries(AROUND) as [GroupName, readonly Around[]][]).flatMap(([name, boxes]) => boxes.map((box) => boxInGroup(name, box))), [EASEL[0] - 36, EASEL[0] + 36, EASEL[2] - 30, EASEL[2] + 22]],
  arbeit: [[DESK.l, DESK.r, DESK.back - 4, DESK.front], [DRAWERS.l, DRAWERS.r, DRAWERS.back - DRAWERS.open, DESK.back], [-136, -72, -322, -268], [140, 372, -500, -432], [-400, -338, -500, -412], [54, 96, -170, -130], boxInGroup("regal", [-118, 118, 0, 36])],
  gaming: [[-384, -76, -500, -388], [-384, -284, -500, -210], SHELF_AROUND, [PC_CHAIR[0] - 38, PC_CHAIR[0] + 38, PC_CHAIR[2] - 38, PC_CHAIR[2] + 38], boxInGroup("konsole", [285, 392, -378, -262]), [BEANBAG[0] - 58, BEANBAG[0] + 58, BEANBAG[2] - 58, BEANBAG[2] + 58], boxInGroup("sport", [118, 190, -180, -156])],
  post: POST.around, projekte: PROJEKTE.around,
};

const BUILD: Record<string, () => Mesh[]> = { heute: () => [...living(), ...easel()], arbeit: () => [...office(), ...group("regal", shelf(236, 212, 5, 2))], gaming, kueche: kitchen, post, projekte, flur: hall, eingang: entrance };
/** Die Möbel eines Zimmers, fertig an ihrem Platz: was steht, und was an der Rückwand oder an der Decke hängt. */
export function furnish(name: string, stand = STANDS[name]): { stands: Mesh[] } & Record<Shell, Mesh[]> {
  const all = settled(BUILD[name]?.() ?? [], stand), of = (part: Shell | undefined) => all.filter((one) => shellOf(one) === part); return { stands: of(undefined), hangs: of("hangs"), lid: of("lid") };
}
/** Alles davon in einem Netz. Eine Einheit der Welt sind hundert der Figur. */
export const buildRoom = (name: string): Mesh => { const { stands, hangs, lid } = furnish(name); return toWorld(join(...stands, ...hangs, ...lid)); };
/** Teile, die sich bewegen, in Einheiten der Welt. Nur der Schal hat die Masse seines Körpers, den trägt er. */
export const buildParts = (): Record<string, Mesh> => ({ tuer: toWorld(join(...fridgeDoor())), ...shelfParts(), ...scarfParts() });

/** Die Zeitung auf dem Polster, rechts neben ihm: Ihr Falz, und flach gelegt, oben ist hinten. */
export const LAID = { at: inGroup("couch", [-226, 45.9, -370]), turned: [-Math.PI / 2, GROUPS.couch.yaw - 0.1, 0] as const };
/** Was auf ihn wartet, solange er es nicht in der Hand hat: die Kanne neben der Pflanze, das Buch auf der Lehne, die Zeitung neben ihm auf dem Sofa, die Hanteln an der Matte. Wo es liegt, in Einheiten der Figur, und wobei er es nimmt. */
export const RESTS: readonly { name: keyof typeof HELD; act: "giesst" | "liest" | "trainiert" | "zeitung" | "maus"; room: RoomName; at: V3; turned: readonly [number, number, number] }[] = [
  { name: "kanne", act: "giesst", room: "heute", at: [PLANT[0] - 52, 31, PLANT[2] - 6], turned: [0, -0.7, 0] }, { name: "kanne", act: "giesst", room: "post", ...POST_CAN },
  { name: "buch", act: "liest", room: "heute", at: [READING_SEAT[0] - 40, 56.5, READING_SEAT[2] + 16], turned: [Math.PI / 2, READING_YAW, 0.2] }, { name: "zeitung", act: "zeitung", room: "heute", ...LAID },
  { name: "maus", act: "maus", room: "gaming", at: PLAY.platz!.mouse!, turned: [0, PC_YAW, 0] },
  { name: "hantel", act: "trainiert", room: "gaming", at: inGroup("sport", [136, 11, -166]), turned: [0, 0.1, 0] }, { name: "hantel", act: "trainiert", room: "gaming", at: inGroup("sport", [172, 11, -169]), turned: [0, -0.15, 0] },
];
