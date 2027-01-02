import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadFootball } from "@/lib/fussball";
import { favouriteFirst, footballAt, freshFor, goalLine, isOpenDate, mergeMatches, minuteLabel, namesOf, newGoals, parseMatches, retryAfter, roundAt, seasonLabel, seasonOf, stateOf, tableOf, zoneOf, type Fixture, type Football } from "@/lib/fussball-regeln";

/** Echte Antworten von OpenLigaDB (ODbL 1.0) vom 1. Januar 2027, Saison und Tabelle auf die benutzten Felder gekürzt. */
const answer = (name: string) => JSON.parse(readFileSync(new URL(`../test/fussball/${name}.json`, import.meta.url), "utf8")) as never;
type Raw = { matchID: number; matchDateTimeUTC: string; matchIsFinished: boolean; matchResults: unknown[]; goals: { matchMinute: number | null; scoreTeam1: number; scoreTeam2: number }[] };
const SEASON = answer("saison-2026") as Raw[], all = parseMatches(SEASON);
const KOELN = 65, BAYERN = 40, at = (time: string) => Date.parse(time), NEW_YEAR = at("2027-01-01T18:00:00Z");

/** Der 14. Spieltag, wie er um diese Uhrzeit ausgesehen hätte: später Gefallenes fehlt noch, zu Ende ist nichts davon. */
function replay(now: number): Raw[] {
  return SEASON.filter(({ matchDateTimeUTC }) => Date.parse(matchDateTimeUTC) < at("2026-12-21T00:00:00Z") || Date.parse(matchDateTimeUTC) > now).map((match) => {
    const gone = (now - Date.parse(match.matchDateTimeUTC)) / 60_000;
    if (gone > 120) return match;
    const played = gone < 47 ? gone : Math.max(45, gone - 17);
    return { ...match, matchIsFinished: false, matchResults: [], goals: match.goals.filter(({ matchMinute }) => gone > 0 && (matchMinute ?? 0) <= played) };
  });
}
const SATURDAY = at("2026-12-19T15:10:00Z");

describe("parseMatches", () => {
  it("liest die ganze Saison", () => {
    expect(all).toHaveLength(306);
    expect(all.filter(({ finished }) => finished)).toHaveLength(126);
    expect(new Set(all.flatMap(({ home, away }) => [home.id, away.id])).size).toBe(18);
  });

  it("liest ein Spiel mit seinen Toren, auch in der ungekürzten Antwort", () => {
    const [match] = parseMatches(answer("spieltag-14"));
    expect(match).toMatchObject({ round: 14, home: { id: BAYERN, name: "FC Bayern München", short: "Bayern" }, away: { short: "Bremen" }, finished: true, score: { home: 2, away: 0 }, half: { home: 1, away: 0 } });
    expect(match.goals).toEqual([{ home: 1, away: 0, minute: 13, scorer: "Luis Díaz", side: "home", kind: "" }, { home: 2, away: 0, minute: 66, scorer: "D. Upamecano", side: "home", kind: "" }]);
  });

  it("gibt Eigentore dem, der sie bekommt", () => {
    const own = all.flatMap(({ goals }) => goals).filter(({ kind }) => kind === "Eigentor");
    expect(own).toHaveLength(12);
    expect(all.find(({ home, away }) => home.short === "Freiburg" && away.id === BAYERN)!.goals.find(({ kind }) => kind)).toMatchObject({ scorer: "T. Bischof", side: "home", home: 1, away: 2 });
  });

  it("kommt auf denselben Stand, egal ob Torliste oder Ergebnis weiter ist", () => {
    const raw = structuredClone(SEASON[0]), { home, away } = parseMatches([raw])[0].score!;
    expect(parseMatches([{ ...raw, matchIsFinished: false, matchResults: [] }])[0].score).toEqual({ home, away });
    expect(parseMatches([{ ...raw, matchIsFinished: false, goals: [] }])[0].score).toEqual({ home, away });
    expect(parseMatches([{ ...raw, matchIsFinished: true, matchResults: [], goals: [] }])[0]).toMatchObject({ finished: false, score: null });
  });

  it("lässt Unfug weg", () => {
    for (const raw of [null, {}, "x", [null], [{}], [{ ...SEASON[0], team1: null }], [{ ...SEASON[0], matchDateTimeUTC: "bald" }], [{ ...SEASON[0], group: {} }]]) expect(parseMatches(raw)).toEqual([]);
    expect(parseMatches([{ ...SEASON[0], goals: [{ scoreTeam1: -1, scoreTeam2: 2 }, { scoreTeam1: "1", scoreTeam2: 0 }, 7] }])[0].goals).toEqual([]);
  });
});

