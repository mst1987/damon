import { nowLocal } from "@/lib/zeit";

/**
 * Die Bundesliga, wie OpenLigaDB sie liefert: lesen, prüfen, ordnen. Rein und
 * ohne Netz; geholt wird in `fussball.ts`. Die Tabelle rechnen wir aus den
 * Spielen selbst, dann stimmt sie auch, während gespielt wird. Zwischenstände
 * tragen dort Freiwillige ein: Eine Spielminute gibt es nicht, und ein Tor kommt
 * manchmal ein paar Minuten später.
 */

export type Club = { id: number; /** Der volle Name. */ name: string; /** Der Name, unter dem ihn alle kennen. */ short: string };
export type Score = { home: number; away: number };
export type Goal = Score & { minute: number | null; scorer: string; side: "home" | "away"; kind: "" | "Elfmeter" | "Eigentor" };
/** Ein Spiel, wie es auf dem Server liegt. `kickoff` ist ein Zeitpunkt in Millisekunden. */
export type Fixture = { id: number; round: number; kickoff: number; home: Club; away: Club; finished: boolean; score: Score | null; half: Score | null; goals: readonly Goal[] };

/** Steht an, beginnt gleich, läuft, ist vorbei; `missing`: müsste vorbei sein, aber niemand hat ein Ergebnis eingetragen. */
export type MatchState = "planned" | "soon" | "live" | "over" | "missing";

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
/** Ab so viel Zeit vor dem Anpfiff heisst es „gleich“. */
const SOON = 30 * MINUTE;
/** Zweimal 45 Minuten, die Pause und reichlich Nachspielzeit. */
const LENGTH = 135 * MINUTE;
/** So lange warten wir danach noch auf den Haken „beendet“. */
const GRACE = 4 * HOUR;
/** So lange bleibt ein Spieltag nach seinem letzten Anpfiff stehen, bevor der nächste kommt. */
const ECHO = 36 * HOUR;

// --- Lesen -------------------------------------------------------------------

type Loose = Record<string, unknown>;
const loose = (value: unknown): Loose => (typeof value === "object" && value !== null ? (value as Loose) : {});
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const whole = (value: unknown, max: number): number | null => (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max ? value : null);
const words = (value: unknown, max = 60): string => (typeof value === "string" ? value.replace(/[\p{Cc}\p{Zs}]+/gu, " ").trim().slice(0, max) : "");

/** Wo das Kürzel der Quelle niemand sagen würde. */
const KNOWN_AS: Record<number, string> = { 9: "Schalke" };
/** Wie ein Verein in Meldungen sonst noch heisst. */
const ALSO: Record<number, readonly string[]> = { 7: ["BVB"], 87: ["Mönchengladbach"], 134: ["Werder"], 9: ["S04"] };
export const namesOf = ({ id, name, short }: Club): string[] => [...new Set([short, name, ...(ALSO[id] ?? [])])];

function clubOf(raw: unknown): Club | null {
  const { teamId, teamName, shortName } = loose(raw), id = whole(teamId, 1e7), name = words(teamName);
  return id && name ? { id, name, short: KNOWN_AS[id] ?? (words(shortName, 24) || name) } : null;
}

function scoreOf(raw: unknown, first: string, second: string): Score | null {
  const from = loose(raw), home = whole(from[first], 99), away = whole(from[second], 99);
  return home === null || away === null ? null : { home, away };
}
const total = (score: Score | null) => (score ? score.home + score.away : -1);

/** Die Tore der Reihe nach. Wem eines gehört, sagt der Spielstand; das stimmt auch bei Eigentoren. */
function goalsOf(raw: unknown): Goal[] {
  const entries = list(raw).slice(0, 30).flatMap((entry) => {
    const score = scoreOf(entry, "scoreTeam1", "scoreTeam2"), { matchMinute, goalGetterName, isPenalty, isOwnGoal } = loose(entry);
    return score && total(score) > 0 ? [{ ...score, minute: whole(matchMinute, 130), scorer: words(goalGetterName), kind: isOwnGoal === true ? ("Eigentor" as const) : isPenalty === true ? ("Elfmeter" as const) : ("" as const) }] : [];
  });
  let before: Score = { home: 0, away: 0 };
  return entries
    .sort((a, b) => total(a) - total(b))
    .map((goal) => {
      const side = goal.home > before.home ? "home" : "away";
      before = goal;
      return { ...goal, side };
    });
}

