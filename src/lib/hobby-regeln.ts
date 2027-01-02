import { IDEAS, type Idea } from "@/lib/hobby-ideen";
import { addDays, dayChoices, daysAgo, isDay, mondayOf, relativeDay } from "@/lib/zeit";
import type { HomeState, Remark, Reply, Slip } from "@/wohnung/vertrag";

/**
 * Der Hobbyraum, rein und auch im Browser: welches Ding im Regal für welches
 * Hobby steht, wie die Wochen zählen, und was Damon fragt oder vorschlägt.
 * Was er dabei erfährt (`Memory`), liegt auf dem Server (`hobby.ts`).
 */

/** Wofür es im Regal ein eigenes Ding gibt. Alles andere ist `sonst`: eine Kiste. */
export const KINDS = ["fussball", "spiele", "laufen", "kraft", "rad", "schwimmen", "dehnen", "tischtennis", "klettern", "brett", "musik", "handwerk", "foto", "draussen", "sonst"] as const;
export type HobbyKind = (typeof KINDS)[number];
export const isKind = (value: unknown): value is HobbyKind => KINDS.some((kind) => kind === value);

/** Das erste Treffende gewinnt, deshalb steht Tischtennis vor dem Spielen und das Brett vor der Konsole. */
const WORDS: readonly [HobbyKind, RegExp][] = [
  ["fussball", /fu(ß|ss)ball|\bkicken\b|bolzen|bundesliga/],
  ["tischtennis", /tischtennis|ping-?pong/],
  ["brett", /brettspiel|kartenspiel|\bschach|pen[- ]and[- ]paper|doppelkopf|\bskat/],
  ["spiele", /\bzocken|gaming|videospiel|\braid\b|dungeon|konsole|\bspiele?n?(abend|runde)\b/],
  ["klettern", /kletter|bouldern/],
  ["schwimmen", /schwimm/],
  ["rad", /\brad(fahren|tour|runde)|rennrad|mountainbike|spinning/],
  ["laufen", /\blaufen\b(?! lassen)|jogg|lauftreff|laufrunde|lauftraining/],
  ["dehnen", /\bdehn|yoga|pilates|mobility/],
  ["kraft", /\bkraft|fitness|workout|\bgym\b|hanteln?/],
  ["musik", /gitarre|klavier|ukulele|schlagzeug|\bbeats?\b|\bmusik|\bsingen\b|\bchor\b/],
  ["foto", /fotograf/],
  ["handwerk", /\bbasteln|löten|schnitz|modellbau|\bnähen|häkeln|stricken|druck|bemalen|\bzeichnen\b|töpfern/],
  ["draussen", /wandern|geocach|discgolf|\bangeln\b|paddeln|\bcamp(en|ing)\b/],
];
/** Im Zweifel `sonst`: Aus „Training“ allein wird kein bestimmter Sport. */
export const kindOf = (title: string): HobbyKind => WORDS.find(([, pattern]) => pattern.test(title.toLowerCase()))?.[0] ?? "sonst";

/** Die Sportarten, so wie Damon sie nennt. Die ersten vier bietet er gleich an. */
const SPORTS: Partial<Record<HobbyKind, string>> = { laufen: "Laufen", kraft: "Krafttraining", fussball: "Fußball", rad: "Radfahren", schwimmen: "Schwimmen", dehnen: "Dehnen", tischtennis: "Tischtennis", klettern: "Klettern", sonst: "Sport" };
export const isSport = (kind: HobbyKind): boolean => kind !== "sonst" && Object.hasOwn(SPORTS, kind);
export const sportName = (kind: HobbyKind): string | null => SPORTS[kind] ?? null;

// --- Das Regal ---------------------------------------------------------------

