import { ball, pill, tone, tube, type Mesh } from "@/figur3d/formen";
import type { V3 } from "@/figur3d/mathe";
import { books, chair, hull, INSIDE, lathe, many, mug, pot, ROOM, rug, stroke } from "@/wohnung/bauen";
import { beamLamp, BLACK, board, cabinet, DEEP, keyboard, mouse, plank, screenBack, slats, stack, stationery, turned, type Box } from "@/wohnung/bauteile";
import { paint } from "@/wohnung/farbe";

/**
 * Das Arbeitszimmer: eine helle Steinplatte zwischen einem dunklen Korpus und einer Wange. Der Tisch steht
 * andersherum als üblich, Damon sitzt dahinter und schaut zu uns. Die Schubladen gehen deshalb zu ihm hin auf;
 * von uns aus sieht man die glatte Rückseite und Holzleisten.
 */
export const OFFICE_SEAT: V3 = [-104, 0, -286];
/** Die Woche an der Wand: Mitte unten, Breite und Höhe. */
/** Die Wochentafel hängt so hoch, dass man sie auch lesen kann, wenn er davor Kaffee trinkt. */
export const BOARD = { x: 196, y: 184, z: ROOM.back + 14, wide: 300, high: 176 };
/** Die Platte: links, rechts, hinten (bei ihm), vorn (bei uns), oben. Auf dieser Höhe tippt er. */
export const DESK = { l: -262, r: 36, back: -264, front: -158, top: 68 };
/** Der Schubladenkorpus unter der Platte. Seine Fronten sind hinten. Eine Schublade steht offen, so weit. */
export const DRAWERS = { l: DESK.l + 2, r: DESK.l + 86, back: DESK.back + 3, front: DESK.front - 6, open: 26 };

const COAL = tone("#3a435c", "#252b40"), STONE = tone("#f7f1e8", "#d5cabb"), OAK = tone("#cf955c", "#a46c3a"), AMBER = tone("#f0a13c", "#c8781f"), GREY = tone("#8f9ab4", "#68738f"), LEAF = tone("#3f8f6c", "#24654c"), JOINT = tone("#14161f", "#0e1018");
const { back } = ROOM;

