import { addDays, formatDay, weekday } from "@/lib/zeit";
import { weekOf } from "@/lib/zettel";
import { canvas, type Atlas } from "@/wohnung/bilder";
import { FONT, INK, note, PAPER, RED, wrap, write } from "@/wohnung/bogen";
import { brush } from "@/wohnung/pinsel";
import { paintLetterSign } from "@/wohnung/post-schilder";
import { paintScreenSign } from "@/wohnung/projekt-schirme";
import type { HomeState, RoomName, Slip } from "@/wohnung/vertrag";

/**
 * Was fest in der Wohnung hängt und lebt: der Zettel am Kühlschrank, der
 * Monatskalender, die Woche an der Korkwand, der Schirm im Gaming-Zimmer, die
 * Zeitung. Jede Tafel sagt beim Malen, wo man sie antippen kann: `Field`, in
 * Anteilen von oben links.
 */
export type Field = { l: number; t: number; r: number; b: number } & ({ kind: "ware"; slip: Slip } | { kind: "day"; day: string } | { kind: "column"; day: string } | { kind: "slip"; slip: Slip; day: string });
/** Was an einem Tag ansteht. */
export type SlipsOn = (day: string) => readonly Slip[];

const place = (sheet: HTMLCanvasElement, l: number, t: number, r: number, b: number) => ({ l: l / sheet.width, t: t / sheet.height, r: r / sheet.width, b: b / sheet.height });
const start = (sheet: HTMLCanvasElement) => { const c = sheet.getContext("2d")!; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, sheet.width, sheet.height); return c; };

/** Wie viele Zeilen auf den Einkaufszettel passen. */
export const LIST_ROWS = 7;
/** Der Einkaufszettel: von Hand geschrieben, mit Kästchen zum Abhaken. `from` ist die erste Zeile, die zu sehen ist. */
export function paintList(sheet: HTMLCanvasElement, slips: readonly Slip[], from: number, empty: string, atlas: Atlas): Field[] {
  const c = start(sheet), { width: w, height: h } = sheet, fields: Field[] = [], rows = slips.slice(from, from + LIST_ROWS), high = Math.min(112, (h - 166) / Math.max(5, rows.length));
  note(c, 8, 26, w - 8, h - 8, 41, "#fffdf3", 8);
  brush(c, [[56, 84], [w * 0.36, 77], [w * 0.72, 82]], { width: 58, color: "#ffc94a", seed: 5, dry: 0.8 });
  write(c, "Einkauf", 54, 101, { size: 54, weight: 850, color: INK });
  if (slips.length > LIST_ROWS) write(c, `${Math.floor(from / LIST_ROWS) + 1}/${Math.ceil(slips.length / LIST_ROWS)}`, w - 112, 99, { size: 32, weight: 700, color: INK });
  // Der Magnet
  for (const [color, dx, dy, rx, ry] of [[INK, 0, 30, 33, 30], [RED, -2, 27, 26, 23], ["#ffb3a3", -10, 19, 8, 5]] as const) { c.fillStyle = color; c.beginPath(); c.ellipse(w / 2 + dx, dy, rx, ry, 0, 0, 7); c.fill(); }
  if (slips.length === 0) wrap(c, empty, w - 120, `700 44px ${FONT}`, 6).forEach((line, n) => write(c, line, 58, 236 + n * 56, { size: 44, weight: 700, color: "#6a6658", room: w - 110 }));
  rows.forEach((slip, n) => {
    const y = 128 + n * high, middle = y + high / 2, { done } = slip;
    brush(c, [[44, y + high - 2], [w / 2, y + high], [w - 46, y + high - 3]], { width: 3, color: "#c9c3b2", seed: n + 2, dry: 1 });
    note(c, 46, middle - 25, 98, middle + 25, n * 3 + 7, done ? slip.tone : "#ffffff", 5);
    if (done) brush(c, [[54, middle - 2], [70, middle + 15], [108, middle - 32]], { width: 11, color: INK, seed: n + 9, dry: 0.9 });
    write(c, slip.title, 124, middle + (slip.head ? 3 : 16), { size: 47, weight: 750, color: done ? "#9b998f" : INK, room: 300 });
    if (slip.head) write(c, slip.head, 124, middle + 32, { size: 27, weight: 600, color: done ? "#b4b1a5" : "#6a6658", room: 290 });
    c.globalAlpha = done ? 0.4 : 1; atlas.draw(c, slip.picture, w - 96, middle - 2, Math.min(92, high - 8), slip.title); c.globalAlpha = 1;
    if (done) brush(c, [[118, middle - 6], [260, middle - 10], [420, middle - 4]], { width: 12, color: RED, seed: n + 4, dry: 0.7 });
    fields.push({ ...place(sheet, 24, y, w - 24, y + high), kind: "ware", slip });
  });
  return fields;
}