/** Die Fächer, in denen wechselt, was darin steht. Spiele, Ball und die Kiste für später haben feste; `frei` gehört der Idee. */
export type Slot = "oben" | "daneben" | "mitte" | "unten" | "frei";
/** Was in so einem Fach stehen kann: das Ding eines Hobbys, oder etwas Ruhiges, solange es keines gibt. */
export type Thing = Exclude<HobbyKind, "fussball" | "spiele"> | "pflanze" | "buecher" | "kopfhoerer" | "korb";
export type Shelf = Partial<Record<Slot, Thing>>;
/** So steht das Regal da, wenn man noch von keinem Hobby weiss. */
export const PLAIN: Shelf = { daneben: "pflanze", mitte: "buecher", unten: "korb" };

const FAVOURITE: Partial<Record<HobbyKind, Slot>> = { laufen: "oben", kraft: "unten", brett: "mitte" };
/** Jedes Hobby bekommt ein Fach, das beste zuerst. Ball und Spiele stehen ohnehin da. Das Sportfach bleibt leer, bis klar ist, ob es einen gibt. */
export function shelfOf(kinds: readonly HobbyKind[], known: boolean, idea: Thing | null): Shelf {
  const shelf: Shelf = {}, slots: Slot[] = ["oben", "daneben", "mitte", "unten"];
  const put = (slot: Slot | undefined, kind: Thing) => { if (slot && !shelf[slot]) { shelf[slot] = kind; return true; } return false; };
  const wanted = [...new Set(kinds)].filter((kind): kind is Exclude<HobbyKind, "fussball" | "spiele"> => kind !== "fussball" && kind !== "spiele");
  // Erst die mit einem Lieblingsfach, dann die anderen; Sport am liebsten oben.
  for (const kind of wanted.filter((kind) => !put(FAVOURITE[kind], kind))) put((isSport(kind) ? slots : [...slots.slice(1), slots[0]]).find((slot) => !shelf[slot]), kind);
  return { ...(known && { oben: "kopfhoerer" }), ...PLAIN, ...shelf, ...(idea && { frei: idea }) };
}

// --- Was er weiss ------------------------------------------------------------

/** Ein Hobby ohne feste Tage. */
export type Own = { /** Die Sportart oder die Anregung, aus der es wurde. */ id: string; kind: HobbyKind; title: string; /** So oft in der Woche; 0 heisst mal so, mal so. */ weekly: number; since: string };
/** `ja`: steht im Plan. Danach sagt man, wie es war: `gern`, `okay`, `nichts` oder `verpasst`. */
export type IdeaWord = "ja" | "spaeter" | "nein" | "gern" | "okay" | "nichts" | "verpasst";
export type IdeaNote = { was: IdeaWord; day: string; /** Die Aufgabe dazu. */ task?: string };
export type Memory = { own: readonly Own[]; /** Auf die Frage nach dem Sport: Es gibt keinen, oder frag später. `null`: noch keine Antwort. */ sport: { was: "keiner" | "spaeter"; day: string } | null; ideas: Readonly<Record<string, IdeaNote>> };
export const NOTHING_KNOWN: Memory = { own: [], sport: null, ideas: {} };

const IDEA_WORDS: readonly IdeaWord[] = ["ja", "spaeter", "nein", "gern", "okay", "nichts", "verpasst"];
export const MOST_WEEKLY = 7, MOST_OWN = 8;
const isText = (value: unknown, most: number): value is string => typeof value === "string" && value !== "" && value.length <= most;
const dayIn = (value: unknown): value is string => typeof value === "string" && isDay(value);
export const isWeekly = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MOST_WEEKLY;
export const ideaById = (id: unknown): Idea | null => IDEAS.find((idea) => idea.id === id) ?? null;

