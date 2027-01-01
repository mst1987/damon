import { PAGES, propsOf } from "@/figur3d/taetigkeit";
import { bring, handFrame, lay, measure, wristLine, type Hand, type Look } from "@/figur3d/haltung";
import { HOLD } from "@/figur3d/hand";
import { add, between, chain, direction, dot, ease, frame, move, normal, point, sub, times, type M4, type V3 } from "@/figur3d/mathe";
import { trunkOf } from "@/figur3d/rumpf";
import { canvas } from "@/wohnung/bilder";
import { backOf, edgeOf, FLIES, flying, guides, limit, mixBend, onLeaf, OPEN, readOn, SHUT, startReading, swing, turnOf, type Bend, type Leaf, type Reading, type Swing } from "@/wohnung/blatt";
import { FONT, INK } from "@/wohnung/bogen";
import { brush } from "@/wohnung/pinsel";

/**
 * Die Zeitung auf der Couch. Aussen, zu uns, die zwei Seiten am Falz; innen, wo er
 * liest, das Blatt, das er gerade umschlägt. Sie hängt an seinen Händen: Bewegen
 * die sich, kommt das Papier nach und schwingt aus. Gibt es etwas Neues, blättert
 * er, und dabei wechselt aussen die Meldung; sonst alle 20 bis 40 Sekunden.
 */
export type News = { sheet: HTMLCanvasElement; version: number };

/** Auf dem Bogen liegen die Seiten nebeneinander: aussen links, dann abwechselnd aussen rechts die Seite, die gilt, und die davor, zuletzt das Blatt von innen. Dazwischen ist Luft, damit nichts hinüberläuft. */
const COLUMN = 280, GAP = 12, WIDE = 4 * (COLUMN + GAP), TALL = 400, INNER = 3;
const partOf = (column: number): readonly [number, number] => [(column * (COLUMN + GAP)) / WIDE, (column * (COLUMN + GAP) + COLUMN) / WIDE];
const INSIDE = ["Stadt", "Kultur", "Sport", "Rätsel"] as const;

class Print {
  private sheet: HTMLCanvasElement | null = null;
  version = 0;
  /** In welcher Spalte die rechte Seite gerade steht. */
  shown: 1 | 2 = 1;
  picture(news: News) { return this.sheet ?? news.sheet; }
  /** Ein neues Blatt innen, und mit `news` auch aussen die neue Meldung. Mit `keeps` bleibt die alte daneben stehen, bis er umgeblättert hat. */
  take({ sheet: from }: News, { news, keeps, page }: { news: boolean; keeps: boolean; page: number }) {
    if (!from.width) return;
    const sheet = (this.sheet ??= canvas(WIDE, TALL)), c = sheet.getContext("2d")!, half = from.width / 2, lays = (right: boolean, column: number) => { const x = column * (COLUMN + GAP); c.clearRect(x, 0, COLUMN, TALL); c.drawImage(from, right ? half : 0, 0, half, from.height, x, 0, COLUMN, TALL); };
    if (news) { if (keeps) this.shown = this.shown === 1 ? 2 : 1; lays(false, 0); lays(true, this.shown); }
    lays(true, INNER); c.save(); c.translate(INNER * (COLUMN + GAP), 0); paintInside(c, page); c.restore();
    this.version += 1;
  }
}
/** Eine Innenseite: Rubrik, ein Bild, Spalten. */
function paintInside(c: CanvasRenderingContext2D, page: number) {
  const row = (x: number, y: number, count: number, wide: number) => { c.fillStyle = "#8d8878"; for (let n = 0; n < count; n += 1) c.fillRect(x, y + n * 15, wide * (n === count - 1 ? 0.6 : 0.9 + 0.1 * Math.sin(n * 3.3 + x)), 5); };
  c.fillStyle = "#f4f0e4"; c.fillRect(10, 14, COLUMN - 28, TALL - 32);
  c.fillStyle = INK; c.font = `850 34px ${FONT}`; c.textBaseline = "alphabetic"; c.textAlign = "left"; c.fillText(INSIDE[page % INSIDE.length], 26, 58); brush(c, [[24, 74], [COLUMN - 34, 72]], { width: 6, color: INK, seed: 4 + page, dry: 1 });
  const high = page % 2 ? 214 : 98; row(26, 96, high === 98 ? 7 : 7, 100); row(144, high === 98 ? 214 : 96, high === 98 ? 10 : 7, 100); row(26, high === 98 ? 214 : 330, high === 98 ? 10 : 3, 100); if (high !== 98) row(144, 330, 3, 100);
  c.fillStyle = INK; const [l, t, w, h] = high === 98 ? [140, 96, 108, 96] : [26, 214, 222, 96]; c.fillRect(l, t, w, h); c.fillStyle = "#ffd166"; c.fillRect(l + 5, t + 5, w - 10, h - 10); c.fillStyle = "#2f9e7e"; c.beginPath(); c.moveTo(l + 5, t + h - 5); c.lineTo(l + 5, t + h * 0.66); c.quadraticCurveTo(l + w * 0.4, t + h * 0.38, l + w - 5, t + h * 0.72); c.lineTo(l + w - 5, t + h - 5); c.fill();
}