function desk(): Mesh[] {
  const { l, r, back: near, front, top } = DESK, { l: a, r: b, back: fronts, front: smooth, open } = DRAWERS, [half, deep] = [(b - a) / 2, (smooth - fronts) / 2];
  return [
    ...board(l, r, top - 5, top, near, front, STONE, 1.5), plank(a + 4, b - 4, 0, 6, fronts + 8, smooth - 6, DEEP),
    // Erst mit der Front zu uns gebaut, dann umgedreht
    ...turned(cabinet({ l: -half, r: half, b: 6, t: top - 5, back: -deep, front: deep }, COAL, stack(2.4 - half, half - 2.4, 8.4, top - 7.4, [1, 1, 1.5], (n) => ({ grip: "leiste" as const, ...(n === 0 ? { open, inside: stationery([AMBER, STONE, GREY]) } : {}) })), { joint: JOINT, metal: OAK }), [(a + b) / 2, 0, (fronts + smooth) / 2], Math.PI),
    // Rechts eine Wange, davor Leisten über die ganze Breite: Man sieht ihm nicht auf die Füsse
    plank(r - 10, r - 2, 0, top - 5, near + 6, front - 3, COAL), plank(b, r - 10, 14, top - 5, smooth - 3, smooth, COAL), ...slats(a, r - 10, 6, top - 6, smooth + 2.6, OAK, 7),
    ...screenBack([-198, top, -214], Math.PI - 0.55, COAL, BLACK), ...beamLamp(-242, top, -206, OAK), ...keyboard(-104, top, -240, 88, COAL, [GREY, AMBER, STONE]), mouse(-42, top, -234, COAL), ...mug(-2, top, -188, AMBER), plank(-66, -32, top, top + 4, -196, -172, COAL), plank(-64, -35, top + 4, top + 7.4, -195, -174, AMBER),
  ];
}
/** Die Anrichte an der Wand mit Kaffeemaschine und Büchern. */
function sideboard(): Mesh[] {
  const box: Box = { l: 143, r: 372, b: 12, t: 68, back: back + 8, front: back + 64 };
  return [
    plank(150, 365, 0, 12, back + 14, back + 52, DEEP), ...cabinet(box, COAL, [...stack(145.4, 219, 14.4, 65.6, [1, 1.4], { grip: "leiste" }), ...[[219, 293], [293, 369.6]].map(([l, r]) => ({ l, r, b: 14.4, t: 65.6, grip: "leiste" as const }))], { joint: JOINT, metal: OAK }), plank(box.l - 2, box.r, 66, 68.2, box.back, box.front + 2, STONE),
    // Kaffeemaschine: ein Block mit Nische
    plank(168, 204, 68, 112, back + 22, back + 40, COAL), plank(168, 204, 68, 74, back + 40, back + 58, COAL), plank(168, 204, 98, 112, back + 40, back + 58, COAL), stroke([[168, 112, back + 58.2], [204, 112, back + 58.2]], 1), paint(pill([186, 97, back + 50], [186, 93, back + 50], 3, 2.2, 8), BLACK),
    ...mug(186, 74, back + 50, tone("#ffffff", "#c9d8e6")), ...mug(224, 68, back + 44, STONE), ...books(300, 68, back + 38, 5, [AMBER, GREY, STONE, OAK]),
  ];
}
/** Über der Wochentafel: Bücher, Globus, eine hängende Pflanze. */
function shelf(): Mesh[] {
  const z = back + 28, { x } = BOARD;
  return [
    ...board(x - 150, x + 150, 388, 394, back + 7, back + 50, OAK, 1.3), ...books(x - 140, 394, z, 10, [COAL, STONE, AMBER, GREY], true), paint(ball([x + 62, 418, z], [19, 19, 19], 20, 14), AMBER), paint(lathe(x + 62, 394, z, [[0, 11], [2.4, 11], [6, 3]]), BLACK),
    pot(x + 116, 394, z, 13, 20, COAL), ...many(7, (n) => { const [s, c] = [Math.sin(n * 0.9), Math.cos(n * 0.9)]; return paint(tube([[x + 116, 412, z], [x + 116 + s * 9, 426, z + c * 7], [x + 116 + s * 21, 431, z + c * 15]], [2.6, 3.4, 0.7], 7), LEAF); }),
  ];
}
export function office(): Mesh[] {
  return [
    ...rug(-112, -200, 214, 124, 7, tone("#7b86a2", "#5b6682"), tone("#e8e2d4", "#c3bba8")),
    // Die Wochentafel: ein schmaler Rahmen, die Woche selbst ist ein Bild
    ...hull("hangs", [plank(BOARD.x - 158, BOARD.x + 158, BOARD.y - 8, BOARD.y + BOARD.high + 8, back + 6.5, back + 12.5, COAL), stroke([[BOARD.x - 158, BOARD.y + BOARD.high + 8, back + 12.7], [BOARD.x + 158, BOARD.y + BOARD.high + 8, back + 12.7]], 1.1), ...shelf()]),
    ...sideboard(), ...desk(), ...chair(OFFICE_SEAT, 0, 44.5, AMBER, AMBER, false),
    // Hohe Pflanze am Fenster
    paint(lathe(-366, 0, -440, [[0, 18], [2, 20], [44, 25], [46, 25], [46, 22], [40, 21]]), COAL), ...many(9, (n) => { const a = n * 2.4, out = 22 + 20 * (((n + 4) * 0.37) % 1), up = 110 + 100 * (((n * 3 + 1) * 0.31) % 1); return paint(tube([[-366, 42, -440], [-366 + Math.sin(a) * out * 0.3, 44 + up * 0.6, -440 + Math.cos(a) * out * 0.3], [Math.max(INSIDE, -366 + Math.sin(a) * out), 44 + up, -440 + Math.cos(a) * out]], [3.4, 8.5, 0.8], 8), n % 3 ? LEAF : tone("#63b189", "#3c7d5f")); }),
    // Papierkorb, in dem schon etwas liegt
    paint(lathe(76, 0, -150, [[0, 16], [2, 17.5], [38, 19], [39, 19], [39, 17], [4, 14]]), OAK), paint(ball([74, 36, -150], [11, 8, 11], 9, 6), tone("#fffdf6", "#dbdfcf")),
  ];
}
