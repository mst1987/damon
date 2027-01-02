import { existsSync, readFileSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { dirname, join, relative, resolve } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { doWork, loadWork } from "@/lib/arbeit";
import type { WorkTimes } from "@/lib/arbeitstag";
import { dayOf } from "@/lib/arbeit-schritte";
import * as aufgaben from "@/lib/aufgaben";
import type { Ask } from "@/lib/claude";
import { openDatabase } from "@/lib/db";
import { converse } from "@/lib/gespraech";
import { loadForClaude, loadToday } from "@/lib/heute";
import { findIdeas } from "@/lib/ideen";
import { answerRpc } from "@/lib/mcp";

/** Erfundene Zeiten. Der 7. Januar 2027 ist ein Donnerstag. */
const TIMES: WorkTimes = { from: "07:30", to: "15:45", lunch: { at: "11:00", minutes: 45 }, meeting: { at: "12:00", minutes: 30 }, days: "12345", leave: 28 };
const at = (time: string, day = "2027-01-07") => ({ day, time });
const step = (one: object) => ({ do: "step", step: one });
let db: DatabaseSync;
const count = (table: string) => (db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;

beforeEach(() => {
  db = openDatabase(":memory:");
  (globalThis as unknown as { damonDb: unknown }).damonDb = db;
  vi.stubEnv("HAUSHALT_URL", "");
});

describe("Das Arbeitszimmer in der Datenbank", () => {
  it("kennt am Anfang keine Zeiten und merkt sie sich danach", () => {
    expect(loadWork(at("09:00")).times).toBeNull();
    expect(doWork(step({ kind: "hello" }), at("09:00"))).toMatchObject({ ok: false, text: "Sag mir erst deine Arbeitszeiten." });
    expect(doWork({ do: "times", times: TIMES }, at("09:00"))).toMatchObject({ ok: true, text: "Gemerkt. So planen wir." });
    expect(loadWork(at("09:00")).times).toEqual(TIMES);
  });
  it("was heute geschah, übersteht das Neuladen und ist morgen weg", () => {
    doWork({ do: "times", times: TIMES }, at("07:31"));
    doWork(step({ kind: "word", text: "GEHEIM-1" }), at("07:32"));
    expect(doWork(step({ kind: "longer", minutes: 15 }), at("09:05"))).toMatchObject({ ok: true, undo: true });
    const again = loadWork(at("09:06"));
    expect(again.steps).toHaveLength(2);
    expect(dayOf(again)!.moment.block!.to).toBe("09:25");
    expect(loadWork(at("07:00", "2027-01-08")).steps).toEqual([]);
    expect(count("work_day")).toBe(0);
  });
  it("die Uhrzeit kommt vom Server, nicht aus dem Aufruf", () => {
    doWork({ do: "times", times: TIMES }, at("07:31"));
    expect(doWork(step({ kind: "hello", at: "03:00" }), at("07:33")).book.steps).toEqual([{ kind: "hello", at: "07:33" }]);
  });
  it("die Stichworte fürs Meeting stehen danach auch nicht mehr in der Datenbank", () => {
    doWork({ do: "times", times: TIMES }, at("07:31"));
    doWork({ do: "note", what: "meeting", text: "GEHEIM-1 ist fertig" }, at("11:50"));
    expect(loadWork(at("12:10")).notes.meeting?.text).toBe("GEHEIM-1 ist fertig");
    expect(count("work_note")).toBe(1);
    expect(loadWork(at("12:30")).notes.meeting).toBeNull();
    expect(count("work_note")).toBe(0);
  });
  it("Urlaub, auswärts, und wieder zurück", () => {
    doWork({ do: "times", times: TIMES }, at("07:31"));
    doWork({ do: "leave", leave: { from: "2027-02-01", to: "2027-02-12", part: "ganz", kind: "urlaub" } }, at("08:00"));
    doWork({ do: "work", from: "2027-02-04", to: "2027-02-04" }, at("08:01"));
    doWork({ do: "away", day: "2027-01-08", on: true }, at("08:02"));
    expect(loadWork(at("08:03"))).toMatchObject({ away: ["2027-01-08"], leave: [{ from: "2027-02-01", to: "2027-02-03" }, { from: "2027-02-05", to: "2027-02-12" }] });
    doWork({ do: "away", day: "2027-01-08", on: false }, at("08:04"));
    expect(loadWork(at("08:05")).away).toEqual([]);
  });
  it("Unsinn ändert nichts", () => {
    expect(doWork({ do: "drop table" }, at("09:00"))).toMatchObject({ ok: false });
    expect(doWork({ do: "times", times: { from: "99:00" } }, at("09:00"))).toMatchObject({ ok: false, text: "Diese Uhrzeit gibt es nicht." });
    expect(loadWork(at("09:00")).times).toBeNull();
  });
});

describe("Nichts davon geht an Claude", () => {
  const NOW = at("09:30");
  beforeEach(() => {
    doWork({ do: "times", times: TIMES }, at("07:31"));
    doWork(step({ kind: "word", text: "GEHEIM-1" }), at("07:32"));
    doWork(step({ kind: "hold", was: "testen" }), at("07:33"));
    for (const what of ["morgen", "nachher", "meeting"]) doWork({ do: "note", what, text: `GEHEIM-1 ${what}` }, at("07:40"));
    doWork({ do: "leave", leave: { from: "2027-02-01", to: "2027-02-12", part: "ganz", kind: "krank" } }, at("08:00"));
    aufgaben.createTask({ title: "Lampe tauschen", day: NOW.day, time: null });
  });
  const clean = (sent: string) => { expect(sent).toContain("Lampe tauschen"); expect(sent).not.toMatch(/geheim|krank|07:30|15:45/i); };

  it("im Gespräch nicht", async () => {
    for (const today of [await loadToday(NOW), await loadForClaude(NOW)]) {
      const ask = vi.fn<Ask>().mockResolvedValue({ content: [{ type: "text", text: "ok" }], stop_reason: "end_turn" } as never);
      await converse([{ role: "user", text: "Was steht an?" }], today, {}, ask).catch(() => undefined);
      expect(ask).toHaveBeenCalled();
      clean(JSON.stringify(ask.mock.calls));
    }
  });
  it("bei den Ideen nicht", async () => {
    const ask = vi.fn<Ask>().mockRejectedValue(new Error("nur gezählt"));
    await findIdeas(await loadToday(NOW), ask).catch(() => undefined);
    expect(ask).toHaveBeenCalled();
    clean(JSON.stringify(ask.mock.calls));
  });
  it("in der Claude-App nicht", async () => {
    clean(JSON.stringify(await answerRpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "heute", arguments: {} } }, () => loadToday(NOW))));
  });

  /** Was eine Datei lädt, samt allem dahinter. */
  function reached(from: string, seen = new Set<string>()): Set<string> {
    if (seen.has(from)) return seen; seen.add(from);
    for (const [, name] of readFileSync(from, "utf8").matchAll(/(?:from|import\()\s*"([^"]+)"/g)) {
      const base = name.startsWith("@/") ? join("src", name.slice(2)) : name.startsWith(".") ? join(dirname(from), name) : null, file = base && [".ts", ".tsx", ""].map((end) => base + end).find((one) => existsSync(resolve(one)) && /\.tsx?$/.test(one));
      if (file) reached(file, seen);
    }
    return seen;
  }
  it.each(["gespraech.ts", "ideen.ts", "mcp.ts", "heute.ts"])("%s kommt auf keinem Weg an die Arbeit heran", (name) => {
    const files = [...reached(join("src", "lib", name))].map((file) => relative(join("src", "lib"), file));
    expect(files.length).toBeGreaterThan(1);
    expect(files.filter((file) => /^arbeit(?:\.ts|-)/.test(file))).toEqual([]);
  });
});
