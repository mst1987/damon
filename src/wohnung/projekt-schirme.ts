import { PROJECT_IDS, PROJECTS, type ProjectId } from "@/lib/projekte";
import { canvas } from "@/wohnung/bilder";
import { INK, write } from "@/wohnung/bogen";
import { brush, chance, type P2 } from "@/wohnung/pinsel";
import { SCREEN_TONES } from "@/wohnung/projektfarben";
import type { WorkProject, WorkScene, WorkSign } from "@/wohnung/werktisch";

/**
 * Was im Projektzimmer auf den Schirmen steht, so gross, dass man es vom Zimmer
 * aus liest: welches Projekt, welches Ticket, wer dran ist. Gemalt wird nur, wenn
 * sich daran etwas ändert. Die Striche daneben stehen für Text, den man erst aus
 * der Nähe liest (`components/projekte/`).
 */
const C = { ground: "#141a22", face: "#1c242e", light: "#28323f", rim: "#0b0e13", text: "#efe9dc", soft: "#7d8998", yellow: "#f5ad45", green: "#4f9a78", red: "#c75a4b", paper: "#f4eddd" };
const toneOf = (id: ProjectId) => SCREEN_TONES[id];

type Sheet = { sheet: HTMLCanvasElement; version: number };
type Paint = CanvasRenderingContext2D;
const box = (c: Paint, x: number, y: number, w: number, h: number, color: string) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
/** Zeilen, die man nicht liest: verschieden lang, immer gleich. */
const bars = (c: Paint, x: number, y: number, w: number, rows: number, gap: number, h: number, seed: number, color: (n: number) => string) => { for (let n = 0; n < rows; n += 1) box(c, x, y + n * gap, w * (0.45 + 0.5 * chance(seed + n * 1.7)), h, color(n)); };

/** Die vier Zeichen für „du bist dran“, in einem gelben Feld. */
function sign(c: Paint, kind: WorkSign, x: number, y: number, half: number) {
  const s = half * 0.62, w = s * 0.24, p = (u: number, v: number): P2 => [x + u * s, y + s * 0.06 + v * s], pull = (width: number, seed: number, ...line: P2[]) => brush(c, line, { width, color: INK, seed, dry: 1 });
  box(c, x - half, y - half, 2 * half, 2 * half, C.yellow);
  if (kind === "testen") pull(w * 1.15, 3, p(-0.72, 0.02), p(-0.5, 0.3), p(-0.22, 0.68), p(0.1, 0.1), p(0.5, -0.5), p(0.82, -0.85));
  else if (kind === "frage") { pull(w, 3, p(-0.42, -0.45), p(-0.3, -0.8), p(0.05, -0.92), p(0.4, -0.75), p(0.45, -0.4), p(0.2, -0.1), p(0.02, 0.12), p(0, 0.38)); c.fillStyle = INK; c.beginPath(); c.arc(x, y + s * 0.84, w * 0.66, 0, 7); c.fill(); }
  else if (kind === "kaputt") { pull(w * 1.1, 5, p(-0.62, -0.62), p(0, 0), p(0.62, 0.62)); pull(w * 1.1, 8, p(0.62, -0.66), p(0, 0), p(-0.6, 0.64)); }
  else { for (const [n, v] of [-0.62, -0.26, 0.1].entries()) pull(w * 0.62, n + 2, p(-0.66, v), p(0, v - 0.03), p(n === 2 ? 0.2 : 0.66, v)); pull(w * 0.55, 9, p(-0.6, 0.66), p(-0.3, 0.42), p(-0.12, 0.76), p(0.14, 0.44), p(0.3, 0.72), p(0.74, 0.5)); }
}