/** Was unvollständig ist, fällt weg. Wappen nehmen wir nicht: Sie gehören den Vereinen und liegen auf fremden Servern. */
export function parseMatches(raw: unknown): Fixture[] {
  return list(raw).slice(0, 400).flatMap((entry): Fixture[] => {
    const from = loose(entry), id = whole(from.matchID, 1e9), round = whole(loose(from.group).groupOrderID, 60);
    const home = clubOf(from.team1), away = clubOf(from.team2), kickoff = Date.parse(words(from.matchDateTimeUTC));
    if (!id || !round || !home || !away || home.id === away.id || Number.isNaN(kickoff)) return [];
    const goals = goalsOf(from.goals), results = list(from.matchResults).map(loose), finished = from.matchIsFinished === true;
    const result = (type: number) => scoreOf(results.find(({ resultTypeID }) => resultTypeID === type), "pointsTeam1", "pointsTeam2");
    const end = result(2), half = result(1);
    // Nach dem Abpfiff gilt das Endergebnis. Vorher ist mal die Torliste weiter, mal das Ergebnis.
    const last = goals.at(-1), score = finished && end ? end : [end, half, last ? { home: last.home, away: last.away } : null].reduce((best, one) => (total(one) > total(best) ? one : best), null);
    return [{ id, round, kickoff, home, away, finished: finished && score !== null, score, half, goals }];
  });
}

/** Neue Spiele ersetzen die alten mit derselben Nummer. */
export const mergeMatches = (old: readonly Fixture[], fresh: readonly Fixture[]): Fixture[] => [...new Map([...old, ...fresh].map((match) => [match.id, match])).values()];

// --- Wann ist was ------------------------------------------------------------

/** Die Saison heisst nach dem Jahr, in dem sie beginnt. Im Juli wechselt sie. */
export const seasonOf = (day: string): number => Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < 7 ? 1 : 0);
export const seasonLabel = (season: number) => `${season}/${String((season + 1) % 100).padStart(2, "0")}`;

export function stateOf({ kickoff, finished }: Fixture, now: number): MatchState {
  if (finished) return "over";
  if (now < kickoff) return kickoff - now <= SOON ? "soon" : "planned";
  return now - kickoff < LENGTH ? "live" : "missing";
}
const isOn = (match: Fixture, now: number) => stateOf(match, now) === "live";

/** Der Spieltag, um den es gerade geht: der laufende, sonst bis übermorgen der letzte, sonst der nächste. */
export function roundAt(matches: readonly Fixture[], now: number): number | null {
  const on = matches.find((match) => isOn(match, now));
  if (on) return on.round;
  const by = (way: 1 | -1) => (a: Fixture, b: Fixture) => way * (a.kickoff - b.kickoff);
  const next = matches.filter(({ kickoff, finished }) => !finished && kickoff > now).sort(by(1))[0];
  const last = matches.filter(({ kickoff }) => kickoff <= now).sort(by(-1))[0];
  // Ist es gleich so weit, gilt schon der nächste.
  if (last && (!next || (now - last.kickoff < ECHO && stateOf(next, now) !== "soon"))) return last.round;
  return next?.round ?? null;
}

/** Noch nicht genau angesetzt: Dann stehen alle Spiele eines fernen Spieltags zur selben Zeit da. An den letzten beiden ist das echt. */
export function isOpenDate(match: Fixture, matches: readonly Fixture[], now: number): boolean {
  const same = matches.filter(({ round }) => round === match.round), rounds = Math.max(...matches.map(({ round }) => round));
  return match.kickoff - now > 21 * DAY && match.round < rounds - 1 && same.length > 2 && same.every(({ kickoff }) => kickoff === match.kickoff);
}