function parseOwn(value: unknown): Own | null {
  const { id, kind, title, weekly, since } = (value ?? {}) as Record<string, unknown>;
  return isText(id, 40) && isKind(kind) && isText(title, 120) && isWeekly(weekly) && dayIn(since) ? { id, kind, title, weekly, since } : null;
}
export function parseNote(value: unknown): IdeaNote | null {
  const { was, day, task } = (value ?? {}) as Record<string, unknown>, word = IDEA_WORDS.find((one) => one === was);
  return word && dayIn(day) ? { was: word, day, ...(isText(task, 100) && { task }) } : null;
}
function parseSport(value: unknown): Memory["sport"] {
  const { was, day } = (value ?? {}) as Record<string, unknown>;
  return (was === "keiner" || was === "spaeter") && dayIn(day) ? { was, day } : null;
}
const parseAll = (own: unknown): Own[] => (Array.isArray(own) ? own : []).flatMap((one) => parseOwn(one) ?? []).filter(({ id }, n, all) => all.findIndex((other) => other.id === id) === n).slice(0, MOST_OWN);
/** Unlesbares fällt weg, statt das Zimmer zu verhindern. */
export function parseMemory(json: string | null): Memory {
  try {
    const { own, sport, ideas } = (JSON.parse(json ?? "null") ?? {}) as Record<string, unknown>;
    const notes = Object.entries(typeof ideas === "object" && ideas !== null ? ideas : {}).flatMap(([id, one]) => { const note = ideaById(id) && parseNote(one); return note ? [[id, note] as const] : []; });
    return { own: parseAll(own), sport: parseSport(sport), ideas: Object.fromEntries(notes) };
  } catch {
    return NOTHING_KNOWN;
  }
}

/** Wie es sich zurücknehmen lässt: die Hobbys und die Antwort zum Sport von vorher, oder was vorher zu einer Anregung galt. `task` ist die Aufgabe, die dabei entstand. */
export type HobbyUndo = { was: "hobby"; before?: Pick<Memory, "own" | "sport">; idea?: { id: string; note: IdeaNote | null }; task?: string };
export function parseHobbyUndo(value: object): HobbyUndo | null {
  const { before, idea, task } = value as Record<string, unknown>, { own, sport } = (before ?? {}) as Record<string, unknown>, { id, note } = (idea ?? {}) as Record<string, unknown>;
  const found = ideaById(id), undo: HobbyUndo = { was: "hobby", ...(Array.isArray(own) && { before: { own: parseAll(own), sport: parseSport(sport) } }), ...(found && { idea: { id: found.id, note: parseNote(note) } }), ...(isText(task, 100) && { task }) };
  return Object.keys(undo).length > 1 ? undo : null;
}

// --- Was man antworten kann --------------------------------------------------

export type Verdict = "gern" | "okay" | "nichts" | "verpasst";
const VERDICTS: readonly Verdict[] = ["gern", "okay", "nichts", "verpasst"];
/** Fehlt etwas, fragt er danach: welcher Sport, wie oft, an welchem Tag. */
export type HobbyStep =
  | { kind: "sport"; of?: HobbyKind; weekly?: number }
  | { kind: "nosport"; later: boolean }
  | { kind: "try"; id: string; day?: string }
  | { kind: "pass"; id: string; later: boolean }
  | { kind: "verdict"; id: string; word: Verdict; weekly?: number };

export function parseHobbyStep(value: unknown): HobbyStep | null {
  const { kind, of, weekly, later, id, day, word } = (value ?? {}) as Record<string, unknown>, idea = ideaById(id), often = weekly === undefined ? {} : isWeekly(weekly) ? { weekly } : null;
  switch (kind) {
    case "sport": return often && (of === undefined ? { kind } : isKind(of) && sportName(of) ? { kind, of, ...often } : null);
    case "nosport": return typeof later === "boolean" ? { kind, later } : null;
    case "try": return idea && (day === undefined ? { kind, id: idea.id } : dayIn(day) ? { kind, id: idea.id, day } : null);
    case "pass": return idea && typeof later === "boolean" ? { kind, id: idea.id, later } : null;
    case "verdict": { const said = VERDICTS.find((one) => one === word); return idea && said && often ? { kind, id: idea.id, word: said, ...often } : null; }
    default: return null;
  }
}
const answer = (label: string, step: HobbyStep): Reply => ({ label, call: { do: "hobby", step } });

