import { beforeEach, describe, expect, it, vi } from "vitest";

import * as alltag from "@/lib/alltag";
import * as aufgaben from "@/lib/aufgaben";
import type { Ask } from "@/lib/claude";
import { openDatabase } from "@/lib/db";
import { acceptIdea, declineIdea } from "@/lib/handeln";
import { loadToday } from "@/lib/heute";
import { describeDay, findIdeas, parseIdeas, patterns } from "@/lib/ideen";
import { nowLocal } from "@/lib/zeit";

/** Claude selbst wird hier nie gerufen – `ask` ist überall nachgestellt. */

const NOW = { day: nowLocal().day, time: "07:00" };

beforeEach(() => {
  vi.stubEnv("HAUSHALT_URL", "");
  (globalThis as { damonDb?: unknown }).damonDb = openDatabase(":memory:");
});

const entry = (over: object = {}) => ({
  text: "Wie wäre es mit einem Spaziergang?", grund: "Du sitzt viel", art: "aufgabe", titel: "Spaziergang",
  tag: NOW.day, uhrzeit: "17:00", wochentage: "", artikel: [], ...over,
});
const answer = (ideen: object[], reason = "end_turn") =>
  vi.fn<Ask>().mockResolvedValue({ content: [{ type: "text", text: JSON.stringify({ ideen }), citations: null }], stop_reason: reason } as never);

describe("Ideen lesen", () => {
  it("nimmt nur, womit sich etwas anfangen lässt, und höchstens drei", () => {
    expect(parseIdeas("kein JSON")).toEqual([]);
    expect(parseIdeas("null")).toEqual([]);
    const ideas = parseIdeas(JSON.stringify({ ideen: [entry(), entry({ art: "routine", wochentage: "xx" }), entry({ text: "" }), entry()] }));
    expect(ideas).toHaveLength(1);
    expect(ideas[0].action).toEqual({ kind: "aufgabe", title: "Spaziergang", day: NOW.day, time: "17:00" });
  });
});

describe("Ideen finden", () => {
  it("ersetzt die alten und hört nach drei Runden am Tag auf", async () => {
    const ask = answer([entry()]);
    for (let round = 0; round < 3; round += 1) expect(await findIdeas(await loadToday(NOW), ask)).toBe(1);
    expect(alltag.openIdeas(NOW.day)).toHaveLength(1);
    expect(await findIdeas(await loadToday(NOW), ask)).toBeNull();
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it("behält die alten, wenn die Antwort abbricht", async () => {
    await findIdeas(await loadToday(NOW), answer([entry()]));
    expect(await findIdeas(await loadToday(NOW), answer([entry()], "max_tokens"))).toBe(0);
    expect(alltag.openIdeas(NOW.day)).toHaveLength(1);
  });

  it("macht aus einem Ja eine Aufgabe und merkt sich ein Nein", async () => {
    await findIdeas(await loadToday(NOW), answer([entry(), entry({ text: "Zweite Idee" })]));
    const [first, second] = alltag.openIdeas(NOW.day);
    expect(await acceptIdea(first.id)).toMatchObject({ ok: true });
    declineIdea(second.id);
    expect(aufgaben.openTasks(NOW.day)).toMatchObject([{ title: "Spaziergang", time: "17:00" }]);
    expect(alltag.openIdeas(NOW.day)).toEqual([]);
    expect((await acceptIdea(first.id)).ok).toBe(false);
    expect(describeDay(await loadToday(NOW), [])).toContain("- Zweite Idee");
  });
});

it("fragt Claude morgens ohne ein Wort von der Arbeit", async () => {
  aufgaben.createTask({ title: "Geheimplan", day: NOW.day, time: null, area: "work" });
  aufgaben.completeTask(aufgaben.createTask({ title: "Geheimes Meeting", day: NOW.day, time: null }), NOW.day);
  aufgaben.createRoutine({ title: "Geheimrunde", days: "1234567", time: null, area: "work" }, NOW.day);
  aufgaben.completeTask(aufgaben.createTask({ title: "Altglas", day: NOW.day, time: null }), NOW.day);
  const ask = answer([entry()]);
  await findIdeas(await loadToday(NOW), ask);
  const sent = JSON.stringify(ask.mock.calls);
  expect(sent).toContain("Altglas");
  expect(sent).not.toMatch(/geheim/i);
});

it("fasst Wiederholtes zu Mustern zusammen", () => {
  const text = patterns([
    { day: "2027-01-04", title: "Müll" }, { day: "2027-01-07", title: "müll" }, { day: "2027-01-05", title: "Bad" },
  ]);
  expect(text.split("\n")).toEqual(["- Müll: 2-mal, Mo 04.01., Do 07.01.", "- Bad: 1-mal, Di 05.01."]);
});