/** Wie lange das Geholte gilt. Solange gespielt wird, eine Minute; sonst bis kurz vor dem nächsten Anpfiff, höchstens einen halben Tag. */
export function freshFor(matches: readonly Fixture[], now: number): number {
  if (matches.some((match) => isOn(match, now))) return MINUTE;
  if (matches.some((match) => stateOf(match, now) === "missing" && now - match.kickoff < GRACE)) return 5 * MINUTE;
  const until = Math.min(...matches.filter(({ kickoff, finished }) => !finished && kickoff > now).map(({ kickoff }) => kickoff - now));
  if (until <= SOON) return Math.max(MINUTE, Math.min(5 * MINUTE, until));
  return Math.min(12 * HOUR, Math.max(5 * MINUTE, until - SOON));
}

/** Nach einem Fehler warten wir jedes Mal doppelt so lange, höchstens eine Stunde. */
export const retryAfter = (fails: number) => Math.min(60, 2 ** Math.max(0, fails - 1)) * MINUTE;

// --- Tabelle -----------------------------------------------------------------

export type Zone = "champions" | "europe" | "playoff" | "down" | null;
export type Row = Score & {
  rank: number; club: Club; played: number; won: number; drawn: number; lost: number; points: number;
  zone: Zone;
  /** Die letzten fünf, das jüngste zuletzt: Sieg, Unentschieden, Niederlage. */
  form: string;
  /** Spielt gerade. */
  live: boolean;
  /** So viele Plätze hat er durch die laufenden Spiele gewonnen (oder verloren). */
  moved: number;
};

/** Wohin ein Platz führt. Fünf und sechs hängen auch am Pokalsieger, deshalb steht dort nur „Europa“. */
export const zoneOf = (rank: number): Zone => (rank <= 4 ? "champions" : rank <= 6 ? "europe" : rank === 16 ? "playoff" : rank > 16 ? "down" : null);

type Sum = Omit<Row, "rank" | "zone" | "moved">;
function standings(matches: readonly Fixture[], counts: (match: Fixture) => boolean, now: number): (Sum & { rank: number })[] {
  const sums = new Map<number, Sum>();
  const of = (club: Club) => { if (!sums.has(club.id)) sums.set(club.id, { club, played: 0, won: 0, drawn: 0, lost: 0, home: 0, away: 0, points: 0, form: "", live: false }); return sums.get(club.id)!; };
  for (const match of [...matches].sort((a, b) => a.kickoff - b.kickoff)) {
    const sides = [[of(match.home), 1], [of(match.away), -1]] as const;
    if (!counts(match)) continue;
    const { home, away } = match.score ?? { home: 0, away: 0 };
    for (const [sum, way] of sides) {
      const [own, other] = way > 0 ? [home, away] : [away, home], won = own > other, drawn = own === other;
      sum.played += 1; sum.home += own; sum.away += other; sum.points += won ? 3 : drawn ? 1 : 0;
      sum.won += won ? 1 : 0; sum.drawn += drawn ? 1 : 0; sum.lost += won || drawn ? 0 : 1;
      sum.form = (sum.form + (won ? "S" : drawn ? "U" : "N")).slice(-5); sum.live ||= isOn(match, now);
    }
  }
  const better = (a: Sum, b: Sum) => b.points - a.points || b.home - b.away - (a.home - a.away) || b.home - a.home;
  const sorted = [...sums.values()].sort((a, b) => better(a, b) || a.club.short.localeCompare(b.club.short, "de"));
  // Wer in Punkten, Differenz und Toren gleich ist, teilt sich den Platz. Den direkten Vergleich braucht es erst am Saisonende.
  let rank = 0;
  return sorted.map((sum, index) => ({ ...sum, rank: index > 0 && better(sorted[index - 1], sum) === 0 ? rank : (rank = index + 1) }));
}

/** Die Tabelle, als wären die laufenden Spiele jetzt zu Ende. `home` und `away` sind hier eigene Tore und Gegentore. */
export function tableOf(matches: readonly Fixture[], now: number): Row[] {
  const done = new Map(standings(matches, ({ finished }) => finished, now).map(({ club, rank }) => [club.id, rank]));
  return standings(matches, (match) => match.finished || isOn(match, now), now).map((row) => ({ ...row, zone: zoneOf(row.rank), moved: row.live ? (done.get(row.club.id) ?? row.rank) - row.rank : 0 }));
}