const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export const WEEKDAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const dayOf = (day: string) => Number(day.slice(8));
/** Das Rot für kleine Zahlen: dunkler als `RED`, damit sie auf Papier zu lesen sind. */
const RUST = "#c8371f";

/** So viele Bilder passen in einen Tag; gibt es mehr, steht an der letzten Stelle, wie viele noch kommen. */
const PER_DAY = 4;
export type Motifs = { /** Mitte und Grösse jedes Bildes. */ spots: readonly (readonly [x: number, y: number, size: number])[]; /** So viele haben kein Bild mehr. */ rest: number };
/** Wo die Bilder eines Tages liegen: eins gross, zwei versetzt, drei und vier im Viereck. */
export function arrange(count: number, l: number, t: number, r: number, b: number): Motifs {
  const w = r - l, h = b - t, x = (l + r) / 2, y = (t + b) / 2;
  if (count === 0) return { spots: [], rest: 0 };
  if (count === 1) return { spots: [[x, y, Math.min(w, h)]], rest: 0 };
  if (count === 2) { const size = Math.min(w * 0.58, h * 0.58); return { spots: [[l + size / 2, t + size / 2, size], [r - size / 2, b - size / 2, size]], rest: 0 }; }
  const size = Math.min(w, h) / 2, half = size / 2, shown = count > PER_DAY ? PER_DAY - 1 : count, square = [[x - half, y - half, size], [x + half, y - half, size], [count === 3 ? x : x - half, y + half, size], [x + half, y + half, size]] as const;
  return { spots: square.slice(0, shown), rest: count - shown };
}