/** Der grosse: oben die Reiter, links die Liste, das Ticket auf Papier, rechts Änderungen und Gespräch. */
function paintBig(c: Paint, w: number, h: number, projects: readonly WorkProject[], active: ProjectId, loaded: boolean) {
  const { next, rows } = projects.find(({ id }) => id === active) ?? { next: null, rows: [] };
  box(c, 0, 0, w, h, C.ground); box(c, 0, 0, w, 96, C.rim);
  projects.forEach(({ id }, n) => { const on = id === active; box(c, 40 + n * 470, on ? 12 : 26, 450, 90, on ? toneOf(id) : C.light); write(c, `${n + 1}  ${PROJECTS[id].name}`, 66 + n * 470, 80, { size: 56, weight: 850, color: on ? C.rim : C.soft, room: 400 }); });
  box(c, 0, 96, 400, h, C.face); rows.slice(0, 11).forEach((row, n) => { const color = row === "du" ? C.yellow : row === "weg" ? C.soft : C.light; box(c, 40, 142 + n * 56, 30, 30, color); box(c, 88, 149 + n * 56, 262 * (0.5 + 0.5 * chance(n * 2.3 + active.length)), 17, color); });
  box(c, 440, 136, 700, h - 176, C.paper);
  if (next) {
    write(c, next.title, 480, 228, { size: 60, weight: 850, color: C.rim, room: 620, shrink: 0.6 });
    if (next.sign) sign(c, next.sign, 520, 306, 40); write(c, next.state, next.sign ? 582 : 480, 326, { size: 52, weight: 850, color: C.rim, room: 520 });
    bars(c, 482, 400, 600, 6, 54, 18, next.title.length, () => "#8f8877");
    box(c, 1180, 136, 520, h - 176, C.face); bars(c, 1214, 180, 440, 4, 50, 18, 12 + next.title.length, () => C.soft); bars(c, 1214, 420, 440, 5, 50, 18, 42, () => C.light);
  } else { if (loaded) write(c, "Alles erledigt", 480, 228, { size: 60, weight: 850, color: C.rim }); box(c, 1180, 136, 520, h - 176, C.face); }
  box(c, 1740, 96, w, h, C.rim); if (next) bars(c, 1780, 160, 400, 9, 58, 18, 77, (n) => (n === 8 ? C.yellow : n % 4 === 0 ? C.text : C.soft)); else box(c, 1780, 160, 24, 40, C.yellow);
}
/** Ein schmaler: nur der Stand eines anderen Projekts. */
function paintSide(c: Paint, w: number, h: number, { id, waits, next }: WorkProject) {
  box(c, 0, 0, w, h, C.ground); box(c, 0, 0, w, 118, toneOf(id)); write(c, PROJECTS[id].name, 40, 88, { size: 88, weight: 850, color: C.rim, room: w - 80 });
  if (next?.sign) { sign(c, next.sign, 118, 246, 76); write(c, next.state, 226, 280, { size: 100, weight: 850, color: C.yellow, room: 540, shrink: 0.5 }); write(c, `${waits} für dich`, w - 360, 280, { size: 76, weight: 750, color: C.soft }); }
  else write(c, next ? next.state : "Alles erledigt", 44, 280, { size: 92, weight: 800, color: C.soft, room: w - 90 });
}
/** Die Namen vorn am Schrank. Sie ändern sich nie. */
export const paintNameplates = () => PROJECT_IDS.map((id) => { const sheet = canvas(460, 110), c = sheet.getContext("2d")!; box(c, 0, 0, 460, 110, C.rim); box(c, 6, 6, 448, 98, toneOf(id)); write(c, PROJECTS[id].name, 230, 76, { size: 64, weight: 850, color: C.rim, center: true, room: 420, shrink: 0.5 }); return sheet; });