describe("tableOf", () => {
  it("rechnet dieselbe Tabelle aus wie OpenLigaDB", () => {
    const official = answer("tabelle-2026") as { teamInfoId: number; points: number; goals: number; opponentGoals: number; matches: number; won: number; draw: number; lost: number }[];
    expect(tableOf(all, NEW_YEAR).map(({ club, points, home, away, played, won, drawn, lost }) => [club.id, points, home, away, played, won, drawn, lost])).toEqual(official.map((row) => [row.teamInfoId, row.points, row.goals, row.opponentGoals, row.matches, row.won, row.draw, row.lost]));
  });

  it("gibt Gleichen denselben Platz und zählt danach weiter", () => {
    const ranks = Object.fromEntries(tableOf(all, NEW_YEAR).map(({ club, rank }) => [club.short, rank]));
    expect([ranks.Bremen, ranks.Hoffenheim, ranks["Köln"]]).toEqual([9, 9, 11]);
    expect([4, 6, 7, 16, 18].map(zoneOf)).toEqual(["champions", "europe", null, "playoff", "down"]);
  });

  it("rechnet laufende Spiele mit und sagt, wer dadurch klettert", () => {
    const now = SATURDAY, table = tableOf(parseMatches(replay(now)), now), on = table.filter(({ live }) => live);
    expect(on).toHaveLength(8);
    expect(table.every(({ played }) => played <= 14)).toBe(true);
    expect(table.some(({ moved }) => moved > 0) && table.some(({ moved }) => moved < 0)).toBe(true);
    expect(table.filter(({ live }) => !live).every(({ moved }) => moved === 0)).toBe(true);
  });

  it("kennt vor dem ersten Spieltag alle Vereine, aber keine Punkte", () => {
    const table = tableOf(all.map((match) => ({ ...match, finished: false, score: null, goals: [] })), at("2026-08-01T10:00:00Z"));
    expect(table).toHaveLength(18);
    expect(table.every(({ rank, points, form }) => rank === 1 && points === 0 && form === "")).toBe(true);
  });
});

describe("die Uhr", () => {
  it("bestimmt die Saison am Datum", () => {
    expect(["2026-06-30", "2026-07-01", "2027-01-01"].map(seasonOf)).toEqual([2025, 2026, 2026]);
    expect([seasonLabel(2026), seasonLabel(2099)]).toEqual(["2026/27", "2099/00"]);
  });

  it("weiss, wann ein Spiel gleich beginnt, läuft und vorbei ist", () => {
    const match = { ...all.find(({ round }) => round === 15)! }, { kickoff } = match, states = [-31, -30, 0, 134, 135].map((minutes) => stateOf(match, kickoff + minutes * 60_000));
    expect(states).toEqual(["planned", "soon", "live", "live", "missing"]);
    expect(stateOf({ ...match, finished: true }, kickoff + 60_000)).toBe("over");
  });

  it("zeigt den laufenden Spieltag, danach noch anderthalb Tage den letzten, dann den nächsten", () => {
    expect(roundAt(all, NEW_YEAR)).toBe(15);
    expect(roundAt(parseMatches(replay(SATURDAY)), SATURDAY)).toBe(14);
    expect(roundAt(all, at("2026-12-21T12:00:00Z"))).toBe(14);
    expect(roundAt(all, at("2026-12-22T12:00:00Z"))).toBe(15);
    // Englische Woche: Sonntag Spieltag 15, Dienstag schon der 16.
    expect([at("2027-01-11T12:00:00Z"), at("2027-01-12T17:15:00Z")].map((now) => roundAt(all.map((match) => (match.round === 15 ? { ...match, finished: true, score: { home: 0, away: 0 } } : match)), now))).toEqual([15, 16]);
    expect(roundAt([], NEW_YEAR)).toBeNull();
  });

  it("fragt selten, kurz vor dem Anpfiff öfter und während des Spiels jede Minute", () => {
    const minutes = (now: number, matches: readonly Fixture[] = all) => Math.round(freshFor(matches, now) / 60_000), kickoff = at("2027-01-08T19:30:00Z");
    expect(minutes(NEW_YEAR)).toBe(720);
    expect(minutes(kickoff - 3 * 3_600_000)).toBe(150);
    expect(minutes(kickoff - 20 * 60_000)).toBe(5);
    expect(minutes(kickoff - 2 * 60_000)).toBe(2);
    expect(minutes(kickoff + 60_000)).toBe(1);
    expect(minutes(kickoff + 140 * 60_000)).toBe(5);
    expect([1, 2, 3, 20].map((fails) => retryAfter(fails) / 60_000)).toEqual([1, 2, 4, 60]);
  });

  it("erkennt Spieltage, die noch nicht genau angesetzt sind", () => {
    const first = (round: number) => all.find((match) => match.round === round)!;
    expect([15, 22, 23, 32, 33, 34].map((round) => isOpenDate(first(round), all, NEW_YEAR))).toEqual([false, false, true, true, false, false]);
  });
});

