import { addDays, daysAgo, mondayOf, sinceDay, toMinutes, weekday, type Now } from "@/lib/zeit";
import type { HomeState, RoomName, Slip } from "@/wohnung/vertrag";

/**
 * Was unten zum Abarbeiten liegt, geordnet für jedes Zimmer: die Bons der Küche,
 * der Tag als Streifen, die Arbeitswoche im Karteikasten, die Plätze der Hobbys.
 * Hier wird nur gerechnet; wie es aussieht, steht in `components/zettel/`.
 *
 * Was man gerade abhakt, bleibt liegen, wo es war, mit dem roten Strich darüber.
 * Dafür merkt sich `remember`, wie der Zettel vorher aussah. Erst wer das Zimmer
 * verlässt und wiederkommt, findet es bei den erledigten.
 */
export type Kept = ReadonlyMap<string, Slip>;
export const NOTHING_KEPT: Kept = new Map();

const DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"], LONG_DAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
/** Liegt eine Ware so viele Tage auf der Liste, wird sie gelb. */
const OLD_WARE = 3;
const ELSEWHERE = "Sonstiges";

type Lists = Pick<HomeState, "today" | "later" | "calendar" | "shopping" | "routines">;
/** Jeder Zettel einmal. Was im Kalender nur als Aussicht steht, zählt nicht. */
function byId({ today, later, calendar, shopping, routines }: Lists): Map<string, Slip> {
  const all = new Map<string, Slip>();
  for (const slips of [today, shopping.open, shopping.cart, routines, later, ...calendar.map((entry) => entry.slips.filter(({ can, done }) => done || can.length > 0))]) for (const slip of slips) if (!all.has(slip.id)) all.set(slip.id, slip);
  return all;
}

/** Merkt sich, was zwischen zwei Ständen erledigt wurde, so wie es vorher dalag. Was wieder offen oder ganz weg ist, wird vergessen. */
export function remember(kept: Kept, before: Lists, after: Lists): Kept {
  const then = byId(before), next = new Map<string, Slip>();
  for (const [id, { done }] of byId(after)) {
    if (!done) continue;
    const was = then.get(id), old = kept.get(id) ?? (was && !was.done ? was : undefined);
    if (old) next.set(id, old);
  }
  return next.size === kept.size && [...next].every(([id, slip]) => kept.get(id) === slip) ? kept : next;
}
/** Der Zettel, wie er dalag, nur eben erledigt. */
export function asLeft(slip: Slip, kept: Kept): Slip {
  const old = kept.get(slip.id);
  return old && slip.done ? { ...slip, day: old.day, time: old.time, head: old.head, note: old.note, late: old.late } : slip;
}
/** Schon beim Hereinkommen erledigt: liegt hinten. */
const settled = (slip: Slip, kept: Kept) => slip.done && !kept.has(slip.id);

// --- Was in welchem Zimmer liegt ---------------------------------------------

export type Stand = Pick<HomeState, "now" | "today" | "later" | "calendar" | "routines" | "shopping">;
const FROM_HOME = "haushalt:", FROM_ROUTINE = "routine:";
/** Die künftigen Tage einer Routine sind nur eine Aussicht, keine Aufgabe. */
const isOutlook = ({ id, can, done }: Slip) => !done && can.length === 0 && id.startsWith(FROM_ROUTINE);
const unique = (slips: readonly Slip[]) => [...new Map(slips.map((slip) => [slip.id, slip])).values()];
const byDay = (slips: readonly Slip[], kept: Kept) => slips.map((slip) => asLeft(slip, kept)).sort((a, b) => (a.day ?? "9").localeCompare(b.day ?? "9") || (a.time ?? "99").localeCompare(b.time ?? "99") || a.title.localeCompare(b.title));
/** Gerade abgehakt, und dran gewesen wäre es erst nach diesem Tag oder irgendwann: Auch das bleibt noch liegen. */
const wasAfter = ({ today }: Pick<Stand, "today">, day: string, kept: Kept) => today.filter(({ id, done }) => { const was = kept.get(id); return done && !!was && (was.day === null || was.day > day); });
const after = ({ calendar }: Pick<Stand, "calendar">, day: string) => calendar.filter((entry) => entry.day > day).flatMap(({ slips }) => slips).filter((slip) => !isOutlook(slip));