const wave = (time: number, period: number, shift = 0) => Math.sin((time / period + shift) * Math.PI * 2);
const hinge = (m: M4, n: M4, t: number): M4 => { const mix = (axis: number): V3 => between([m[axis], m[axis + 1], m[axis + 2]], [n[axis], n[axis + 1], n[axis + 2]], t); return frame(mix(12), mix(4), mix(8)); };

/** Mitten im Umblättern hält sie nur die linke Hand: `propsOf` legt das Papier dann allein nach ihr. */
const ALONE = (() => { let time = 0; while (!(turnOf({ at: time, from: 0, since: 0, page: 0 }) > 0.3)) time += 0.1; return time; })();

export class Newspaper {
  private reading: Reading = startReading();
  private readonly print = new Print();
  private seen = -1;
  private fresh = false;
  private turned = false;
  /** Wechselt beim Umblättern auch aussen die Meldung? */
  private changes = false;
  /** Wo sie eben war, in seinen Massen, und wie das Blatt dabei stand: danach richtet sich die Hand. */
  private last: { base: M4; model: M4; right: Bend; left: Bend } | null = null;
  /** Wo er sie gehalten hat, als er anfing, sie wegzulegen. */
  private held: M4 | null = null;
  /** Wie fest beide Hände sie halten, 0 bis 1: Nach dem Aufnehmen fasst die rechte erst nach. */
  private both = 0;
  /** Wohin das Papier noch unterwegs ist, und wie weit Bauch und Kante gerade ausschwingen. */
  private lag: Swing[] | null = null;
  private readonly loose: Swing = { at: 0, v: 0 };
  private clock = 0;
  /** Seine Lesezeit: Danach richten sich Augen und Hände. */
  get time() { return this.reading.at; }
  /** So weit lässt er sie beim Umblättern sinken, damit das Blatt unter seinem Kinn bleibt. */
  get dips() { const t = turnOf(this.reading); return 0.4 * ease(t, 0, 0.16) * (1 - ease(t, 0.72, 1)); }
  /** Er legt sie weg: Was er noch umblättert, geht schneller zu Ende. */
  finish(dt: number) { if (turnOf(this.reading) > 0) this.reading = readOn(this.reading, 3.5 * dt, { waits: true }); }
  read(dt: number, waits: boolean) { this.reading = readOn(this.reading, dt, { fresh: this.fresh, waits }); }