/** Der Monat zum Abreissen. Die Zahl sagt klein in der Ecke, welcher Tag es ist; das Feld gehört dem, was ansteht. */
export function paintMonth(sheet: HTMLCanvasElement, { now: { day: today }, calendar }: Pick<HomeState, "now" | "calendar">, on: SlipsOn, { band, chosen, atlas }: { band: string; chosen: string | null; atlas: Atlas }): Field[] {
  const c = start(sheet), { width: w, height: h } = sheet, fields: Field[] = [], month = today.slice(0, 7), days = calendar.filter(({ day }) => day.startsWith(month)), blank = weekday(`${month}-01`) - 1, rows = Math.ceil((blank + days.length) / 7);
  note(c, 18, 44, w - 6, h - 4, 12, "#e9e4d8", 7); note(c, 8, 34, w - 14, h - 16, 31, PAPER, 8);
  c.save(); c.beginPath(); c.rect(15, 41, w - 38, 104); c.clip(); c.fillStyle = band; c.fillRect(0, 30, w, 110);
  brush(c, [[0, 78], [w * 0.5, 70], [w + 40, 76]], { width: 92, color: "rgba(255,255,255,.12)", seed: 3, dry: 0.7 }); c.restore();
  brush(c, [[14, 141], [w / 2, 139], [w - 24, 142]], { width: 6, color: INK, seed: 8, dry: 1 });
  for (const x of [w * 0.27, w * 0.71]) { c.strokeStyle = INK; c.lineWidth = 15; c.beginPath(); c.arc(x, 38, 19, Math.PI * 0.9, Math.PI * 2.2); c.stroke(); c.strokeStyle = "#dfe7ec"; c.lineWidth = 6; c.stroke(); }
  write(c, MONTHS[Number(month.slice(5)) - 1], 36, 116, { size: 58, weight: 850, color: "#ffffff", room: 420 }); write(c, month.slice(0, 4), w - 122, 114, { size: 34, weight: 700, color: "#ffffff" });
  const left = 20, top = 186, wide = (w - 48) / 7, high = (h - 30 - top) / rows, foot = top + rows * high;
  // Das Wochenende liegt auf einem Hauch Farbe, dünne Linien trennen die Tage.
  c.fillStyle = "#fbeee4"; c.fillRect(left + 5 * wide, 145, 2 * wide + 2, foot - 143);
  c.fillStyle = "#e2dccf"; for (let n = 1; n < 7; n += 1) c.fillRect(left + n * wide - 1, top, 2, foot - top); for (let n = 0; n < rows; n += 1) c.fillRect(left, top + n * high - 1, 7 * wide + 2, 2);
  WEEKDAYS.forEach((name, n) => write(c, name.slice(0, 2), left + (n + 0.5) * wide, 174, { size: 24, weight: 700, color: n > 4 ? RUST : "#6f6a75", center: true }));
  days.forEach(({ day, holiday }, n) => {
    const cell = blank + n, x = left + (cell % 7) * wide, y = top + Math.floor(cell / 7) * high, slips = on(day).filter(({ routine }) => !routine).sort((a, b) => Number(a.done) - Number(b.done)), past = day < today, now = day === today;
    if (chosen === day) { c.fillStyle = "#ffe08a"; c.fillRect(x + 1, y + 1, wide - 2, high - 2); }
    const { spots, rest } = arrange(slips.length, x + 7, y + 37, x + wide - 7, y + high - 6);
    spots.forEach(([at, middle, size], k) => {
      const slip = slips[k], faint = past || slip.done;
      brush(c, [[at - size * 0.5, middle + size * 0.17], [at, middle + size * 0.1], [at + size * 0.54, middle + size * 0.05]], { width: size * 0.62, color: slip.tone, seed: n + k * 5 + 2, dry: 0.84, alpha: faint ? 0.3 : 0.9 });
      c.globalAlpha = faint ? 0.5 : 1; atlas.draw(c, slip.picture, at, middle, size * 0.94, slip.title); c.globalAlpha = 1;
    });
    if (rest > 0) { const [[, , size]] = spots; write(c, `+${rest}`, x + wide / 2 + size / 2, spots[2][1] + 9, { size: 26, weight: 750, color: past ? "#726e78" : INK, center: true }); }
    // Heute: ein roter Tupfer, die Zahl darauf weiss.
    if (now) { c.fillStyle = RUST; c.beginPath(); c.ellipse(x + 23, y + 20, 21, 18, -0.15, 0, 7); c.fill(); }
    write(c, String(dayOf(day)), x + 23, y + 29, { size: 25, weight: now ? 800 : 700, color: now ? "#ffffff" : past ? "#726e78" : cell % 7 > 5 || holiday ? RUST : INK, center: true });
    fields.push({ ...place(sheet, x, y, x + wide, y + high), kind: "day", day });
  });
  return fields;
}