/** Heute: alles von heute, auch die Routinen und die Hobbys. Nur die Arbeit nicht, die hat ihr eigenes Zimmer. */
export const atHome = ({ today }: Pick<Stand, "today">): Slip[] => today.filter(({ area }) => area !== "work");
/** Was zuhause erst später dran ist oder keinen Tag hat. */
export const laterAtHome = (state: Omit<Stand, "routines" | "shopping">, kept: Kept = NOTHING_KEPT): Slip[] => byDay(unique([...after(state, state.now.day), ...state.later, ...wasAfter(state, state.now.day, kept)]).filter(({ area }) => area !== "work" && area !== "hobby"), kept);
/** Was bei der Arbeit erst nach dieser Woche dran ist oder keinen Tag hat. */
export function laterAtWork(state: Omit<Stand, "routines" | "shopping">, kept: Kept = NOTHING_KEPT): Slip[] {
  const sunday = addDays(mondayOf(state.now.day), 6);
  return byDay(unique([...after(state, sunday), ...state.later, ...wasAfter(state, sunday, kept)]).filter(({ area }) => area === "work"), kept);
}
/** Hobbys: was wiederkommt und daneben, was man sich einmal vorgenommen hat, egal für wann. Den heutigen Tag zeigt schon ihr Platz, bei einer Routine wie bei einem Hobby ohne feste Tage. */
export const hobbiesOf = ({ routines, today, now, calendar, later }: Pick<Stand, "now" | "routines" | "today" | "calendar" | "later">): Slip[] =>
  [...routines, ...unique([...today, ...after({ calendar }, now.day), ...later]).filter(({ title, routine, done }) => !routine && !(done && routines.some((one) => one.week && one.title === title)))].filter(({ area }) => area === "hobby");
/** Küche: neben dem Einkauf, was heute aus dem Haushaltsplaner dran ist. Was schon vorher erledigt war, braucht dort keinen Platz. */
export const choresOf = ({ today, now }: Pick<Stand, "today" | "now">, kept: Kept = NOTHING_KEPT): Slip[] => inOrder(today.filter((slip) => slip.id.startsWith(FROM_HOME) && !settled(slip, kept)), now, kept);

/** Alles, was in diesem Zimmer zu finden ist, auch hinter „Später“. Jede offene Aufgabe liegt in mindestens einem. */
export function slipsIn(room: RoomName, state: Stand): Slip[] {
  switch (room) {
    case "kueche": return [...state.shopping.open, ...state.shopping.cart, ...choresOf(state)];
    case "heute": return [...atHome(state), ...laterAtHome(state)];
    case "arbeit": return [...weekOf(state).flatMap(({ slips }) => slips), ...laterAtWork(state)];
    case "gaming": return hobbiesOf(state);
    default: return [];
  }
}
/** In welchem Zimmer liegt er? Was heute dran ist, am liebsten im Wohnzimmer. */
export const roomOfSlip = (id: string, state: Stand): RoomName | null => (["heute", "arbeit", "gaming", "kueche"] as const).find((room) => slipsIn(room, state).some((slip) => slip.id === id)) ?? null;

// --- Was vorn auf einem Zettel steht -----------------------------------------

/** Die Worte vor dem Namen. `loud` heisst: überfällig, also gelb. */
export type Lead = { text: string; loud: boolean };
const dateOf = (day: string) => `${Number(day.slice(8))}.${Number(day.slice(5, 7))}.`;
const shortDay = (day: string, today: string) => (day < addDays(today, 7) ? DAYS[weekday(day) - 1] : dateOf(day));