// --- Wochen ------------------------------------------------------------------

export type Week = { monday: string; done: number; due: number };
type Day = { day: string; done: number; due: number };
/** Was geschafft wurde: eine erledigte Aufgabe aus den Hobbys. */
export type Feat = { title: string; day: string };
/** Gehört das zu diesem Hobby? Beim Sport zählt die Art, „Laufen mit Tim“ ist auch Laufen. */
export const belongs = ({ kind, title }: Pick<Own, "kind" | "title">, other: string): boolean => other.toLowerCase().includes(title.toLowerCase()) || (isSport(kind) && kindOf(other) === kind);

/**
 * Jede Woche mit dem, was man sich vorgenommen hatte. `days` sind die Routinen Tag für Tag, `now` dieselben für die
 * ganze laufende Woche. Die Woche, in der ein Hobby dazukam, zählt nur, wenn es gleich geklappt hat.
 */
export function weeksOf({ days, now, own, feats, today }: { days: readonly Day[]; now: { done: number; due: number }; own: readonly Own[]; feats: readonly Feat[]; today: string }): Week[] {
  const weeks = new Map<string, Week>(), here = mondayOf(today);
  const add = (monday: string, done: number, due: number) => { const week = weeks.get(monday); weeks.set(monday, { monday, done: (week?.done ?? 0) + done, due: (week?.due ?? 0) + due }); };
  for (const { day, done, due } of days) if (mondayOf(day) < here) add(mondayOf(day), done, due);
  add(here, now.done, now.due);
  for (const one of own) {
    const first = mondayOf(one.since), dates = feats.filter(({ title }) => belongs(one, title)).map(({ day }) => day);
    for (let monday = first; monday <= here; monday = addDays(monday, 7)) {
      const done = new Set(dates.filter((day) => mondayOf(day) === monday)).size, goal = one.weekly || Math.min(1, done);
      if (monday !== first || monday === here || done * 2 >= goal) add(monday, Math.min(done, goal), goal);
    }
  }
  return [...weeks.values()].filter(({ due }) => due > 0).sort((a, b) => a.monday.localeCompare(b.monday));
}
/**
 * Wochen in Folge. Eine zählt, wenn mindestens die Hälfte geschafft ist; Wochen ohne Vorhaben sind neutral. Fällt eine aus,
 * wartet die Serie (`waits`), zwei hintereinander beenden sie. Die laufende Woche kann nichts kaputt machen.
 */
export function weeksInRow(weeks: readonly Week[], today: string): { weeks: number; waits: boolean } {
  const here = mondayOf(today);
  let count = 0, missed = 0, waits = false;
  for (const { monday, done, due } of [...weeks].reverse()) {
    if (due > 0 && done * 2 >= due) { count += 1; missed = 0; continue; }
    if (monday >= here) continue;
    missed += 1;
    if (missed > 1) break;
    if (count === 0) waits = true;
  }
  return { weeks: count, waits: waits && count > 0 };
}
const GRID_DAYS = 35;
/** Die Serie, dazu die letzten fünf Wochen Tag für Tag. */
export function streakOf(input: Parameters<typeof weeksOf>[0]): HomeState["streak"] {
  const { days, own, feats, today } = input, share = new Map(days.map(({ day, done, due }) => [day, { done, due }]));
  for (const { title, day } of feats) if (own.some((one) => belongs(one, title))) { const there = share.get(day); share.set(day, { done: (there?.done ?? 0) + 1, due: (there?.due ?? 0) + 1 }); }
  const start = addDays(mondayOf(today), 7 - GRID_DAYS), shown = Array.from({ length: GRID_DAYS }, (_, index) => share.get(addDays(start, index)) ?? null);
  const sum = (key: "done" | "due") => shown.reduce((total, one) => total + (one?.[key] ?? 0), 0);
  return { ...weeksInRow(weeksOf(input), today), done: sum("done"), due: sum("due"), grid: shown.map((one) => one && one.done / one.due) };
}
export const inWeeks = (weeks: number): string => (weeks === 1 ? "1 Woche" : `${weeks} Wochen`);