describe("für die Zeitung", () => {
  const live = footballAt(parseMatches(replay(SATURDAY)), 2026, SATURDAY, SATURDAY)!;

  it("gibt Tag und Uhrzeit als Text und das nächste Spiel jedes Vereins", () => {
    const quiet = footballAt(all, 2026, NEW_YEAR, NEW_YEAR)!;
    expect(quiet).toMatchObject({ season: "2026/27", round: 15, live: false, late: false, again: 3600 });
    expect(quiet.matches).toHaveLength(9);
    expect(quiet.matches[0]).toMatchObject({ day: "2027-01-08", home: { short: "Dortmund" }, away: { short: "Mainz" }, state: "planned", score: null });
    expect(Object.keys(quiet.next)).toHaveLength(18);
    expect(quiet.next[KOELN].round).toBe(15);
  });

  it("zeigt laufende Spiele ohne Eintrag als null zu null und sagt, wenn der Stand alt ist", () => {
    expect(live.live && live.matches.filter(({ state }) => state === "live").every(({ score }) => score !== null)).toBe(true);
    expect(live).toMatchObject({ round: 14, late: false, again: 60 });
    expect(footballAt(parseMatches(replay(SATURDAY)), 2026, SATURDAY - 6 * 60_000, SATURDAY)!.late).toBe(true);
    expect(footballAt([], 2026, SATURDAY, SATURDAY)).toBeNull();
  });

  it("stellt den Lieblingsverein nach vorn und lässt sonst alles, wie es ist", () => {
    expect(favouriteFirst(live.matches, KOELN)[0]).toSatisfy(({ home, away }: Football["matches"][number]) => [home.id, away.id].includes(KOELN));
    expect(favouriteFirst(live.matches, null)).toEqual(live.matches);
    expect(namesOf({ id: 7, name: "Borussia Dortmund", short: "Dortmund" })).toEqual(["Dortmund", "Borussia Dortmund", "BVB"]);
  });

  it("meldet ein Tor des Vereins genau einmal, und nur wenn das Spiel läuft", () => {
    const game = live.matches.find(({ state }) => state === "live")!, goal = { home: (game.score!.home) + 1, away: game.score!.away, minute: 48, scorer: "A. Beispiel", side: "home", kind: "" } as const;
    const after: Football = { ...live, matches: live.matches.map((match) => (match === game ? { ...game, score: { home: goal.home, away: goal.away }, goals: [...game.goals, goal] } : match)) };
    expect(newGoals(live, after, game.home.id).map((one) => one.goal)).toEqual([goal]);
    expect(newGoals(live, after, game.away.id)).toEqual([]);
    expect(newGoals(after, after, game.home.id)).toEqual([]);
    expect(newGoals(after, live, game.home.id)).toEqual([]);
    expect([newGoals(null, after, game.home.id), newGoals(live, after, null)]).toEqual([[], []]);
    expect(goalLine({ ...game, home: { ...game.home, short: "Köln" }, away: { ...game.away, short: "Bayern" } }, { ...goal, home: 1, away: 0 })).toBe("Tor! Köln gegen Bayern steht jetzt 1:0. A. Beispiel, 48. Minute.");
    expect([null, 45, 90, 103].map(minuteLabel)).toEqual(["", "45.", "90.", "90.+13"]);
  });

  it("ersetzt beim Auffrischen nur, was neu gekommen ist", () => {
    const merged = mergeMatches(all, parseMatches(answer("spieltag-14")));
    expect(merged).toHaveLength(306);
    expect(tableOf(merged, NEW_YEAR)).toEqual(tableOf(all, NEW_YEAR));
  });
});