/** „14:30“, „seit 11:00“, „seit 2 Tagen“, „Sa 11:00“. In der Woche (`dated`) steht der Tag schon darüber. */
export function leadOf(slip: Slip, { day: today }: Now, dated = false): Lead | null {
  const { day, time, late } = slip;
  if (day !== null && day < today) return late ? { text: sinceDay(day, today), loud: true } : time ? { text: time, loud: false } : null;
  if (late && time) return { text: `seit ${time}`, loud: true };
  const text = [day !== null && day > today && !dated ? shortDay(day, today) : "", time ?? ""].filter(Boolean).join(" ");
  return text ? { text, loud: false } : null;
}

/** Dasselbe kürzer, wenn es eng wird: „4 Tage“ statt „seit 4 Tagen“. Gelb bleibt es, und das heisst: liegt schon so lange. */
export const shortLead = ({ text, loud }: Lead): Lead => ({ text: text.replace(/^seit /, "").replace(/^(\d+ (?:Tage|Monate))n$/, "$1"), loud });
/** Ein Wort, das allein nicht in die Zeile passt, bekommt weiche Trennstellen: vor dem letzten Mitlaut zwischen zwei Selbstlauten, und „kl“ oder „br“ nach einem Mitlaut bleiben zusammen. Vorn und hinten bleiben drei Buchstaben stehen. */
export const softly = (text: string, letters: number): string =>
  text.split(" ").map((word) => (word.length <= letters ? word : word.replace(/(?<=[aeiouyäöü][^aeiouyäöü\W]*)(?=(?:sch|ch|ck|ph|th|qu|(?<=[^aeiouyäöü\W])(?:[bfgkp]l|[bdfgkpt]r)|[^aeiouyäöü\W])[aeiouyäöü])/gi, (_, at: number) => (at < 3 || word.length - at < 3 || /s\|ch|c\|[hk]|[^aeiouyäöü](?:[bfgkp]\|l|[bdfgkpt]\|r)/i.test(`${word.slice(at - 2, at)}|${word.slice(at)}`) ? "" : "\u00ad")))).join(" ");
/** Passt dieser Satz in so viele Zeilen mit je so vielen Buchstaben? Umgebrochen wird nur zwischen Wörtern. */
export function fits(text: string, letters: number, lines: number): boolean {
  // Ohne Platz passt nichts, und das Umbrechen unten käme nie an ein Ende.
  if (letters < 1) return text === "";
  let line = 1, used = 0;
  for (const { length } of text.split(" ")) {
    if (used > 0 && used + 1 + length > letters) { line += 1; used = 0; }
    used += (used > 0 ? 1 : 0) + length;
    while (used > letters) { line += 1; used -= letters; }
  }
  return line <= lines;
}

function rankOf(slip: Slip, { day: today }: Now, kept: Kept): string {
  if (settled(slip, kept)) return `9${slip.time ?? "99"}`;
  const { day, time, late } = asLeft(slip, kept);
  if (day !== null && day < today) return `0${day}${time ?? "99"}`;
  if (day !== null && day > today) return `4${day}${time ?? "99"}`;
  return late ? `1${time ?? ""}` : time ? `2${time}` : "3";
}
/** Was liegt, zuerst und das Älteste vorn; dann nach Uhrzeit, dann was keine hat, zuletzt, was schon erledigt war. */
export function inOrder(slips: readonly Slip[], now: Now, kept: Kept = NOTHING_KEPT): Slip[] {
  const rank = (slip: Slip) => rankOf(slip, now, kept);
  return [...slips].sort((a, b) => rank(a).localeCompare(rank(b)) || a.title.localeCompare(b.title)).map((slip) => asLeft(slip, kept));
}

// --- Zu viel für ein Blatt: Reiter -------------------------------------------