/** Solange nichts geholt ist, stehen nur die Namen da. */
const EMPTY: readonly WorkProject[] = PROJECT_IDS.map((id) => ({ id, waits: 0, next: null, rows: [] }));
export function createWorkScreens() {
  const make = (w: number, h: number): Sheet => ({ sheet: canvas(w, h), version: 0 }), big = make(2224, 800), sides = [make(1166, 380), make(1166, 380)] as const;
  let drawn = "";
  return {
    big, sides, /** Welches Projekt auf den zwei schmalen steht, links und rechts. */ beside: [] as ProjectId[],
    show(scene: WorkScene | null) {
      const projects = scene?.projects ?? EMPTY, active = scene?.active ?? PROJECT_IDS[0], now = JSON.stringify([projects, active, scene !== null]); if (now === drawn) return; drawn = now;
      const others = projects.filter(({ id }) => id !== active).slice(0, 2); this.beside = others.map(({ id }) => id);
      paintBig(big.sheet.getContext("2d")!, big.sheet.width, big.sheet.height, projects, active, scene !== null); big.version += 1;
      others.forEach((one, n) => { const { sheet } = sides[n]; if (scene) paintSide(sheet.getContext("2d")!, sheet.width, sheet.height, one); else { const c = sheet.getContext("2d")!; box(c, 0, 0, sheet.width, sheet.height, C.ground); box(c, 0, 0, sheet.width, 118, toneOf(one.id)); write(c, PROJECTS[one.id].name, 40, 88, { size: 88, weight: 850, color: C.rim }); } sides[n].version += 1; });
    },
  };
}

/** Das Zeichen des Zimmers in der Leiste: ein breiter gebogener Schirm auf seinem Fuss. `size` ist die längere Seite. */
export function paintScreenSign(c: Paint, x: number, y: number, size: number) {
  const shape = (color: string, ...line: P2[]) => { c.fillStyle = color; c.beginPath(); line.forEach(([a, b], n) => (n ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); c.fill(); };
  const ink = (width: number, seed: number, ...line: P2[]) => brush(c, line, { width, color: INK, seed, dry: 1 });
  /** Oben und unten zur Mitte hin gewölbt, so wie der Schirm im Zimmer. */
  const bow = (from: number, to: number, high: number, sag: number): P2[] => Array.from({ length: 9 }, (_, n): P2 => { const u = from + ((to - from) * n) / 8; return [u, high + sag * (1 - (u / 72) ** 2)]; });
  c.save(); c.translate(x, y - 2); c.scale(size / 146, size / 146);
  shape("rgb(20 19 28 / .34)", [-64, 44], [78, 44], [78, -36], [72, -40], [66, 38]);
  shape("#566274", [-9, 30], [9, 30], [11, 56], [-11, 56]); shape("#566274", [-32, 54], [34, 54], [38, 64], [-36, 64]); ink(5, 3, [-36, 64], [0, 65], [38, 63]); ink(4.6, 5, [-34, 56], [-11, 54], [-9, 40]); ink(4.6, 7, [34, 55], [11, 54], [9, 40]);
  shape("#20252e", ...bow(-72, 72, -50, 10), ...bow(72, -72, 44, -8)); shape("#2f3b4a", ...bow(-64, 64, -42, 10), ...bow(64, -64, 36, -8));
  shape(C.paper, ...bow(-20, 22, -30, 9), ...bow(22, -20, 26, -8)); ink(4, 9, [-12, -6], [14, -7]); ink(4, 11, [-12, 5], [8, 5]);
  for (const [n, [l, r, v, color]] of ([[-54, -32, -22, C.yellow], [-54, -36, -7, C.yellow], [-54, -30, 8, "#a3adb9"], [34, 56, -22, "#7fc4a0"], [34, 50, -7, "#7fc4a0"], [34, 55, 8, "#ef9384"]] as const).entries()) brush(c, [[l, v], [r, v]], { width: 7, color, seed: n + 13, dry: 1 });
  ink(6, 21, ...bow(-72, 72, -50, 10)); ink(6, 23, ...bow(72, -72, 44, -8)); ink(5.6, 25, [-72, -51], [-73, 0], [-72, 45]); ink(5.6, 27, [72, -51], [73, 0], [72, 45]);
  c.restore();
}
