import { holiday } from "@/lib/kalender";
import { addDays, toMinutes, weekday } from "@/lib/zeit";

/**
 * Der Arbeitstag in Blöcken. Aus den festen Zeiten (Arbeit, Mittag, Meeting)
 * wird ein Plan, der ohne Antippen läuft. Kommt etwas dazwischen, wird der Rest
 * neu gelegt: Kürzer wird zuerst der Kleinkram, dann der Fokus. Die beiden
 * Reviews bleiben immer stehen, eines vor dem Mittag und eines am Nachmittag.
 *
 * Alles hier ist rein. Uhrzeiten sind Text in Ortszeit; die Zeiten des Nutzers
 * stehen in der Datenbank, nie im Code.
 */
export type WorkTimes = {
  from: string;
  to: string;
  lunch: { at: string; minutes: number } | null;
  meeting: { at: string; minutes: number } | null;
  /** Arbeitstage als Ziffern wie bei den Routinen: "12345" ist Montag bis Freitag. */
  days: string;
  /** Urlaubstage im Jahr. `null`: weiss er noch nicht. */
  leave: number | null;
};
/** Ein Eintrag im Kalender. `part` sagt, wann man frei hat. */
export type Leave = { from: string; to: string; part: "ganz" | "vormittag" | "nachmittag"; kind: "urlaub" | "krank" };

export type BlockKind = "start" | "focus" | "pause" | "reviews" | "lunch" | "buffer" | "meeting" | "appointment" | "small" | "close";
export type Block = { kind: BlockKind; from: string; to: string };
export const BLOCK_NAMES: Record<BlockKind, string> = {
  start: "Ankommen", focus: "Fokus", pause: "Pause", reviews: "Reviews", lunch: "Mittag", buffer: "Luft", meeting: "Meeting", appointment: "Termin", small: "Kleinkram", close: "Abschluss",
};

/** Was den Plan des Tages ändert, in der Reihenfolge, in der es geschah. `at` ist die Uhrzeit des Tipps. */
export type PlanStep =
  /** Heute geht es erst dann los. */
  | { kind: "begin"; at: string }
  | { kind: "appointment"; at: string; from: string; to: string }
  /** Was gerade läuft, dauert länger. */
  | { kind: "longer"; at: string; minutes: number }
  | { kind: "pause"; at: string; minutes: number }
  /** Die Pause ist vorbei. */
  | { kind: "resume"; at: string }
  /** Reviews vorziehen. */
  | { kind: "reviews"; at: string }
  /** So lange dauert das Meeting heute, vom Anfang an. */
  | { kind: "meeting"; minutes: number }
  | { kind: "finish"; at: string };