export type Pile<T = Slip> = { name: string; slips: T[] };
/** Ein Reiter über einer Liste, die sonst zu lang wäre, und welcher Teil seines Stosses darunter liegt, ab null. */
export type Leaf<T = Slip> = Pile<T> & { key: string; part: number };
/** Jeder Stoss bekommt einen Reiter; was länger als `most` ist, wird gleichmässig geteilt. So muss man nie schieben. */
export const leavesOf = <T = Slip>(piles: readonly Pile<T>[], most: number): Leaf<T>[] =>
  piles.flatMap(({ name, slips }) => {
    const parts = Math.ceil(slips.length / Math.max(1, most)), each = Math.ceil(slips.length / Math.max(1, parts));
    return Array.from({ length: parts }, (_, part): Leaf<T> => ({ key: `${name} ${part}`, name, part, slips: slips.slice(part * each, (part + 1) * each) }));
  });
/** So viele Reihen hat der vollste Teil. Alle Teile werden so hoch, sonst wandern die Reiter unter dem Finger weg. */
export const mostRows = <T>(leaves: readonly Leaf<T>[], columns: number): number => Math.max(1, ...leaves.map(({ slips }) => Math.ceil(slips.length / columns)));
/** Ein Reiter: `to` ist der Teil, der beim Antippen nach vorn kommt. */
export type Tab = { key: string; /** Leer beim zweiten Teil eines Stosses. */ name: string; /** Steht klein dahinter. */ count: string; label: string; to: number; on: boolean };
/** So breit wird ein Reiter mit Namen etwa, und so breit muss einer mit nur einer Zahl mindestens sein. */
const tabWidth = (name: string) => name.length * 8 + 22, BARE = 34;
/** Ist ein Stoss geteilt, trägt nur der erste Teil den Namen. Wird es so zu eng, hat jeder Stoss einen Reiter, und neben dem vorderen blättert ein zweiter weiter: „2/5“. */
export function tabsOf<T extends { done: boolean }>(leaves: readonly Leaf<T>[], at: number, width: number, long: (leaf: Leaf<T>) => string = ({ name }) => name): Tab[] {
  const openIn = (some: readonly Leaf<T>[]) => some.reduce((sum, { slips }) => sum + slips.filter(({ done }) => !done).length, 0), text = (count: number) => (count > 0 ? String(count) : "");
  const mineOf = (name: string) => leaves.filter((one) => one.name === name), close = leaves.reduce((sum, { name, part }) => sum + (part === 0 ? tabWidth(name) : BARE), 0) > width;
  return leaves.flatMap((leaf, n): Tab[] => {
    const { key, name, part, slips } = leaf, mine = mineOf(name), open = openIn(close ? mine : [leaf]);
    if (!close) return [{ key, name: part === 0 ? name : "", count: text(open || (part > 0 ? slips.length : 0)), label: `${long(leaf)}${mine.length > 1 ? `, Teil ${part + 1}` : ""}, ${open} offen`, to: n, on: n === at }];
    if (part > 0) return [];
    const front = leaves[at]?.name === name, now = front ? leaves[at].part : 0, next = (now + 1) % mine.length, tab: Tab = { key, name, count: text(open), label: `${long(leaf)}, ${open} offen`, to: n, on: front };
    return front && mine.length > 1 ? [tab, { key: `${name} weiter`, name: "", count: `${now + 1}/${mine.length}`, label: `${long(leaf)}: Teil ${now + 1} von ${mine.length}, weiter zu Teil ${next + 1}`, to: n + next, on: false }] : [tab];
  });
}
const PILES = ["Liegt", "Nachher", "Egal wann", "Fertig"] as const;
/** Der Tag in Stössen: was liegt, was noch eine Uhrzeit vor sich hat, was egal wann geht, und was schon erledigt war. */
export function dayPiles(slips: readonly Slip[], now: Now, kept: Kept = NOTHING_KEPT): Pile[] {
  const pile = (slip: Slip): (typeof PILES)[number] => { const [first] = rankOf(slip, now, kept); return first < "2" ? "Liegt" : first === "2" ? "Nachher" : first === "9" ? "Fertig" : "Egal wann"; };
  return PILES.map((name) => ({ name, slips: inOrder(slips.filter((slip) => pile(slip) === name), now, kept) })).filter((one) => one.slips.length > 0);
}

