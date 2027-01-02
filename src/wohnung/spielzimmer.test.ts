import { describe, expect, it } from "vitest";
import { CALM } from "@/figur3d/zocken";
import { GAMES, type GameName } from "@/wohnung/spiele";
import { Games, type Sitting } from "@/wohnung/spielzimmer";

const START = 1.77e9, at = (more: Partial<Sitting> = {}): Sitting => ({ spot: "platz", clock: START, paused: false, ...more });
/** Lässt ihn spielen, in Schritten wie in der App, und sammelt seine Sätze. */
function runs(games: Games, seconds: number, more: Partial<Sitting> = {}, from = START) { const said: string[] = []; for (let t = 0; t < seconds; t += 1 / 30) { const line = games.step(1 / 30, at({ ...more, clock: from + t })); if (line) said.push(line); } return said; }

describe("Spielzimmer", () => {
  it("spielt, solange er davor sitzt, und sonst nicht", () => {
    const games = new Games(); expect(games.runs("platz")).toBe(false); runs(games, 5); expect(games.runs("platz")).toBe(true); expect(games.runs("sack")).toBe(false); expect(games.tells).toBeTruthy();
    const { version } = games; for (let n = 0; n < 90; n += 1) games.step(1 / 30, at({ spot: null })); expect(games.version).toBe(version); expect(games.body).toEqual(CALM); expect(games.runs("platz")).toBe(false);
  });

  it("malt zehnmal je Sekunde, nicht öfter", () => { const games = new Games(); games.step(1 / 60, at()); const { version } = games; runs(games, 10); expect(games.version - version).toBeGreaterThan(95); expect(games.version - version).toBeLessThan(105); });

  it("drückt Pause, wenn man mit ihm spricht", () => { const games = new Games(); runs(games, 3); runs(games, 1, { paused: true }); expect(games.body).toMatchObject({ busy: 0 }); runs(games, 2, {}, START + 4); expect(games.body.busy).toBeGreaterThan(0); });

  it("nimmt am Rechner die Maus und am Fernseher den Controller", () => { const games = new Games(); runs(games, 1, { only: "maus" }); expect(games.pad).toBe(false); runs(games, 1, { spot: "sack", only: "pad" }); expect(games.pad).toBe(true); });

  it("redet selten und kurz", () => { const said = runs(new Games(), 1500); expect(said.length).toBeGreaterThan(1); expect(said.length).toBeLessThan(1500 / 110 + 1); }, 60_000);

  it("hält sich an das, was er gern spielt", () => { const only = Object.fromEntries((Object.keys(GAMES) as GameName[]).map((name) => [name, name === "verlies" ? 1 : 0])); const games = new Games(only); runs(games, 1); expect(games.tells).toContain("Verlies"); });

  it("steht still, wenn jemand weniger Bewegung möchte", () => { const games = new Games(); games.step(1 / 30, at({ still: true })); const { version } = games; runs(games, 3, { still: true }); expect(games.version).toBe(version); });
});