/** Ein Zettel, der gerade am Finger hängt: wo, und über welchem Tag. */
export type Dragged = { slip: Slip; from: string; x: number; y: number; over: string };
/** Wo die Zettel eines Tages an der Wochentafel hängen. Wird es eng, rückt zuerst zusammen, was erledigt ist, damit Offenes lesbar bleibt; erst an sehr vollen Tagen hängen sie übereinander. */
export function hang(done: readonly boolean[], room: number): { at: number; high: number }[] {
  const count = done.length, gap = 6, full = 112, slim = 38, least = 52, space = room - gap * (count - 1), ticked = done.filter(Boolean).length, open = count - ticked, between = (value: number, low: number) => Math.min(full, Math.max(low, value));
  const wide = between((space - ticked * slim) / Math.max(1, open), least), narrow = between((space - open * wide) / Math.max(1, ticked), slim), highs = done.map((one) => (one ? narrow : wide));
  const places: { at: number; high: number }[] = []; let at = 0; for (const high of highs) { places.push({ at, high }); at += high + gap; }
  const last = places.at(-1), squeeze = last && last.at > 0 ? Math.min(1, (room - last.high) / last.at) : 1;
  return places.map((one) => ({ ...one, at: one.at * squeeze }));
}
/** Mischt Farbe mit Papier: Auf einem hellen Zettel liest sich die Tusche besser. */
const pale = (tone: string, share: number) => `#${[1, 3, 5].map((n) => Math.round(Number.parseInt(tone.slice(n, n + 2), 16) * (1 - share) + 254 * share).toString(16).padStart(2, "0")).join("")}`;
/** Die Woche auf Kork: sieben Streifen, und jede Aufgabe ist ein Zettel, den man woanders hinhängen kann. */
export function paintWeek(sheet: HTMLCanvasElement, today: string, monday: string, on: SlipsOn, atlas: Atlas, dragged: Dragged | null): Field[] {
  const c = start(sheet), { width: w, height: h } = sheet, fields: Field[] = [], wide = (w - 20) / 7, top = 76;
  const pin = (slip: Slip, x: number, y: number, b: number, high: number, seed: number) => {
    const { done } = slip, ink = done ? "#6f6c66" : INK, room = b - 20, size = high > 94 ? 24 : 20, foot = y + high - 8 - size * 0.24;
    // Unten, wie es heisst; was darüber frei bleibt, gehört dem Bild und der Uhrzeit.
    const font = `720 ${size}px ${FONT}`, above = (count: number) => foot - (count - 0.22) * size - y - 5, most = above(2) < 24 ? 1 : 2, lines = wrap(c, slip.title, room, font, most), motif = Math.min(50, above(lines.length)), first = Math.min(foot - (lines.length - 1) * size, y + 8 + motif + size);
    note(c, x, y, x + b, y + high, seed, done ? "#e9e6de" : pale(slip.tone, 0.3), 5);
    const head = () => { c.fillStyle = INK; c.beginPath(); c.arc(x + b / 2, y + 3, 7.5, 0, 7); c.fill(); c.fillStyle = RED; c.beginPath(); c.arc(x + b / 2 - 1, y + 1.5, 5, 0, 7); c.fill(); };
    // Durchgestrichen, aber noch zu lesen.
    const strike = (from: number, base: number, long: number, n: number) => brush(c, [[from - 3, base - size * 0.3], [from + long / 2, base - size * 0.38], [from + long + 2, base - size * 0.32]], { width: 3, color: RED, seed: seed + n, dry: 1, alpha: 0.75 });
    // Erledigt und wenig Platz: nur noch eine Zeile mit kleinem Bild.
    if (done && high < 60) {
      const from = x + 36, base = y + high / 2 + 5, most = b - 46; c.globalAlpha = 0.5; atlas.draw(c, slip.picture, x + 21, y + high / 2 - 1, 23, slip.title); c.globalAlpha = 1;
      write(c, slip.title, from, base, { size, weight: 720, color: ink, room: most, shrink: 0.76 }); strike(from, base, Math.min(most, c.measureText(slip.title).width), 0); return head();
    }
    c.globalAlpha = done ? 0.5 : 1; atlas.draw(c, slip.picture, x + 10 + motif / 2, y + 5 + motif / 2, motif, slip.title); c.globalAlpha = 1;
    if (slip.time) write(c, slip.time, x + 16 + motif, y + 14 + motif / 2, { size: size + 2, weight: 800, color: ink, room: room - motif - 2 });
    head();
    lines.forEach((line, k) => {
      const base = first + k * size; write(c, line, x + 11, base, { size, weight: 720, color: ink, room, shrink: 0.72 });
      if (done) strike(x + 11, base, Math.min(room, c.measureText(line).width), k);
    });
  };
  for (let n = 0; n < 7; n += 1) {
    const day = addDays(monday, n), l = 10 + n * wide, now = day === today, goal = dragged?.over === day, past = day < today, ink = past ? "#6f6c66" : INK, name = WEEKDAYS[n].slice(0, 2);
    note(c, l + 3, 12, l + wide - 4, h - 12, n * 7 + 3, goal ? "#fff0b8" : now ? "#fffdf2" : "#f6f2e6", now || goal ? 7 : 4);
    brush(c, [[l + 12, 44], [l + wide * 0.5, 40], [l + wide - 14, 43]], { width: 38, color: now ? "#ffc94a" : n > 4 ? "#ffc2b6" : "#cfe6c4", seed: n + 3, dry: 0.86 });
    write(c, name, l + 18, 53, { size: 28, weight: 800, color: ink }); write(c, `${dayOf(day)}.`, l + 26 + c.measureText(name).width, 53, { size: 24, weight: 650, color: ink });
    // Was von selbst wiederkommt, steht nur heute da; sonst wäre jeder Tag voll.
    const slips = on(day).filter((slip) => slip.id !== dragged?.slip.id && (!slip.routine || now)), places = hang(slips.map(({ done }) => done), h - 24 - top);
    slips.forEach((slip, k) => {
      const { at, high } = places[k], y = top + at, next = places[k + 1];
      pin(slip, l + 9, y, wide - 22, high, n * 11 + k * 3 + 2);
      fields.push({ ...place(sheet, l + 9, y, l + wide - 13, y + (next ? Math.min(high, next.at - at) : high)), kind: "slip", slip, day });
    });
    fields.push({ ...place(sheet, l, 0, l + wide, h), kind: "column", day });
  }
  if (dragged) { c.save(); c.translate(dragged.x * w, dragged.y * h); c.rotate(-0.06); c.fillStyle = "rgba(20,19,28,.25)"; c.fillRect(-wide / 2 + 16, -36, wide - 8, 112); pin(dragged.slip, -wide / 2 + 4, -50, wide - 8, 112, 5); c.restore(); }
  return fields;
}