// --- Küche: Bons -------------------------------------------------------------

export type Receipt = { name: string; tone: string; slips: Slip[] };
export const IN_CART = "Im Wagen";
/** Ein Bon je Abteilung, in der Reihenfolge, in der man durch den Laden geht; zuletzt, was schon vorher im Wagen lag. */
export function receiptsOf({ open, cart, shelves = [] }: HomeState["shopping"], kept: Kept = NOTHING_KEPT): Receipt[] {
  const here = [...open, ...cart.filter((slip) => !settled(slip, kept))], names = [...new Set([...shelves, ...here.map(({ shelf }) => shelf ?? ELSEWHERE)])];
  const receipts = names.map((name): Receipt => {
    const slips = here.filter(({ shelf }) => (shelf ?? ELSEWHERE) === name).sort((a, b) => a.title.localeCompare(b.title));
    return { name, tone: slips[0]?.tone ?? "", slips: slips.map((slip) => asLeft(slip, kept)) };
  });
  return [...receipts, { name: IN_CART, tone: "#ff4f33", slips: cart.filter((slip) => settled(slip, kept)) }].filter(({ slips }) => slips.length > 0);
}
/** Lange Bons werden geteilt, damit keiner höher wird als so viele Zeilen. */
export const cutReceipts = (receipts: readonly Receipt[], rows: number): Receipt[] =>
  receipts.flatMap((one) => Array.from({ length: Math.ceil(one.slips.length / rows) }, (_, n): Receipt => ({ ...one, slips: one.slips.slice(n * rows, (n + 1) * rows) })));
/** Dasselbe gleichmässig: vierzehn bei höchstens zehn Zeilen sind zweimal sieben, nicht zehn und vier. */
export const halved = (receipt: Receipt, rows: number): Receipt[] => cutReceipts([receipt], Math.ceil(receipt.slips.length / Math.ceil(receipt.slips.length / rows)));
/** Welche Bons untereinander hängen können: kurze Nachbarn, solange sie zusammen nicht mehr als `rows` Zeilen brauchen. `head` ist, was der Name eines weiteren kostet. */
export function stacked(sizes: readonly number[], rows: number, head: number): number[][] {
  const stacks: number[][] = []; let left = 0;
  sizes.forEach((size, n) => { const need = size + head; if (n > 0 && need <= left) { stacks.at(-1)!.push(n); left -= need; } else { stacks.push([n]); left = rows - size; } });
  return stacks;
}
/**
 * Am Telefon liegt ein Bon vorn, die anderen stehen als Reiter darüber. Keiner wird länger als `most`, damit man nie schieben muss: Ein grosser wird
 * gleichmässig geteilt. Wären es mehr als `tabs` Reiter, rücken die kleinsten Nachbarn zusammen; was schon im Wagen liegt, bleibt für sich.
 */