describe("loadFootball", () => {
  const net = vi.fn<(url: string) => Promise<Response>>();
  const forget = () => delete (globalThis as { damonFussball?: unknown }).damonFussball;
  let now = NEW_YEAR, mark = "a";
  const asked = () => net.mock.calls.map(([url]) => url.replace("https://api.openligadb.de/", ""));
  beforeEach(() => {
    now = NEW_YEAR; mark = "a";
    vi.useFakeTimers({ now, toFake: ["Date"] });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(Math, "random").mockReturnValue(0);
    vi.stubGlobal("fetch", net);
    net.mockReset().mockImplementation(async (url) => Response.json(url.includes("lastchange") ? mark : now === NEW_YEAR ? SEASON : replay(now)));
    forget();
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  const later = (time: number) => { now = time; vi.setSystemTime(time); };

  it("holt in der Winterpause die Saison einmal und dann einen halben Tag nichts", async () => {
    const both = await Promise.all([loadFootball(), loadFootball()]);
    expect(both[0]!.table[0].club.short).toBe("Leverkusen");
    later(NEW_YEAR + 11 * 3_600_000); await loadFootball();
    expect(asked()).toEqual(["getmatchdata/bl1/2026"]);
    later(NEW_YEAR + 13 * 3_600_000); await loadFootball();
    expect(asked()).toHaveLength(2);
  });

  it("fragt während des Spiels jede Minute nach der Marke und holt den Spieltag nur, wenn sie neu ist", async () => {
    later(SATURDAY); await loadFootball();
    later(SATURDAY + 30_000); await loadFootball();
    expect(asked()).toEqual(["getmatchdata/bl1/2026"]);
    later(SATURDAY + 61_000); await loadFootball();
    later(SATURDAY + 122_000); await loadFootball();
    expect(asked().slice(1)).toEqual(["getlastchangedate/bl1/2026/14", "getmatchdata/bl1/2026/14", "getlastchangedate/bl1/2026/14"]);
    mark = "b"; later(SATURDAY + 183_000); await loadFootball();
    expect(asked().at(-1)).toBe("getmatchdata/bl1/2026/14");
  });

  it("zeigt bei einem Ausfall den letzten Stand, fragt immer seltener und ist erst nach Tagen leer", async () => {
    later(SATURDAY); await loadFootball();
    net.mockReset().mockResolvedValue(new Response("", { status: 503 }));
    later(SATURDAY + 61_000); expect(await loadFootball()).toMatchObject({ round: 14, late: false });
    later(SATURDAY + 90_000); await loadFootball();
    expect(net).toHaveBeenCalledTimes(1);
    later(SATURDAY + 125_000); await loadFootball();
    later(SATURDAY + 200_000); await loadFootball();
    expect(net).toHaveBeenCalledTimes(2);
    later(SATURDAY + 6 * 60_000); expect(await loadFootball()).toMatchObject({ late: true });
    later(SATURDAY + 4 * 86_400_000); expect(await loadFootball()).toBeNull();
  });

  it("nimmt im Juli die alte Saison, solange die neue leer ist, und sagt nichts über den Leser", async () => {
    later(at("2027-07-02T10:00:00Z"));
    net.mockImplementation(async (url) => Response.json(url.endsWith("/2027") ? [] : SEASON));
    expect(await loadFootball()).toMatchObject({ season: "2026/27" });
    const sent = net.mock.calls.map((call) => (call as unknown as [string, RequestInit])[1].headers);
    expect(sent).toEqual([1, 2].map(() => ({ Accept: "application/json", "User-Agent": "news-reader" })));
  });
});