/** Der breite Schirm im Gaming-Zimmer: links die Serie als Zahl, rechts die letzten fünf Wochen als Feld, über das er läuft. */
export function paintScreen(sheet: HTMLCanvasElement, { streak: { weeks, grid }, routines, now }: Pick<HomeState, "streak" | "routines" | "now">, time: number) {
  const c = sheet.getContext("2d")!, w = 1024, h = 486, mine = routines.filter(({ day, area }) => day === now.day && area === "hobby"), due = mine.length, done = mine.filter((slip) => slip.done).length;
  c.setTransform(sheet.width / w, 0, 0, sheet.height / h, 0, 0);
  c.fillStyle = "#1b1446"; c.fillRect(0, 0, w, h);
  c.fillStyle = "#2a1f6b"; for (let y = 0; y < h; y += 12) c.fillRect(0, y, w, 2);
  write(c, String(weeks), 44, h - 108, { size: 200, weight: 850, color: "#ffffff", room: 350 }); write(c, weeks === 1 ? "Woche in Folge" : "Wochen in Folge", 50, h - 46, { size: 44, weight: 700, color: "#4fe6ff", room: 370 });
  write(c, due === 0 ? "Heute frei" : `Heute ${done} von ${due}`, 50, 72, { size: 44, weight: 700, color: "#ff9edb" });
  const x0 = 436, y0 = 92, s = 66, gap = 10, last = grid.length - 1, at = (n: number): readonly [number, number] => [x0 + (n % 7) * (s + gap), y0 + Math.floor(n / 7) * (s + gap)];
  WEEKDAYS.forEach((name, n) => write(c, name.slice(0, 2), x0 + n * (s + gap) + 12, 70, { size: 34, weight: 700, color: "#9a86f0" }));
  grid.forEach((share, n) => {
    const [x, y] = at(n), full = share !== null && share >= 1;
    c.fillStyle = full ? "#4fe6ff" : share ? "#2f7fa8" : "#33277c"; c.fillRect(x, y, s, s);
    if (share) { c.fillStyle = "rgba(255,255,255,.22)"; c.fillRect(x, y, s, 9); }
  });
  // Heute blinkt, solange noch etwas offen ist.
  const todayAt = Math.min(last, grid.reduce<number>((last, share, n) => (share === null ? last : n), -1));
  if (todayAt >= 0 && done < due) { const [x, y] = at(todayAt); c.strokeStyle = Math.sin(time * 5) > -0.3 ? "#ff5fc0" : "#b0418a"; c.lineWidth = 8; c.strokeRect(x + 4, y + 4, s - 8, s - 8); }
  // Er läuft seine Serie ab.
  const long = Math.max(1, Math.min(weeks * 7, todayAt + 1)), run = Math.max(0, todayAt - long + 1) + ((time * 2.2) % long), [x1, y1] = at(Math.min(last, Math.floor(run))), x = x1 + s / 2, y = y1 + 14 - Math.sin((run % 1) * Math.PI) * 24;
  c.fillStyle = RED; c.fillRect(x - 17, y, 34, 36); c.fillStyle = INK; c.fillRect(x - 13, y + 5, 26, 15); c.fillStyle = "#ffe9df"; c.fillRect(x - 7, y + 8, 5, 8); c.fillRect(x + 4, y + 8, 5, 8); c.fillStyle = INK; c.fillRect(x - 17, y - 7, 6, 8); c.fillRect(x + 11, y - 7, 6, 8);
}