export function tabbed(receipts: readonly Receipt[], { most, tabs }: { most: number; tabs: number }): Receipt[] {
  const all = receipts.flatMap((one) => halved(one, most));
  while (all.length > tabs) {
    const sizes = all.slice(1).map(({ name, slips }, n) => (name === IN_CART ? Infinity : all[n].slips.length + slips.length)), least = Math.min(...sizes), n = sizes.indexOf(least);
    if (least > most) break;
    const [a, b] = [all[n], all[n + 1]];
    all.splice(n, 2, { name: [...new Set([a.name, b.name])].join(", "), tone: a.tone, slips: [...a.slips, ...b.slips] });
  }
  return all;
}
/** Verteilt die Bons auf Spalten, immer dorthin, wo am meisten Platz ist. */
export function inColumns(receipts: readonly Receipt[], count: number): Receipt[][] {
  const columns: Receipt[][] = Array.from({ length: count }, () => []), high = columns.map(() => 0);
  for (const one of receipts) { const n = high.indexOf(Math.min(...high)); columns[n].push(one); high[n] += 0.8 + one.slips.length; }
  return columns;
}
/** Seit wann eine Ware fehlt. Gelb wird es erst nach ein paar Tagen. */
export const missingSince = ({ since }: Slip, today: string): Lead | null => (since && since < today ? { text: sinceDay(since, today), loud: daysAgo(since, today) >= OLD_WARE } : null);
/**
 * Unter dem Namen teilen sich Menge und Dauer eine Zeile mit so vielen Buchstaben. Abgeschnitten wird davon nichts: Wird es eng, steht die Dauer
 * kürzer da, und was noch nicht lange fehlt, sagt es gar nicht. Ist der Name zu lang oder reicht auch das nicht, läuft alles über beide Zeilen (`flows`), wenn es dort hineinpasst.
 */
export function amountLine(slip: Slip, today: string, letters: number): { amount: string; since: Lead | null; flows: boolean } {
  const { head: amount, title } = slip, known = missingSince(slip, today), line = (since: Lead | null) => fits([amount, since && !since.loud && "·", since?.text].filter(Boolean).join(" "), letters, 1);
  const since = !known || !amount || line(known) ? known : known.loud ? shortLead(known) : null;
  const whole = (text: string) => text.replaceAll(" ", "\u00a0"), both = [title, since && whole(since.text), whole(amount)].filter(Boolean).join(" ");
  return { amount, since, flows: !!(amount || since) && (!line(since) || !fits(title, Math.floor(letters * BOLD), 1)) && fits(both, Math.floor(letters * 0.92), 2) };
}
/** Der Name ist grösser und fetter geschrieben, von ihm passt weniger in die Zeile. */
const BOLD = 0.86;
/** So viele Buchstaben braucht die breiteste Zeile dieses Bons, wenn nichts gekürzt werden soll. */
export const lettersFor = (slips: readonly Slip[], today: string): number =>
  Math.max(...slips.map((slip) => { const { amount, since } = amountLine(slip, today, 0); return Math.max(Math.ceil(slip.title.length / BOLD), [amount, since?.text].filter(Boolean).join(" ").length); }));
/** Verteilt den Platz auf die Bons: erst, was jeder braucht, dann den Rest gleichmässig. Reicht es nicht, `null`. */
export function widthsFor(needs: readonly number[], room: number, gap: number, most: number): number[] | null {
  const spare = (room + gap) / needs.length - gap - needs.reduce((sum, one) => sum + Math.min(most, one), 0) / needs.length;
  return spare < 0 ? null : needs.map((one) => Math.min(most, Math.floor(Math.min(most, one) + spare)));
}

// --- Heute: der Tag als Streifen ---------------------------------------------

export const STRIP = { from: 6, to: 24 };
/** Wo diese Uhrzeit auf dem Streifen liegt, von 0 bis 1. */
export const shareOf = (time: string): number => Math.min(1, Math.max(0, (toMinutes(time) / 60 - STRIP.from) / (STRIP.to - STRIP.from)));
/** Ein Punkt je Aufgabe mit Uhrzeit. Was von früher liegt, hat heute keine mehr. */
export const dotsOf = (slips: readonly Slip[], { day: today }: Now): { id: string; share: number; done: boolean; late: boolean }[] =>
  slips.flatMap(({ id, day, time, done, late }) => (time !== null && day === today ? [{ id, share: shareOf(time), done, late }] : []));

