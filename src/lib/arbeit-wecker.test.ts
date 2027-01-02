import { readFileSync } from "node:fs";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { doWork, loadWork } from "@/lib/arbeit";
import type { WorkTimes } from "@/lib/arbeitstag";
import * as aufgaben from "@/lib/aufgaben";
import { openDatabase } from "@/lib/db";
import type { Message } from "@/lib/push";
import { tick } from "@/lib/wecker";

/** Nichts geht hinaus: Was Damon schicken würde, landet hier. */
const { sent } = vi.hoisted(() => ({ sent: [] as unknown[] }));
vi.mock("@/lib/push", () => ({ hasDevices: () => true, sendPush: async (message: unknown) => sent.push(message) }));

/** Erfundene Zeiten. Der 7. Januar 2027 ist ein Donnerstag. */
const TIMES: WorkTimes = { from: "07:30", to: "15:45", lunch: { at: "11:00", minutes: 45 }, meeting: { at: "12:00", minutes: 30 }, days: "12345", leave: 28 };
const at = (time: string, day = "2027-01-07") => ({ day, time });
const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const messages = () => sent as Message[];
const fromWork = () => messages().filter(({ tag }) => tag === "arbeit");
/** Lässt die innere Uhr laufen, wie im Betrieb einmal je Minute. */
async function run(from: string, to: string, day?: string) { const [a, b] = [from, to].map((time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))); for (let minute = a; minute <= b; minute += 1) await tick(at(clock(minute), day)); }

beforeEach(() => {
  sent.length = 0;
  (globalThis as unknown as { damonDb: unknown }).damonDb = openDatabase(":memory:");
  vi.stubEnv("HAUSHALT_URL", ""); vi.stubEnv("ANTHROPIC_API_KEY", "");
});

describe("Der Wecker bei der Arbeit", () => {
  it("meldet sich am ganzen Tag höchstens sechsmal, und nur vor dem Meeting hörbar", async () => {
    doWork({ do: "times", times: TIMES }, at("07:00"));
    await run("07:20", "16:00");
    expect(fromWork().map(({ title }) => title)).toEqual(["Dein Tag liegt bereit", "Pause", "Mittag", "Meeting um 12:00", "Pause", "Gleich Feierabend"]);
    expect(fromWork().filter(({ soft }) => !soft).map(({ title }) => title)).toEqual(["Meeting um 12:00"]);
    expect(fromWork().every(({ url }) => url === "/?zimmer=arbeit")).toBe(true);
  }, 60_000);
  it("nennt keine Arbeitsaufgabe beim Namen, und erinnert daran ohne Ton", async () => {
    doWork({ do: "times", times: TIMES }, at("07:00"));
    doWork({ do: "step", step: { kind: "word", text: "GEHEIM-1" } }, at("07:31"));
    aufgaben.createTask({ title: "Geheimplan", day: "2027-01-07", time: "09:00", area: "work" });
    aufgaben.createTask({ title: "Geheimbericht", day: "2027-01-07", time: null, area: "work" });
    aufgaben.createTask({ title: "Arzt anrufen", day: "2027-01-07", time: "09:30", area: "home" });
    await run("07:25", "09:45");
    expect(JSON.stringify(messages())).not.toMatch(/geheim/i);
    expect(messages().find(({ title }) => title === "Um 9:00 hattest du etwas vor")).toMatchObject({ soft: true, text: "Tipp drauf, dann zeig ich es dir." });
    // Was nicht zur Arbeit gehört, klingelt wie immer.
    const doctor = messages().find(({ title }) => title === "Arzt anrufen"); expect(doctor).toBeDefined(); expect(doctor!.soft).toBeUndefined();
  }, 60_000);
  it("am Wochenende, im Urlaub und ohne feste Zeiten kommt nichts", async () => {
    await run("07:25", "07:40");
    doWork({ do: "times", times: TIMES }, at("07:41"));
    doWork({ do: "leave", leave: { from: "2027-01-08", to: "2027-01-08", part: "ganz", kind: "urlaub" } }, at("07:42"));
    await run("07:25", "09:30", "2027-01-08"); await run("07:25", "09:30", "2027-01-09");
    expect(fromWork()).toEqual([]);
  }, 60_000);
  it("räumt die Stichworte nach dem Meeting weg, auch wenn niemand die App öffnet", async () => {
    doWork({ do: "times", times: TIMES }, at("07:00"));
    doWork({ do: "note", what: "meeting", text: "GEHEIM-1" }, at("11:50"));
    const db = (globalThis as unknown as { damonDb: ReturnType<typeof openDatabase> }).damonDb, left = () => (db.prepare("SELECT count(*) AS n FROM work_note").get() as { n: number }).n;
    expect(left()).toBe(1);
    await tick(at("12:31"));
    expect(left()).toBe(0);
    expect(loadWork(at("12:31")).notes.meeting).toBeNull();
  });
});

describe("Was auf dem Handy daraus wird (sw.js)", () => {
  type Shown = { silent: boolean; renotify: boolean; requireInteraction: boolean; tag?: string };
  function show(data: object): Shown {
    const heard: Record<string, (event: object) => void> = {}; let shown: Shown | undefined;
    const self = { addEventListener: (name: string, run: (event: object) => void) => { heard[name] = run; }, registration: { showNotification: async (_: string, look: Shown) => { shown = look; } }, location: { origin: "https://damon.invalid" } };
    new Function("self", readFileSync("public/sw.js", "utf8"))(self);
    heard.push({ data: { json: () => data }, waitUntil: () => undefined });
    return shown!;
  }
  it("leise, laut und die Karte, die liegen bleibt", () => {
    expect(show({ title: "Pause", tag: "arbeit", soft: true })).toMatchObject({ silent: true, renotify: false, requireInteraction: false });
    expect(show({ title: "Meeting", tag: "arbeit" })).toMatchObject({ silent: false, renotify: true, requireInteraction: false });
    expect(show({ title: "Heute", tag: "heute", quiet: true })).toMatchObject({ silent: true, renotify: false, requireInteraction: true });
  });
});
