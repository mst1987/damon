import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { advance, bodyOf, feelOf, gameAt, GAME_NAMES, GAMES, paintConsole, paintGame, play, remark, SPELL, startConsole, startGame, tellGame, VIEW, type Console, type ConsoleEvent, type Game, type GameEvent, type GameName } from "./spiele";

/** Spielt eine Partie zu Ende und sammelt, was geschah. */
function finish(name: GameName, seed: number, most = 420): { state: Game; events: GameEvent[]; took: number } {
  let state = startGame(name, seed), took = 0; const events: GameEvent[] = [];
  while (state.over < 0 && took < most) { state = advance(state, 0.25); took += 0.25; events.push(...state.events); }
  return { state, events, took };
}
const MINUTE = 60;

describe.each(GAME_NAMES)("Spiel: %s", (name) => {
  it("lässt den alten Stand, wie er war", () => {
    const before = advance(startGame(name, 3), 12), kept = JSON.stringify(before); advance(before, 5);
    expect(JSON.stringify(before)).toBe(kept);
  });

  it("läuft bei gleichem Anfang gleich ab, egal wie oft man fragt", () => {
    let often = startGame(name, 4); for (let n = 0; n < 200; n += 1) often = advance(often, 0.1);
    const seldom = advance(advance(startGame(name, 4), 7), 13);
    expect(JSON.stringify({ ...often, events: 0, rest: 0 })).toBe(JSON.stringify({ ...seldom, events: 0, rest: 0 }));
    expect(JSON.stringify({ ...advance(startGame(name, 5), 20), seed: 0 })).not.toBe(JSON.stringify({ ...seldom, seed: 0 }));
  });

  it("geht zu Ende, dauert aber lang genug zum Zuschauen", () => {
    for (const seed of [1, 2, 3, 4]) { const { state, took } = finish(name, seed); expect(state.result, `Anfang ${seed}`).not.toBeNull(); expect(took, `Anfang ${seed}`).toBeGreaterThan(50); expect(took).toBeLessThan(6.5 * MINUTE); }
  });

  it("gibt Händen und Körper nur, was sie können", () => {
    let state = startGame(name, 6);
    for (let n = 0; n < 900; n += 1) {
      state = advance(state, 0.1); const { lane, tight, mouse, click, keys } = feelOf(state);
      for (const value of [lane, mouse.x, mouse.y]) { expect(Number.isFinite(value)).toBe(true); expect(Math.abs(value)).toBeLessThanOrEqual(1.001); }
      for (const value of [tight, click, ...keys]) { expect(value).toBeGreaterThanOrEqual(0); expect(value).toBeLessThanOrEqual(1.001); }
    }
  });

  it("wird gewonnen und verloren, und es wird auch mal knapp", () => {
    const seen = new Set<string>(); for (let seed = 1; seed <= 24 && seen.size < 3; seed += 1) { const { state, events } = finish(name, seed); if (state.result) seen.add(state.result); if (events.includes("knapp")) seen.add("knapp"); seen.delete("unentschieden"); }
    expect([...seen].sort()).toEqual(["gewonnen", "knapp", "verloren"]);
  }, 30_000);

  it("rechnet einen Durchgang in unter zwei Millisekunden", () => {
    let state = advance(startGame(name, 5), 20); for (let n = 0; n < 200; n += 1) state = advance(state, 0.1);
    const took: number[] = []; for (let n = 0; n < 200; n += 1) { const from = performance.now(); state = advance(state, 0.1); took.push(performance.now() - from); }
    expect(took.sort((a, b) => a - b)[100]).toBeLessThan(2);
  });
});

it("meldet beim Fussball jedes eigene Tor", () => {
  for (const seed of [1, 2, 3]) { const { state, events } = finish("fussball", seed); if (state.game === "fussball") expect(events.filter((event) => event === "tor")).toHaveLength(state.score[0]); }
});

describe("Spielwahl", () => {
  /** Wie lange am Stück welches Spiel läuft, in Minuten. */
  const spells = (...rest: [choice?: readonly GameName[], likes?: Partial<Record<GameName, number>>]) => {
    const list: { name: GameName; long: number }[] = []; for (let minute = 0; minute < 12_000; minute += 1) { const name = gameAt(1.77e9 + minute * MINUTE, ...rest), last = list[list.length - 1]; if (last?.name === name) last.long += 1; else list.push({ name, long: 1 }); } return list.slice(1, -1);
  };

  it("bleibt eine gute Viertelstunde und mehr dabei und wechselt dann wirklich", () => {
    const list = spells(); expect(new Set(list.map(({ name }) => name)).size).toBe(4);
    for (const { long } of list) { expect(long).toBeGreaterThanOrEqual(14); expect(long).toBeLessThanOrEqual((SPELL.mean + 2 * SPELL.sway) / MINUTE + 1); }
  });

  it("richtet sich nach dem, was er gern spielt", () => {
    const share = (likes: Partial<Record<GameName, number>>, name: GameName) => { const list = spells(GAME_NAMES, likes), of = (all: typeof list) => all.reduce((sum, { long }) => sum + long, 0); return of(list.filter((one) => one.name === name)) / of(list); };
    expect(share({ fussball: 4 }, "fussball")).toBeGreaterThan(share({}, "fussball") + 0.08); expect(share({ taktik: 0 }, "taktik")).toBe(0);
  });

  it("nimmt am Rechner nur, was man mit Maus und Tastatur spielt", () => {
    const mouse = GAME_NAMES.filter((name) => GAMES[name].with === "maus"); expect(new Set(spells(mouse).map(({ name }) => name))).toEqual(new Set(mouse));
    expect(gameAt(5, ["fussball"])).toBe("fussball"); expect(GAME_NAMES).toContain(gameAt(5, GAME_NAMES, { schlachtzug: 0, fussball: 0, verlies: 0, taktik: 0 }));
  });
});