  /**
   * Die Blätter, und wo sie sind. `open` führt von zusammengeklappt auf dem Sofa (0,
   * dort liegt sie bei `rest`) bis aufgeschlagen in seinen Händen (1). `lays`: Er legt sie gerade weg.
   */
  show(news: News, look: Look, hands: readonly [M4, M4], time: number, { open, rest: bed, lays }: { open: number; rest: M4; lays: boolean }): { model: M4; leaves: Leaf[]; /** Was aussen gerade erst erscheint, und wie weit. */ fresh: { leaves: Leaf[]; fade: number } | null; picture: HTMLCanvasElement; version: number } {
    const leafs = turnOf(this.reading), { print } = this, turns = leafs > 0;
    // Gibt es etwas Neues, steht es auf der nächsten Seite. Wer sie gerade erst aufschlägt, hat es gleich vor sich.
    if (this.seen < 0 || (news.version !== this.seen && open < 1)) { print.take(news, { news: true, keeps: false, page: this.reading.page }); this.seen = news.version; this.fresh = false; } else if (news.version !== this.seen) this.fresh = true;
    if (turns && !this.turned) { this.changes = this.fresh; print.take(news, { news: this.fresh, keeps: true, page: this.reading.page + 1 }); this.seen = news.version; this.fresh = false; }
    this.turned = turns;

    if (Math.abs(time - this.clock) > 0.5) { this.lag = null; this.both = 1; }
    const dt = Math.min(0.05, Math.max(0, time - this.clock)), placed = (at: number) => propsOf(look, at, "zeitung", hands)[0].model;
    // Beim Aufnehmen führt die rechte Hand sie herauf, die linke hält dagegen; zu zweit halten sie sie erst, wenn sie offen ist.
    this.both = open < 1 ? 0 : Math.min(1, this.both + dt / 0.5);
    const own = lays && this.held ? this.held : this.both < 1 ? hinge(placed(ALONE), placed(this.reading.at), ease(this.both)) : placed(this.reading.at), up = ease(open, 0.02, 0.9), base = up < 1 ? chain(move(0, 9 * Math.sin(Math.PI * up), 6 * Math.sin(Math.PI * up)), hinge(bed, own, up)) : own; if (!lays) this.held = own;
    // Das Papier kommt den Händen nach.
    const lag = (this.lag ??= [12, 13, 14].map((axis) => ({ at: base[axis], v: 0 }))); this.clock = time;
    const [x, y, z] = lag.map((one, n) => { swing(one, base[12 + n], dt, 9, 0.3); return limit(base[12 + n] - one.at, 4); });
    swing(this.loose, guides(leafs), dt, 7, 0.4);
    const breath = wave(time, 3.6), air = 0.05 * breath + 0.03 * wave(time, 7.9), { at: free } = this.loose;
    const rest = (side: 1 | -1): Bend => {
      // Führt die rechte Hand ein Blatt, hängt der rechte Rand ein wenig durch.
      const own = Math.max(0, side * free);
      return mixBend(side < 0 ? SHUT.left : SHUT.right, { fold: OPEN.fold + 0.02 * breath + 0.02 * z + side * 0.015 * x, bow: OPEN.bow - 0.05 * breath - 0.05 * z + 0.1 * own, hang: OPEN.hang + 0.6 * air + 0.05 * y + 0.03 * z, limp: OPEN.limp + air + 0.07 * y + 0.03 * side * wave(time, 5.3) + 0.08 * own }, ease(open, 0.3, 1));
    };
    const right = rest(1), left = rest(-1), flies = flying(leafs, right, left), old = print.shown === 1 ? 2 : 1, edge = edgeOf(left), opened = edgeOf(OPEN), comes = this.changes && turns ? ease(leafs, 0.36, 0.62) : 1;
    const page = (bend: Bend, side: 1 | -1, column: number): Leaf[] => {
      // Die Tusche liegt immer dahinter, auch wenn die Seite beim Zuklappen von uns weg schaut.
      const part = partOf(column), far = Math.cos(bend.fold + bend.bow / 2) < 0 ? -1 : 1; return [{ ...bend, side, part, off: -0.25 * far, grow: 1.1, ink: true }, { ...bend, side, part, off: 0.1 * far, grow: 0 }];
    };
    const leaves = [...page(right, 1, comes < 1 ? old : print.shown), ...page(left, -1, 0)], part = partOf(INNER);
    if (flies) {
      // Es hebt hinter der rechten Seite ab und landet hinter der linken. Bedruckt ist es vorn und hinten, dazwischen die Tusche.
      const over = -1.2 * Math.cos(Math.PI * ease(leafs, FLIES.from, FLIES.to));
      leaves.push({ ...flies, side: 1, part, off: over, grow: 1, ink: true }, { ...flies, side: 1, part, off: over + 0.25, grow: 0 }, { ...backOf(flies), side: -1, part, off: 0.25 - over, grow: 0 });
    }
    const spread = ease(open, 0.6, 1), model = chain(base, move((edge.out - opened.out) * spread, -PAGES.zeitung.high / 2, -edge.ahead * spread)); this.last = { base, model, right, left };
    return { model, leaves, fresh: comes > 0 && comes < 1 ? { leaves: [{ ...right, side: 1, part: partOf(print.shown), off: 0.3, grow: 0 }], fade: comes } : null, picture: print.picture(news), version: print.version || news.version };
  }
  /** Beim Aufnehmen und beim Weglegen führt die rechte Hand sie: erst am Rand, unten flach obenauf. Er schaut ihr nach. */
  carries(look: Look, open: number, bed: M4) {
    if (open >= 1) return;
    const base = open > 0 && this.last ? this.last.base : bed, up = ease(open, 0.15, 0.85), share = 1 - ease(open, 0.85, 1), { pose } = look, looks = 1 - ease(open, 0.3, 0.8);
    pose.turn += 0.42 * looks; pose.nod += 0.12 * looks; pose.eyeX += 3 * looks; pose.eyeY += 2 * looks; pose.sway -= 0.1 * looks; pose.twist += 0.06 * looks;
    holding(look, 1, point(base, between([26, 2, 2], [45, -8, 0], up)), { palm: direction(base, between([0, 0, -1], [-1, 0.1, -0.25], up)), ahead: direction(base, between([0.45, 0.9, 0], [-0.3, 0.25, 0.9], up)), hand: up > 0.5 ? "spielt" : "blatt", share });
  }
  /** Beim Umblättern nimmt die rechte Hand das Blatt oben an der Ecke und führt es hinüber; Kopf und Augen gehen kurz mit. */
  turnsPage(look: Look) {
    const t = turnOf(this.reading), share = guides(t); if (!this.last || t <= 0) return;
    const { model, right, left } = this.last, bend = flying(t, right, left) ?? right, [x, y, z] = onLeaf(bend, 1, 0.97, 0.8).at, { pose } = look, follows = ease(t, 0.05, 0.2) * (1 - ease(t, 0.7, 0.95)), aside = Math.cos(Math.PI * ease(t, FLIES.from, FLIES.to));
    pose.turn += 0.13 * aside * follows; pose.nod += 0.05 * follows; pose.eyeX += 2 * aside * follows;
    if (share > 0) holding(look, 1, point(model, [x, y, Math.max(z, -28)]), { palm: direction(model, [-0.4, -0.1, 1]), ahead: direction(model, [-0.55, 0.85, 0.15]), hand: "blatt", share });
  }
}
/** Legt eine Hand an etwas: Es liegt dann in der Handfläche, die nach `palm` schaut, die Finger zeigen nach `ahead`. Ein paar Mal nachrücken, denn mit dem Arm dreht sich auch die Hand. */
function holding(look: Look, side: -1 | 1, at: V3, { palm, ahead, hand, share }: { palm: V3; ahead: V3; hand: Hand; share: number }) {
  const { pose } = look, trunk = trunkOf(pose), goal = trunk.back(at), full = { ...pose }, { chest } = trunk, own = (way: V3): V3 => normal([0, 4, 8].map((axis) => dot(way, [chest[axis], chest[axis + 1], chest[axis + 2]])) as unknown as V3), [inner, fingers] = [own(palm), own(ahead)];
  let wrist = sub(goal, add(times(fingers, HOLD[1]), times(inner, HOLD[2])));
  for (let step = 0; step < 4; step += 1) { bring(full, side, [side * wrist[0], wrist[1], wrist[2]], 1, { elbow: 0.5 }); lay(full, side, inner, fingers); wrist = add(wrist, sub(goal, point(handFrame(full, side, wristLine(full, side)), HOLD))); }
  for (const key of side < 0 ? (["lx", "ly", "lz", "lElbow", "lPalm", "lBend", "lw"] as const) : (["rx", "ry", "rz", "rElbow", "rPalm", "rBend", "rw"] as const)) pose[key] += (full[key] - pose[key]) * share;
  measure(pose); if (share > 0.4) look[side < 0 ? "left" : "right"] = hand;
}