// --- Für die Zeitung ----------------------------------------------------------

/** Ein Spiel, wie es in der Zeitung steht: Tag und Uhrzeit als Text in Ortszeit. */
export type Match = Omit<Fixture, "kickoff" | "finished"> & { day: string; time: string; /** Noch nicht genau angesetzt. */ open: boolean; state: MatchState };
export type Football = {
  season: string;
  round: number;
  matches: readonly Match[];
  table: readonly Row[];
  /** Das nächste Spiel jedes Vereins, nach seiner Nummer. */
  next: Readonly<Record<number, Match>>;
  live: boolean;
  /** Von wann der Stand ist, und ob er für ein laufendes Spiel zu alt ist. */
  at: string;
  late: boolean;
  /** Nach so vielen Sekunden lohnt es sich, wieder zu fragen. */
  again: number;
};

export function footballAt(matches: readonly Fixture[], season: number, loaded: number, now: number): Football | null {
  const round = roundAt(matches, now);
  if (round === null) return null;
  const show = (one: Fixture): Match => {
    const { id, home, away, half, goals } = one, state = stateOf(one, now);
    // Solange niemand etwas einträgt, steht es null zu null.
    return { id, round: one.round, home, away, score: one.score ?? (state === "live" ? { home: 0, away: 0 } : null), half, goals, ...nowLocal(new Date(one.kickoff)), open: isOpenDate(one, matches, now), state };
  };
  const ordered = [...matches].sort((a, b) => a.kickoff - b.kickoff || a.id - b.id), next: Record<number, Match> = {};
  for (const match of ordered) if (!match.finished && match.kickoff > now) for (const { id } of [match.home, match.away]) next[id] ??= show(match);
  const live = matches.some((match) => isOn(match, now));
  return {
    season: seasonLabel(season), round, matches: ordered.filter((match) => match.round === round).map(show), table: tableOf(matches, now), next, live,
    at: nowLocal(new Date(loaded)).time, late: live && now - loaded > 5 * MINUTE, again: Math.round(Math.max(MINUTE, Math.min(HOUR, freshFor(matches, now))) / 1000),
  };
}

/** Der Lieblingsverein zuerst, sonst bleibt die Reihenfolge. */
export const favouriteFirst = (matches: readonly Match[], club: number | null): Match[] => {
  const own = ({ home, away }: Match) => home.id === club || away.id === club;
  return [...matches.filter(own), ...matches.filter((match) => !own(match))];
};

/** In der Bundesliga gibt es keine Verlängerung: Was über 90 ist, war Nachspielzeit. */
export const minuteLabel = (minute: number | null) => (minute === null ? "" : minute > 90 ? `90.+${minute - 90}` : `${minute}.`);

// --- Ein Tor -----------------------------------------------------------------

/** Tore des Vereins, die seit dem letzten Blick dazugekommen sind, in Spielen, die noch laufen. Beim allerersten Blick ist nichts neu. */
export function newGoals(before: Football | null, after: Football, club: number | null): { match: Match; goal: Goal }[] {
  if (!before || club === null) return [];
  const old = new Map(before.matches.map((match) => [match.id, match]));
  return after.matches.flatMap((match) => {
    const was = old.get(match.id), side = match.home.id === club ? "home" : match.away.id === club ? "away" : null;
    if (!was || !side || match.state !== "live" || (match.score?.[side] ?? 0) <= (was.score?.[side] ?? 0)) return [];
    return match.goals.filter((goal) => goal.side === side && goal[side] > (was.score?.[side] ?? 0)).slice(-1).map((goal) => ({ match, goal }));
  });
}

/** Damons Satz dazu. */
export const goalLine = ({ home, away }: Match, { minute, scorer, kind, home: h, away: a }: Goal): string =>
  [`Tor! ${home.short} gegen ${away.short} steht jetzt ${h}:${a}.`, scorer && `${scorer}${minute === null ? "" : `, ${minuteLabel(minute)} Minute`}${kind && ` (${kind})`}.`].filter(Boolean).join(" ");