const two = (value: number) => String(value).padStart(2, "0");
export const clock = (minutes: number): string => `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
/** So sagt man eine Uhrzeit: „9:15“ statt „09:15“. */
export const spoken = (time: string): string => time.replace(/^0/, "");
export const plus = (time: string, minutes: number): string => clock(Math.max(0, Math.min(1439, toMinutes(time) + minutes)));
export const minutesOf = ({ from, to }: Pick<Block, "from" | "to">): number => toMinutes(to) - toMinutes(from);

// --- Was für ein Tag ist das? --------------------------------------------------

export type DayKind =
  | { works: true; /** Ein halber Tag Urlaub: Diese Hälfte ist frei. */ free: "vormittag" | "nachmittag" | null }
  | { works: false; why: "wochenende" | "feiertag" | "urlaub" | "krank"; /** Der Feiertag. */ name: string; /** Der letzte freie Tag am Stück. */ until: string };

export const leaveOn = (day: string, leave: readonly Leave[]): Leave | null => leave.find(({ from, to }) => day >= from && day <= to) ?? null;
/** Arbeitet man an diesem Tag überhaupt, wenn man keinen Urlaub hat? */
export const isWorkday = (day: string, { days }: Pick<WorkTimes, "days">): boolean => days.includes(String(weekday(day))) && holiday(day) === null;
const isFree = (day: string, times: Pick<WorkTimes, "days">, leave: readonly Leave[]) => !isWorkday(day, times) || leaveOn(day, leave)?.part === "ganz";

export function kindOf(day: string, times: Pick<WorkTimes, "days">, leave: readonly Leave[]): DayKind {
  const taken = leaveOn(day, leave);
  if (!isFree(day, times, leave)) return { works: true, free: taken && taken.part !== "ganz" ? taken.part : null };
  let until = day;
  // Länger als ein Jahr ist niemand weg; die Grenze hält nur fest, dass es aufhört.
  for (let n = 0; n < 400 && isFree(addDays(until, 1), times, leave); n += 1) until = addDays(until, 1);
  return { works: false, why: taken?.part === "ganz" ? taken.kind : holiday(day) ? "feiertag" : "wochenende", name: holiday(day) ?? "", until };
}
/** Der nächste Tag nach `day`, an dem gearbeitet wird. */
export function nextWorkday(day: string, times: Pick<WorkTimes, "days">, leave: readonly Leave[]): string {
  let next = addDays(day, 1);
  for (let n = 0; n < 400 && isFree(next, times, leave); n += 1) next = addDays(next, 1);
  return next;
}

/** Von wann bis wann an diesem Tag gearbeitet wird. Ein halber Tag ist die Hälfte der Arbeitszeit, den Mittag nicht mitgezählt. */
export function hoursOf({ from, to, lunch }: WorkTimes, kind: DayKind): { from: string; to: string } | null {
  if (!kind.works) return null;
  if (!kind.free) return { from, to };
  const [start, end] = [toMinutes(from), toMinutes(to)], noon = lunch ? toMinutes(lunch.at) : Infinity, rest = lunch?.minutes ?? 0, half = Math.round((end - start - rest) / 10) * 5;
  if (kind.free === "nachmittag") return { from, to: clock(start + half > noon ? start + half + rest : start + half) };
  return { from: clock(end - half < noon + rest ? end - half - rest : end - half), to };
}

// --- Die Blöcke legen ----------------------------------------------------------

type Span = { kind: BlockKind; from: number; to: number };
/** Was alles in eine Lücke soll, `least` ist die kürzeste Länge, auf die es schrumpfen darf. */
type Part = { kind: BlockKind; size: number; least: number };
const ARRIVE = 15, CLOSE = 15, SMALL = 45, /** So lang ist ein Fokusblock höchstens, und so lang muss er sein, damit er sich lohnt. */ MOST = 100, LEAST = 20;
const FIRST_REVIEWS = 45, SECOND_REVIEWS = 30, SHORT_REVIEWS = 20, LEAST_REVIEWS = 15;
/** Pausen: am Vormittag kürzer als am Nachmittag. */
const PAUSE = { early: 10, late: 15 };
/** Nach so vielen Minuten ohne Pause kommt eine. */
const TIRED = 75;
/** Ist nur noch so wenig vom Tag da, kommen die ersten Reviews gleich dran, sonst lägen beide hintereinander. */
const FEW = 200;
const FIXED_KINDS: readonly BlockKind[] = ["lunch", "meeting", "appointment"];
const isFixed = ({ kind }: Pick<Span, "kind">) => FIXED_KINDS.includes(kind);
const size = (parts: readonly Part[]) => parts.reduce((sum, part) => sum + part.size, 0);
const five = (minutes: number) => Math.round(minutes / 5) * 5;

/** Nimmt `missing` Minuten heraus: erst vom Kleinkram, dann vom Abschluss und vom Ankommen, zuletzt von den Reviews. */
function squeeze(parts: Part[], missing: number): Part[] {
  let left = missing;
  for (const kind of ["small", "close", "start", "pause", "reviews"] as const) for (const part of parts) if (part.kind === kind && left > 0) { const cut = Math.min(left, part.size - part.least); part.size -= cut; left -= cut; }
  // Reicht es auch so nicht, bleiben nur die Reviews.
  for (const kind of ["close", "start", "reviews"] as const) for (const part of parts) if (part.kind === kind && left > 0) { const cut = Math.min(left, part.size); part.size -= cut; left -= cut; }
  return parts.filter((part) => part.size > 0);
}

/** Füllt eine Lücke: vorn `lead`, hinten `tail`, dazwischen Fokus mit Pausen. */
function fill(from: number, to: number, lead: Part[], tail: Part[], { pause, tired }: { pause: number; tired: boolean }): Span[] {
  let rest = to - from - size(lead) - size(tail);
  if (rest < 0) { const all = squeeze([...lead, ...tail], -rest); lead = all.filter((part) => lead.includes(part)); tail = all.filter((part) => tail.includes(part)); rest = Math.max(0, to - from - size(all)); }
  const middle: Part[] = [], part = (kind: BlockKind, minutes: number): Part => ({ kind, size: minutes, least: 0 });
  if (tired && rest >= pause) { middle.push(part("pause", pause)); rest -= pause; }
  const taker = tail.find(({ kind }) => kind === "reviews") ?? tail.find(({ kind }) => kind === "small") ?? lead.find(({ kind }) => kind === "reviews");
  if (rest < LEAST && taker) { taker.size += rest; rest = 0; }
  // Zu kurz für etwas Richtiges: Luft vor dem nächsten festen Termin.
  else if (rest > 0 && (rest < LEAST || (rest <= 30 && lead.length + tail.length === 0))) { middle.push(part("buffer", rest)); rest = 0; }
  if (rest > 0) {
    const count = rest <= MOST ? 1 : Math.ceil((rest + pause) / (90 + pause)), all = rest - (count - 1) * pause;
    let used = 0;
    for (let n = 0; n < count; n += 1) {
      const last = n === count - 1, wish = Math.min(90, Math.ceil((all * (count === 2 ? 0.6 : 1 / count)) / 5) * 5), long = last ? all - used : wish;
      if (n > 0) middle.push(part("pause", pause));
      middle.push(part("focus", long)); used += long;
    }
  }
  let at = from;
  return [...lead, ...middle, ...tail].map(({ kind, size: long }) => ({ kind, from: at, to: (at += long) }));
}

type Course = { start: number; end: number; fixed: readonly Span[]; blocks: readonly Span[]; /** Ein halber Tag. */ short: boolean };
/** Bis hierhin sollen die ersten Reviews durch sein: vor dem Mittag, und wenn es geht, vor dem Meeting. Ohne beides zur Halbzeit. */
function turning({ start, end, fixed }: Pick<Course, "start" | "end" | "fixed">): number {
  const at = (kind: BlockKind) => fixed.find((one) => one.kind === kind && one.from >= start + 60 && one.from < end)?.from, lunch = at("lunch"), meeting = at("meeting");
  return Math.min(lunch ?? Infinity, meeting ?? Infinity) === Infinity ? start + five((end - start) / 2) : Math.min(lunch ?? Infinity, meeting ?? Infinity);
}

/** Legt den Rest des Tages ab `at`. `kept` ist, was schon war. */
function lay(course: Omit<Course, "blocks">, at: number, kept: readonly Span[]): Span[] {
  const { start, end, short } = course, fixed = course.fixed.filter((one) => one.to > at && one.from < end).map((one) => ({ ...one, from: Math.max(one.from, at) })).sort((a, b) => a.from - b.from), half = turning(course);
  const gaps: { from: number; to: number; lead: Part[]; tail: Part[] }[] = [];
  const gap = (from: number, to: number) => { if (to > from) gaps.push({ from, to, lead: [], tail: [] }); };
  let from = at;
  for (const one of [...fixed, { kind: "close" as const, from: end, to: end }]) {
    // Ohne festen Termin in der Mitte teilt die Halbzeit den Tag.
    if (from < half - LEAST_REVIEWS && one.from > half + LEAST_REVIEWS && !fixed.some((other) => other.from === half)) { gap(from, half); gap(half, one.from); } else gap(from, one.from);
    from = Math.max(from, one.to);
  }
  if (gaps.length === 0) return fixed;

  // Was am Ende des Tages liegt
  const last = gaps.at(-1)!;
  if (last.to === end) {
    // Gemessen am ganzen Nachmittag, auch wenn schon ein Stück davon vorbei ist: So bleiben die Reviews, wo sie waren.
    const began = Math.max(start, ...course.fixed.filter((one) => one.to <= last.from).map((one) => one.to)), small = short ? 15 : Math.min(SMALL, five((end - began) * 0.18));
    last.tail.push({ kind: "small", size: small, least: 0 }, { kind: "close", size: CLOSE, least: 5 });
  }
  // Ein Vormittag, der noch nicht begonnen hat
  if (gaps[0].from === at && !kept.some(({ kind }) => kind !== "appointment" && kind !== "meeting")) gaps[0].lead.push({ kind: "start", size: short ? 10 : ARRIVE, least: 5 });

  // Die Reviews, die noch ausstehen
  const review = (long: number): Part => ({ kind: "reviews", size: short ? SHORT_REVIEWS : long, least: LEAST_REVIEWS }), had = kept.filter(({ kind, from: a, to: b }) => kind === "reviews" && b - a >= 10).length;
  const longest = (list: typeof gaps) => [...list].sort((a, b) => b.to - b.from - (a.to - a.from))[0];
  const place = (list: typeof gaps, need: number) => [...list].reverse().find((one) => one.to - one.from >= need) ?? longest(list);
  const before = place(gaps.filter((one) => one.to <= half), FIRST_REVIEWS), after = place(gaps.filter((one) => one.from >= half), SECOND_REVIEWS + CLOSE) ?? last;
  if (had === 0) { if (before && gaps.some((one) => one.from === before.to) && end - at <= FEW) before.lead.push(review(FIRST_REVIEWS)); else if (before) before.tail.unshift(review(FIRST_REVIEWS)); else after.lead.push(review(SECOND_REVIEWS)); }
  if (had < 2) after.tail.unshift(review(SECOND_REVIEWS));

  const filled = gaps.map(({ from: a, to: b, lead, tail }) => fill(a, b, lead, tail, { pause: a < half && start < half ? PAUSE.early : PAUSE.late, tired: a === at && workedUntil(kept, at) >= TIRED }));
  return [...filled.flat(), ...fixed].sort((a, b) => a.from - b.from);
}
/** So viele Minuten ging es zuletzt ohne Pause. */
function workedUntil(blocks: readonly Span[], at: number): number {
  let from = at;
  for (const one of [...blocks].reverse()) { if (one.to < from || isFixed(one) || one.kind === "pause" || one.kind === "buffer") break; from = one.from; }
  return at - from;
}

const cut = (blocks: readonly Span[], at: number): Span[] => blocks.filter(({ from }) => from < at).map((one) => ({ ...one, to: Math.min(one.to, at) }));
/** Läuft etwas Festes einfach weiter, bleibt es ein Block. */
const joined = (blocks: readonly Span[]) => blocks.reduce<Span[]>((all, one) => { const last = all.at(-1); if (last && isFixed(one) && last.kind === one.kind && last.to === one.from) all[all.length - 1] = { ...last, to: one.to }; else all.push(one); return all; }, []);
const relay = (course: Course, at: number, kept: readonly Span[]): Course => ({ ...course, blocks: joined([...kept, ...lay(course, at, kept)]) });
/** Die erste Stelle ab `from`, an der `long` Minuten am Stück nichts Festes liegt. */
function freeFrom(from: number, long: number, fixed: readonly Span[]): number {
  let at = from;
  for (const one of [...fixed].sort((a, b) => a.from - b.from)) if (one.from < at + long && one.to > at) at = one.to;
  return at;
}

/** Ein Schritt am Plan. `null`: Das geht gerade nicht, etwa weil gleich ein Meeting ist. */
function alter(course: Course, step: PlanStep): Course | null {
  const { end, fixed, blocks } = course, at = "at" in step ? toMinutes(step.at) : 0, now = blocks.find((one) => one.from <= at && one.to > at), half = turning(course);
  const had = (until: number) => cut(blocks, until).filter(({ kind, from, to }) => kind === "reviews" && to - from >= 10).length;
  /** Bis hierhin darf etwas höchstens reichen, damit die Reviews danach noch Platz haben. */
  const bound = (from: number, until: number, own: boolean) => until - (own ? 0 : (from < half && until <= half && had(from) === 0) || (until === end && had(from) < 2) ? LEAST_REVIEWS : 0) - (until === end ? 5 : 0);
  const ahead = fixed.filter((one) => one.from >= (now?.to ?? at)).sort((a, b) => a.from - b.from);
  switch (step.kind) {
    case "begin": {
      if (at >= end - 30) return null;
      const late = { ...course, start: at, fixed: fixed.filter((one) => one.to > at) };
      return relay(late, at, []);
    }
    case "appointment": {
      const from = Math.max(toMinutes(step.from), at), to = Math.min(toMinutes(step.to), end);
      if (to - from < 5) return null;
      const meets = (one: Span) => one.from < to && one.to > from, mine: Span = { kind: "appointment", from, to };
      // Was gerade läuft, hört für den Termin auf.
      const running = fixed.map((one) => (one.from < from && one.to > from && one.from <= at ? { ...one, to: from } : one)).filter((one) => one.to > one.from);
      const others = running.filter((one) => one.kind !== "lunch" && !(meets(one) && (one.kind === "meeting" || one.to <= to && one.from >= from))), lunch = running.find(({ kind }) => kind === "lunch");
      // Der Mittag rückt hinter den Termin, das Meeting findet dann ohne uns statt.
      const free = lunch && meets(lunch) && lunch.from >= at ? freeFrom(to, lunch.to - lunch.from, others) : lunch?.from ?? 0;
      // Kurz vor Feierabend ist es dafür zu spät, dann bleiben lieber die Reviews.
      const moved = lunch && (free === lunch.from || free + lunch.to - lunch.from <= end - 45) ? [{ ...lunch, from: free, to: free + lunch.to - lunch.from }] : [];
      const next = { ...course, fixed: [...others, mine, ...moved] }, begins = now && now.to <= from && now.kind !== "start" ? now.to : Math.min(at, from);
      return relay(next, begins, cut(blocks, begins));
    }
    case "longer": {
      if (!now || now.kind === "close" || now.kind === "meeting" || now.kind === "appointment") return null;
      const own = now.kind === "reviews", hard = ahead.find(({ kind }) => kind !== "lunch")?.from ?? end, lunch = ahead.find(({ kind }) => kind === "lunch"), long = lunch ? lunch.to - lunch.from : 0;
      // Zwischen Mittag und Meeting ist oft etwas Luft. So weit darf der Mittag rücken.
      const until = lunch && lunch.from < hard ? Math.max(lunch.from, hard - long) : hard, to = Math.min(now.to + step.minutes, bound(now.from, until, own));
      if (to < now.to + 5) return null;
      const shifted = fixed.map((one) => (one.kind === "lunch" && one === lunch && to + (own || had(now.from) > 0 ? 0 : LEAST_REVIEWS) > one.from ? { ...one, from: to + (own || had(now.from) > 0 ? 0 : LEAST_REVIEWS), to: to + long + (own || had(now.from) > 0 ? 0 : LEAST_REVIEWS) } : one.kind === "lunch" && now.kind === "lunch" && one.from === now.from ? { ...one, to } : one));
      return relay({ ...course, fixed: shifted }, to, [...cut(blocks, now.from), { ...now, to }]);
    }
    case "pause": {
      if (!now || isFixed(now) || now.kind === "pause") return null;
      const to = Math.min(at + step.minutes, ahead[0]?.from ?? end - 5);
      return to - at < 5 ? null : relay(course, to, [...cut(blocks, at), { kind: "pause", from: at, to }]);
    }
    case "resume": {
      if (now?.kind !== "pause") return null;
      return relay(course, at, cut(blocks, at));
    }
    case "reviews": {
      if (!now || isFixed(now) || now.kind === "reviews" || had(at) >= 2) return null;
      const limit = ahead[0]?.from ?? end - CLOSE, wish = at + (had(at) === 0 && at < half ? FIRST_REVIEWS : SECOND_REVIEWS), to = limit - wish < LEAST ? limit : wish;
      return to - at < LEAST_REVIEWS ? null : relay(course, to, [...cut(blocks, at), { kind: "reviews", from: at, to }]);
    }
    case "meeting": {
      const meeting = fixed.find(({ kind }) => kind === "meeting"); if (!meeting) return null;
      const next = fixed.filter((one) => one.from >= meeting.to).sort((a, b) => a.from - b.from)[0]?.from ?? end, to = Math.min(meeting.from + step.minutes, bound(meeting.from, next, false));
      if (to <= meeting.from) return null;
      return relay({ ...course, fixed: fixed.map((one) => (one === meeting ? { ...one, to } : one)) }, meeting.from, cut(blocks, meeting.from));
    }
    case "finish":
      return { ...course, end: at, fixed: fixed.filter((one) => one.from < at), blocks: cut(blocks, at) };
  }
}

function courseOf(times: WorkTimes, kind: DayKind): Course | null {
  const hours = hoursOf(times, kind); if (!hours) return null;
  const start = toMinutes(hours.from), end = toMinutes(hours.to), span = (name: "lunch" | "meeting"): Span[] => { const one = times[name]; if (!one) return []; const from = toMinutes(one.at); return from >= start && from + one.minutes <= end - 5 ? [{ kind: name, from, to: from + one.minutes }] : []; };
  const course: Course = { start, end, fixed: [...span("lunch"), ...span("meeting")], blocks: [], short: kind.works && kind.free !== null };
  return relay(course, start, []);
}

const toBlock = ({ kind, from, to }: Span): Block => ({ kind, from: clock(from), to: clock(to) });
/** Der Plan eines Tages, mit allem, was bisher dazwischenkam. Leer, wenn frei ist. */
export function planOf(times: WorkTimes, kind: DayKind, steps: readonly PlanStep[] = []): Block[] {
  let course = courseOf(times, kind);
  // Was heute nicht mehr passt, etwa weil die festen Zeiten sich geändert haben, fällt weg.
  for (const step of steps) if (course) course = alter(course, step) ?? course;
  return course?.blocks.filter((one) => one.to > one.from).map(toBlock) ?? [];
}
/** Ginge dieser Schritt jetzt? */
export function fits(times: WorkTimes, kind: DayKind, steps: readonly PlanStep[], step: PlanStep): boolean {
  let course = courseOf(times, kind);
  for (const one of steps) if (course) course = alter(course, one) ?? course;
  return course !== null && alter(course, step) !== null;
}

// --- Wo stehen wir gerade? -------------------------------------------------------

export type Moment = {
  phase: "vorher" | "arbeit" | "feierabend";
  /** Die Nummer des Blocks, der läuft. Vorher -1, danach so viele, wie es gibt. */ index: number;
  block: Block | null; next: Block | null;
  /** Minuten bis zum Ende des Blocks, und seit seinem Anfang. */ left: number; since: number;
};
export function momentOf(blocks: readonly Block[], time: string): Moment {
  const index = blocks.findIndex(({ from, to }) => time >= from && time < to);
  if (index >= 0) { const block = blocks[index]; return { phase: "arbeit", index, block, next: blocks[index + 1] ?? null, left: toMinutes(block.to) - toMinutes(time), since: toMinutes(time) - toMinutes(block.from) }; }
  const before = blocks.length > 0 && time < blocks[0].from;
  return { phase: before ? "vorher" : "feierabend", index: before ? -1 : blocks.length, block: null, next: before ? blocks[0] : null, left: 0, since: 0 };
}
/** So steht die Restzeit da: in Schritten von fünf Minuten, erst am Ende genau. Sonst zöge sie jede Minute den Blick an. */
export const calmLeft = (left: number): number => (left <= 10 ? left : Math.ceil(left / 5) * 5);