// --- Die Frage nach dem Sport ------------------------------------------------

/** So lange ruht, was man auf später gelegt hat. */
export const REST_DAYS = 28;
/** Kennt er schon einen Sport, oder die Antwort „keinen“? */
export const knowsSport = ({ own, sport }: Memory, kinds: readonly HobbyKind[]): boolean => sport?.was === "keiner" || own.some(({ kind, id }) => isSport(kind) || id === "sonst") || kinds.some(isSport);
const restsSport = ({ sport }: Memory, today: string) => sport?.was === "spaeter" && daysAgo(sport.day, today) < REST_DAYS;
const sportReplies = (kinds: readonly HobbyKind[]) => kinds.map((of) => answer(of === "sonst" ? "Etwas anderes" : SPORTS[of]!, { kind: "sport", of }));
export const SPORT_QUESTION: Remark = {
  key: "sport", label: "Sport", text: "Machst du eigentlich Sport? Dann bekommt er hier ein Fach.",
  replies: [...sportReplies(["laufen", "kraft", "fussball", "rad"]), answer("Anderer Sport", { kind: "sport" }), answer("Gerade keinen", { kind: "nosport", later: false })],
};
export const otherSports = (): { text: string; replies: Reply[] } => ({ text: "Welcher denn?", replies: [...sportReplies(["schwimmen", "dehnen", "tischtennis", "klettern", "sonst"]), answer("Frag später", { kind: "nosport", later: true })] });
const OFTEN: readonly [label: string, weekly: number][] = [["Einmal die Woche", 1], ["Zweimal", 2], ["Dreimal", 3], ["Mal so, mal so", 0]];
export const howOften = (title: string, step: (weekly: number) => HobbyStep): { text: string; replies: Reply[] } => ({ text: `${title}, gut. Wie oft nimmst du es dir vor?`, replies: OFTEN.map(([label, weekly]) => answer(label, step(weekly))) });

// --- Anregungen --------------------------------------------------------------

/** Nach so viel Offenem heute bringt er keine Idee mehr an. */
export const FULL_DAY = 5;
/** So lange fragt er noch, wie es war. */
const ASK_DAYS = 14, AGAIN_DAYS = 180;
/** Darf sie wieder kommen? „Nichts für mich“ und „War nichts“ nie. */
function rests({ was, day }: IdeaNote, today: string): boolean {
  const ago = daysAgo(day, today);
  return was === "nein" || was === "nichts" || was === "gern" || ago < (was === "okay" ? AGAIN_DAYS : REST_DAYS);
}
const inSeason = ({ months }: Idea, today: string) => { const month = Number(today.slice(5, 7)); return !months || (month >= months[0] && month <= months[1]); };
/** Die Anregung dieser Woche. Sie steht fest, bis man antwortet; danach ist bis Montag Ruhe. Solange noch eine im Plan steht, kommt keine neue. */
export function ideaFor({ ideas, own }: Memory, kinds: readonly HobbyKind[], today: string, planned = false): Idea | null {
  const monday = mondayOf(today);
  if (planned || Object.values(ideas).some(({ day }) => day >= monday)) return null;
  const has = (kind: HobbyKind) => isSport(kind) && (kinds.includes(kind) || own.some((one) => one.kind === kind));
  const pool = IDEAS.filter((idea) => inSeason(idea, today) && !has(idea.kind) && !(ideas[idea.id] && rests(ideas[idea.id], today)));
  return pool.length > 0 ? pool[Math.floor(daysAgo("2024-01-01", monday) / 7) % pool.length] : null;
}
export const ideaRemark = ({ id, title, step, long, cost, with: company }: Idea): Remark => ({
  key: `idee:${id}`, label: "Mal was Neues", text: `Mal was Neues? ${title}: ${step} ${long}, ${cost}, ${company}.`,
  replies: [answer("Probier ich", { kind: "try", id }), answer("Später mal", { kind: "pass", id, later: true }), answer("Nichts für mich", { kind: "pass", id, later: false })],
});
/** An welchem Tag? */
export const whenToTry = ({ id, title }: Idea, today: string): { text: string; replies: Reply[] } => ({ text: `${title}, gern. An welchem Tag?`, replies: [...dayChoices(today).map(({ label, day }) => answer(label, { kind: "try", id, day })), { label: "Doch nicht", close: true }] });