/** Die aufgeschlagene Zeitung von hinten: Kopf, eine grosse Meldung, Spalten. */
export function paintPaper(sheet: HTMLCanvasElement, day: string, { title, source }: { title: string; source: string }) {
  const c = start(sheet), { width: w, height: h } = sheet, half = w / 2;
  note(c, 4, 4, w - 4, h - 4, 21, "#f4f0e4", 7);
  c.fillStyle = "rgba(20,19,28,.1)"; c.fillRect(half - 9, 12, 18, h - 26);
  write(c, "Nachrichten", half + 26, 66, { size: 40, weight: 850, color: INK, room: half - 60 }); write(c, `${dayOf(day)}. ${MONTHS[Number(day.slice(5, 7)) - 1]}${source ? `, ${source}` : ""}`, half + 28, 96, { size: 22, weight: 650, color: "#6a6658" });
  brush(c, [[half + 24, 110], [w - 34, 108]], { width: 6, color: INK, seed: 4, dry: 1 });
  // So gross, dass auch das längste Wort in die Spalte passt und die Überschrift nicht abreisst.
  const fits = (size: number) => { const lines = wrap(c, title, half - 64, `800 ${size}px ${FONT}`, 5); return lines.every((line) => c.measureText(line).width <= half - 62) ? lines : null; };
  const size = [36, 32, 28, 25, 22].find((one) => fits(one)) ?? 20, high = size * 1.16, lines = fits(size) ?? wrap(c, title, half - 64, `800 ${size}px ${FONT}`, 5); lines.forEach((line, n) => write(c, line, half + 28, 120 + high + n * high, { size, weight: 800, color: INK, room: half - 60 }));
  const block = (x: number, y: number, rows: number, wide: number, seed: number) => { c.fillStyle = "#8d8878"; for (let n = 0; n < rows; n += 1) c.fillRect(x, y + n * 15, wide * (n === rows - 1 ? 0.6 : 0.9 + 0.1 * Math.sin(n * 3.3 + seed)), 5); };
  const below = 142 + lines.length * high; for (const n of [0, 1]) block(half + 28 + n * ((half - 62) / 2 + 6), below, Math.max(2, Math.floor((h - 40 - below) / 15)), (half - 76) / 2, n);
  c.fillStyle = INK; c.fillRect(30, 40, half - 62, 176); c.fillStyle = "#7cc7f2"; c.fillRect(36, 46, half - 74, 164); c.fillStyle = "#2a5fa8"; c.beginPath(); for (const [x, y] of [[36, 210], [36, 168], [96, 160], [112, 74], [128, 160], [140, 160], [156, 74], [172, 160], [half - 38, 172], [half - 38, 210]] as const) c.lineTo(Math.min(x, half - 38), y); c.fill();
  for (const n of [0, 1, 2]) block(32 + n * ((half - 62) / 3), 238, Math.floor((h - 274) / 15), (half - 62) / 3 - 14, n + 4);
}