/** Was an seiner Uhrzeit hängt, und was daneben liegt: ohne Uhrzeit, von früher oder erst später. */
export function splitDay(slips: readonly Slip[], now: Now, kept: Kept = NOTHING_KEPT): { timed: Slip[]; loose: Slip[] } {
  const all = inOrder(slips, now, kept), hangs = ({ day, time }: Slip) => time !== null && day === now.day;
  // Was schon vorher erledigt war, ist auf dem Streifen nur noch ein Strich.
  return { timed: all.filter((slip) => hangs(slip) && !settled(slip, kept)).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? "")), loose: all.filter((slip) => !hangs(slip)) };
}
export type Flag = { slip: Slip; /** Linke Kante, und wo der Faden am Streifen sitzt. */ x: number; at: number; lane: number };
/** Hängt jede Aufgabe möglichst unter ihre Uhrzeit, in so wenige Reihen wie möglich. Passt es nicht, `null`: Dann wird es eine Liste. */
export function hangFlags(timed: readonly Slip[], { width, flag, gap, lanes }: { width: number; flag: number; gap: number; lanes: number }): Flag[] | null {
  const free = Array.from({ length: lanes }, () => 0), flags: Flag[] = [];
  for (const slip of timed) {
    const at = shareOf(slip.time ?? "00:00") * width, wish = Math.max(0, Math.min(at - 12, width - flag)), open = free.findIndex((from) => from <= wish), lane = open >= 0 ? open : free.indexOf(Math.min(...free)), x = Math.max(wish, free[lane]);
    if (x + flag > width + 1) return null;
    free[lane] = x + flag + gap; flags.push({ slip, x, at, lane });
  }
  return flags;
}
/** Die erste Lücke zwischen `from` und `to`, in die etwas so Breites passt. So steht ein Name neben den Stundenzahlen statt darauf. */
export function gapFor(from: number, to: number, width: number, taken: readonly (readonly [from: number, to: number])[]): number | null {
  let at = from;
  for (const [start, end] of [...taken].sort((a, b) => a[0] - b[0])) { if (start - at >= width) break; at = Math.max(at, end); }
  return to - at >= width ? at : null;
}

// --- Arbeit: die Woche -------------------------------------------------------

export type WeekDay = { day: string; name: string; long: string; date: string; today: boolean; past: boolean; slips: Slip[]; open: number };
/** Die Arbeitswoche, Tag für Tag. Was von früher liegt, liegt bei heute, sonst fiele es mit der neuen Woche heraus. */
export function weekOf({ calendar, now, today }: Pick<HomeState, "calendar" | "now" | "today">, kept: Kept = NOTHING_KEPT): WeekDay[] {
  const monday = mondayOf(now.day), sunday = addDays(monday, 6);
  const left = today.filter(({ day, done }) => !done && day !== null && day < monday).map((slip) => ({ slip, day: now.day }));
  const all = [...left, ...calendar.filter(({ day }) => day >= monday && day <= sunday).flatMap(({ day, slips }) => slips.map((slip) => { const was = slip.done && kept.get(slip.id)?.day; return { slip, day: was && was <= sunday ? (was < monday ? now.day : was) : day }; }))].filter(({ slip }) => slip.area === "work");
  return DAYS.map((name, n) => {
    const day = addDays(monday, n), slips = inOrder(all.filter((one) => one.day === day).map(({ slip }) => slip), now, kept);
    return { day, name, long: LONG_DAYS[n], date: `${Number(day.slice(8))}.`, today: day === now.day, past: day < now.day, slips, open: slips.filter(({ done }) => !done).length };
  });
}

// --- Gaming: die Hobbys ------------------------------------------------------