describe("Konsole", () => {
  const over = (name: GameName): Console => { const console = startConsole(name, 2); return { ...console, game: finish(name, 2).state }; };

  it("steht in der Pause still und läuft danach weiter", () => {
    let console = startConsole("taktik", 3, 10); const at = console.game.time; for (let n = 0; n < 50; n += 1) console = play(console, 0.1, { paused: true });
    expect(console.hold).toBe(1); expect(console.game.time).toBe(at); const { lane, tight, click, busy, keys } = bodyOf(console); expect([lane, tight, click, busy, ...keys].map(Math.abs)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    for (let n = 0; n < 20; n += 1) console = play(console, 0.1); expect(console.hold).toBe(0); expect(console.game.time).toBeGreaterThan(at + 1);
  });

  it("spielt noch eine Runde, wenn nichts anderes dran ist", () => {
    let console = over("fussball"); const events: ConsoleEvent[] = []; for (let n = 0; n < 80; n += 1) { console = play(console, 0.1); events.push(...console.events); }
    expect(events).toContain("nochmal"); expect(console).toMatchObject({ round: 1, menu: null, game: { game: "fussball", result: null } });
  });

  it("wechselt erst nach der Partie, über das Auswahlbild", () => {
    let console = play(startConsole("fussball", 2, 5), 1, { want: "verlies" }); expect(console.game.game).toBe("fussball");
    console = over("fussball"); let menu = 0; for (let n = 0; n < 120; n += 1) { console = play(console, 0.1, { want: "verlies" }); if (console.menu) menu += 0.1; }
    expect(menu).toBeGreaterThan(2.5); expect(console).toMatchObject({ menu: null, game: { game: "verlies" } });
  });

  it("lässt ihn jubeln, wenn er gewinnt, und zusammensacken, wenn nicht", () => {
    for (const [result, key, other] of [["gewonnen", "cheer", "slump"], ["verloren", "slump", "cheer"]] as const) {
      let console = startConsole("schlachtzug", 5, 20); if (console.game.game === "schlachtzug") { if (result === "gewonnen") console.game.boss.hp = 0.0001; else console.game.heroes[1].hp = 0; }
      let most = 0, wrong = 0; for (let n = 0; n < 300 && console.round === 0; n += 1) { console = play(console, 0.1); if (console.game.over < 0) continue; expect(console.game.result).toBe(result); const body = bodyOf(console); most = Math.max(most, body[key]); wrong = Math.max(wrong, body[other]); }
      expect(most).toBeGreaterThan(0.9); expect(wrong).toBeLessThan(0.4);
    }
  });

  it("hat zu jedem Ausgang einen kurzen Satz und sagt, was er spielt", () => {
    for (const name of GAME_NAMES) { const console = startConsole(name, 3, 8); for (const event of ["gewonnen", "verloren", "knapp", "wechsel"] as const) for (const n of [0, 1, 2]) { const said = remark(console, [event], n); expect(said).toBeTruthy(); expect(said!.length).toBeLessThan(48); } expect(remark(console, ["links"], 0)).toBeNull(); expect(tellGame(console).length).toBeLessThan(60); }
  });
});

describe("Malen", () => {
  let calls = 0, open = 0;
  beforeEach(() => {
    calls = open = 0;
    const context = () => new Proxy({} as Record<string, unknown>, { get: (held, key) => (key in held ? held[key as string] : key === "measureText" ? (text: string) => ({ width: text.length * 9 }) : (...values: unknown[]) => { calls += 1; if (key === "save") open += 1; if (key === "restore") open -= 1; for (const value of values) if (typeof value === "number" && !Number.isFinite(value)) throw new Error(`${String(key)} bekommt ${value}`); return { addColorStop: () => {} }; }), set: (held, key, value) => { held[key as string] = value; return true; } });
    vi.stubGlobal("document", { createElement: () => { const own = context(); return { width: 0, height: 0, getContext: () => own }; } }); vi.stubGlobal("Path2D", class { addPath() {} });
  });
  afterEach(() => vi.unstubAllGlobals());
  const sheet = () => { const own = document.createElement("canvas"); own.width = VIEW.w; own.height = VIEW.h; return own; };

  it.each(GAME_NAMES)("malt %s vom Anfang bis zum Ergebnis, ohne sich zu verrechnen", (name) => {
    let state = startGame(name, 2); const on = sheet(); for (let n = 0; n < 500 && state.over < 4; n += 1) { paintGame(on, state); state = advance(state, 0.9); } paintGame(on, state); expect(calls).toBeGreaterThan(500); expect(open).toBe(0);
  });

  it("malt Pause und Auswahl", () => {
    const on = sheet(), console = startConsole("fussball", 2, 3); paintConsole(on, { ...console, hold: 0.5 }); for (const t of [0, 0.4, 1, 2, 3, 3.5]) paintConsole(on, { ...console, menu: { t, from: "fussball", to: "schlachtzug" } }); expect(open).toBe(0);
  });
});