/** Was oben bei den Zimmern steht: gross eine Zahl, klein daneben in zwei Zeilen, was sie sagt. Ohne Zahl ist `big` leer. `spoken` ist der ganze Satz zum Vorlesen. */
export type Title = { big: string; top: string; low: string; spoken: string };
export function titleOf(room: RoomName, state: Pick<HomeState, "now" | "today" | "shopping" | "calendar" | "streak">): Title {
  const { now: { day }, shopping, streak } = state;
  const title = (count: number, top: string, low: string): Title => ({ big: count > 0 ? String(count) : "", top, low, spoken: [count > 0 ? count : "", top, low].filter(Boolean).join(" ") });
  if (room === "heute") return { big: String(dayOf(day)), top: WEEKDAYS[weekday(day) - 1], low: MONTHS[Number(day.slice(5, 7)) - 1], spoken: formatDay(day) };
  if (room === "kueche") { const { length } = shopping.open; return shopping.status !== "da" ? title(0, "Einkauf", "") : length === 0 ? title(0, "Alles da", "") : length === 1 ? title(1, "Sache", "fehlt") : title(length, "Sachen", "fehlen"); }
  if (room === "gaming") return streak.weeks === 0 ? title(0, "Hobbys", "") : title(streak.weeks, streak.weeks === 1 ? "Woche" : "Wochen", "in Folge");
  if (room === "post" || room === "projekte") return title(0, room === "post" ? "Post" : "Projekte", "");
  // Was von der Arbeitswoche noch offen ist, so wie es unten im Kasten steckt.
  const open = weekOf(state).reduce((sum, one) => sum + one.open, 0);
  return title(open, open === 0 ? "Nichts offen" : "Zettel offen", "diese Woche");
}

/** Ein Zeichen für ein Zimmer: das Ding auf einem breiten Pinselzug in der Farbe des Zimmers. */
export type RoomSign = "topf" | "sonne" | "laptop" | "pad" | "brief" | "schirm";
export function paintSign(atlas: Atlas, name: RoomSign, color: string, on: boolean) {
  const sheet = canvas(192, 168), c = sheet.getContext("2d")!;
  if (on) brush(c, [[6, 104], [90, 92], [188, 98]], { width: 112, color, seed: 6, dry: 0.84 });
  if (name === "brief") paintLetterSign(c, 96, 84, on ? 140 : 128); else if (name === "schirm") paintScreenSign(c, 96, 84, on ? 146 : 132); else atlas.draw(c, name, 96, 84, on ? 140 : 128);
  return sheet;
}