/** Wie steht es um das, was man ausprobieren wollte? `task` ist die Aufgabe dazu, `null`, wenn sie gestrichen wurde. */
export type Trial = "geplant" | "fragen" | "vorbei";
export function trialOf({ was, day }: IdeaNote, task: { day: string | null; doneDay: string | null } | null, today: string): Trial {
  if (was !== "ja" || !task) return "vorbei";
  const due = task.doneDay ?? task.day;
  if (due === null) return daysAgo(day, today) < REST_DAYS ? "geplant" : "vorbei";
  if (task.doneDay === null && due >= today) return "geplant";
  return daysAgo(due, today) <= ASK_DAYS ? "fragen" : "vorbei";
}
export const verdictRemark = ({ id, title }: Idea, done: boolean): Remark => ({
  key: `war:${id}`, label: "Wie war’s?", text: done ? `${title}: Wie war’s?` : `${title} war dran. Wie war’s?`,
  replies: [answer("Gern öfter", { kind: "verdict", id, word: "gern" }), answer("War okay", { kind: "verdict", id, word: "okay" }), answer("War nichts", { kind: "verdict", id, word: "nichts" }), answer("Nicht dazu gekommen", { kind: "verdict", id, word: "verpasst" })],
});

/** Was er von sich aus fragt, das Wichtigste zuerst: wie es war, dann der Sport, dann die Idee. */
export function askOf({ memory, kinds, verdict, idea, today, open, closed }: { memory: Memory; kinds: readonly HobbyKind[]; verdict: Remark | null; idea: Idea | null; today: string; open: number; closed: boolean }): Remark | null {
  if (closed) return null;
  if (verdict) return verdict;
  if (!knowsSport(memory, kinds) && !restsSport(memory, today)) return SPORT_QUESTION;
  return idea && open < FULL_DAY ? ideaRemark(idea) : null;
}

/** Was er sagt, wenn man auf das helle Fach tippt. Die Antworten ergänzt die Wohnung, wenn keine dabei sind. */
export function shelfRemark({ verdict, idea, planned }: { verdict: Remark | null; idea: Idea | null; planned: { title: string; day: string | null } | null }, today: string): Remark {
  if (verdict) return verdict;
  if (idea) return ideaRemark(idea);
  const text = planned ? `${planned.title} steht ${planned.day ? `für ${relativeDay(planned.day, today).replace(/^(Heute|Morgen)$/, (word) => word.toLowerCase())} ` : ""}im Plan.` : "Hier ist noch ein Fach frei. Nächste Woche bringe ich dir eine Idee mit. Oder fällt dir selbst etwas ein?";
  return { key: "fach", label: "Freies Fach", text, replies: [] };
}

// --- Termine -----------------------------------------------------------------

/** Der nächste Spieleabend, am Rechner oder am Brett. Nur der Termin. */
export const nextEvening = (slips: readonly Slip[], today: string): Slip | null =>
  slips.filter(({ title, day, done, routine }) => !done && !routine && day !== null && day >= today && ["spiele", "brett"].includes(kindOf(title)))
    .sort((a, b) => a.day!.localeCompare(b.day!) || (a.time ?? "99").localeCompare(b.time ?? "99"))[0] ?? null;