export type Place = { slip: Slip; /** Heute dran? Eine Routine ist sonst nur zum Ansehen da. */ due: boolean; /** „17:00“ oder wann er wieder dran ist: „Sa“. */ when: string };
/** An welchem Tag ist sie als Nächstes dran? Steht diese Woche nichts mehr aus, am ersten Tag der nächsten. */
function nextDay({ dots = [] }: Slip, { day: today }: Now): string {
  const here = weekday(today) - 1, later = dots.findIndex((dot, n) => n > here && dot !== "frei"), n = later >= 0 ? later : dots.findIndex((dot) => dot !== "frei");
  return n < 0 ? "" : DAYS[n];
}
/** Auf dem Schild über dem Bild ist es eng, und gelb heisst schon: liegt so lange. */
function whenOf(slip: Slip, now: Now): string { const lead = leadOf(slip, now); return lead ? shortLead(lead).text : ""; }
/** Erst was heute dran ist, Überfälliges vorn, dann was schon geschafft war; danach, was man sich noch vorgenommen hat, und am Ende, was heute frei hat. */
export function placesOf(hobbies: readonly Slip[], now: Now, kept: Kept = NOTHING_KEPT): Place[] {
  const isDue = ({ day }: Slip) => day !== null && day <= now.day;
  const rank = (one: Slip) => { const slip = asLeft(one, kept); return !isDue(slip) ? (slip.routine ? "9" : `7${slip.day ?? "9"}`) : settled(one, kept) ? "5" : slip.late ? `1${slip.time ?? ""}` : `2${slip.time ?? "99"}`; };
  return [...hobbies].sort((a, b) => rank(a).localeCompare(rank(b)) || a.title.localeCompare(b.title)).map((one) => {
    const slip = asLeft(one, kept), due = isDue(slip);
    return { slip, due, when: slip.routine ? (due ? (slip.time ?? "") : nextDay(slip, now)) : whenOf(slip, now) };
  });
}
/** Die Plätze in Stössen: heute dran, einmal vorgenommen, heute frei. */
export const placePiles = (places: readonly Place[]): Pile[] =>
  (["Heute", "Vorgenommen", "Pause"] as const).map((name) => ({ name, slips: places.filter(({ slip, due }) => name === (due ? "Heute" : slip.routine ? "Pause" : "Vorgenommen")).map(({ slip }) => slip) })).filter(({ slips }) => slips.length > 0);
export const progressOf = (places: readonly Place[]): { done: number; due: number } => ({ done: places.filter(({ slip, due }) => due && slip.done).length, due: places.filter(({ due }) => due).length });

// --- Einzelheiten ------------------------------------------------------------

/** Ein Hobby ohne feste Tage: „1 von 2“, oder wie oft diese Woche schon. */
export const weekText = ({ done, goal }: NonNullable<Slip["week"]>): string => (goal > 0 ? `${done} von ${goal}` : done > 0 ? `${done} mal` : "mal so, mal so");
/** Die Zeilen unter dem Namen, wenn ein Zettel offen liegt. Nur was wir wirklich wissen. */
export function linesOf(slip: Slip, kind: "ware" | "aufgabe" | "routine", { day: today }: Now): string[] {
  const { day, time, head, done, late, note, shelf, since, rate } = slip, clock = time ? `${time} Uhr` : "";
  const some = (...lines: (string | false | undefined)[]) => lines.filter((line): line is string => !!line);
  if (kind === "ware") return some(head && `Menge: ${head}`, shelf && `Abteilung: ${shelf}`, done ? "Liegt im Wagen" : since && (since < today ? `Auf der Liste ${sinceDay(since, today)}` : "Seit heute auf der Liste"));
  if (slip.week) return some(`${slip.week.goal > 0 || slip.week.done > 0 ? "Diese Woche " : "Ohne feste Tage, "}${weekText(slip.week)}`, done && "Heute gemacht");
  if (kind === "routine") return some(some(head, clock || "egal wann").join(", "), rate && `${rate.done} von ${rate.due} in vier Wochen`, day === null ? "Heute nicht dran" : done ? "Heute geschafft" : late && time ? `Heute dran, seit ${time}` : "Heute dran");
  const named = day === null ? "Ohne Tag" : day === today ? "Heute" : `${day < today ? "Vom " : ""}${LONG_DAYS[weekday(day) - 1]}, ${dateOf(day)}`;
  return some(some(named, clock || (day === today && "ohne Uhrzeit")).join(", "), done ? "Erledigt" : late && (day !== null && day < today ? `Liegt ${sinceDay(day, today)}` : "Überfällig"), note && `Aus: ${note}`);
}
