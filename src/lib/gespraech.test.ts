import { beforeEach, describe, expect, it, vi } from "vitest";

import * as aufgaben from "@/lib/aufgaben";
import type { Ask } from "@/lib/claude";
import { openDatabase } from "@/lib/db";
import { converse, describeError, runTool, systemPrompt } from "@/lib/gespraech";
import { takeBack } from "@/lib/handeln";
import { loadForClaude, loadToday } from "@/lib/heute";
import type { Receipt } from "@/lib/zurueck";

/** Claude selbst wird hier nie gerufen – `ask` ist überall nachgestellt. */

const NOW = { day: "2027-01-07", time: "09:00" };

beforeEach(() => {
  vi.stubEnv("HAUSHALT_URL", "");
  (globalThis as { damonDb?: unknown }).damonDb = openDatabase(":memory:");
});

const reply = (text: string) => ({ content: [{ type: "text", text, citations: null }], stop_reason: "end_turn" }) as never;
const use = (name: string, input: object) =>
  ({ content: [{ type: "tool_use", id: "t1", name, input }], stop_reason: "tool_use" }) as never;

describe("Gespräch", () => {
  it("führt ein Werkzeug aus und gibt das Ergebnis zurück an Claude", async () => {
    const ask = vi
      .fn<Ask>()
      .mockResolvedValueOnce(use("aufgabe_anlegen", { titel: "Arzt anrufen", tag: NOW.day, uhrzeit: "10:00" }))
      .mockResolvedValueOnce(reply("Steht um zehn."));
    const onReceipts = vi.fn();
    const answer = await converse([{ role: "user", text: "Arzt um zehn" }], await loadToday(NOW), { onReceipts }, ask);

    expect(answer.text).toBe("Steht um zehn.");
    expect(answer.receipts).toMatchObject([{ undo: { was: "aufgabe-weg" } }]);
    expect(onReceipts).toHaveBeenCalledTimes(1);
    expect(aufgaben.openTasks(NOW.day)).toMatchObject([{ title: "Arzt anrufen", time: "10:00" }]);
    const [first, second] = ask.mock.calls.map(([params]) => params);
    expect(second.system).toBe(first.system);
    expect(second.messages[2]).toMatchObject({ role: "user", content: [{ type: "tool_result", is_error: false }] });
  });

  it("hört auf, wenn Claude kein Ende findet", async () => {
    const ask = vi.fn<Ask>().mockResolvedValue(use("gibtsnicht", {}));
    const { text } = await converse([{ role: "user", text: "x" }], await loadToday(NOW), {}, ask);
    expect(text).toContain("kleineren Schritten");
    expect(ask).toHaveBeenCalledTimes(10);
  });

  it("beginnt den Verlauf immer mit dem Nutzer", async () => {
    const ask = vi.fn<Ask>().mockResolvedValue(reply("ok"));
    await converse([{ role: "assistant", text: "alt" }, { role: "user", text: "neu" }], await loadToday(NOW), {}, ask);
    expect(ask.mock.calls[0][0].messages[0]).toEqual({ role: "user", content: "neu" });
  });
});

describe("Arbeit", () => {
  /** Einmal gesagt, einmal vermutet, dazu erledigt, später und ohne Tag. */
  function work() {
    const id = aufgaben.createTask({ title: "Geheimplan", day: NOW.day, time: "10:00", area: "work" });
    aufgaben.completeTask(aufgaben.createTask({ title: "Geheimbericht", day: NOW.day, time: null, area: "work" }), NOW.day);
    for (const day of ["2027-01-08", null]) aufgaben.createTask({ title: "Geheimes Meeting", day, time: null });
    aufgaben.createRoutine({ title: "Geheimrunde", days: "1234567", time: "09:30", area: "work" }, NOW.day);
    aufgaben.createTask({ title: "Lampe tauschen", day: NOW.day, time: null });
    return id;
  }
  it("bekommt Claude nie zu sehen, egal woher der Stand kommt", async () => {
    work();
    for (const today of [await loadToday(NOW), await loadForClaude(NOW)]) {
      const ask = vi.fn<Ask>().mockResolvedValue(reply("ok"));
      await converse([{ role: "user", text: "Was steht an?" }], today, {}, ask);
      const sent = JSON.stringify(ask.mock.calls);
      expect(sent).toContain("Lampe tauschen");
      expect(sent).not.toMatch(/geheim/i);
    }
  });
  it("fehlt im Stand für Claude ganz, auch in Damons Sätzen", async () => {
    work();
    expect(JSON.stringify(await loadToday(NOW))).toMatch(/geheim/i);
    expect(JSON.stringify(await loadForClaude(NOW))).not.toMatch(/geheim/i);
  });
  it("kann Claude auch nicht anfassen, selbst mit der richtigen Kennung", async () => {
    const id = work();
    for (const [name, input] of [["aufgabe_erledigt", { id }], ["aufgabe_aendern", { id, titel: "Anders" }], ["aufgabe_streichen", { id }]] as const) {
      expect(await runTool(name, input, await loadToday(NOW)), name).toContain("Fehler");
    }
    expect(aufgaben.openTasks(NOW.day).find((task) => task.id === id)).toMatchObject({ title: "Geheimplan" });
  });
});

describe("Werkzeuge", () => {
  it("rühren nur an, was im Stand steht", async () => {
    expect(await runTool("aufgabe_erledigt", { id: "fremd" }, await loadToday(NOW))).toContain("Fehler");
  });

  it("ändern nur, was genannt ist", async () => {
    const id = aufgaben.createTask({ title: "Steuer", day: NOW.day, time: "10:00" });
    await runTool("aufgabe_aendern", { id, tag: "2027-01-08" }, await loadToday(NOW));
    expect(aufgaben.upcomingTasks(NOW.day)).toMatchObject([{ title: "Steuer", day: "2027-01-08", time: "10:00" }]);
  });

  it("lehnen Unsinn ab", async () => {
    const today = await loadToday(NOW);
    expect(await runTool("aufgabe_anlegen", { titel: "a", tag: "2027-02-30" }, today)).toContain("Fehler");
    expect(await runTool("aufgabe_anlegen", { titel: "a", uhrzeit: "10:00" }, today)).toContain("Fehler");
    expect(await runTool("routine_anlegen", { titel: "a", wochentage: "89" }, today)).toContain("Fehler");
    expect(aufgaben.openTasks(NOW.day)).toEqual([]);
  });

  it("nehmen etwas aus dem Plan und legen dazu ein Rückgängig ab", async () => {
    const id = aufgaben.createTask({ title: "Steuer", day: NOW.day, time: "10:00" });
    const receipts: Receipt[] = [];
    expect(await runTool("aufgabe_streichen", { id }, await loadToday(NOW), receipts)).toContain("gestrichen");
    expect(aufgaben.openTasks(NOW.day)).toEqual([]);

    expect(await takeBack(receipts[0].undo!)).toMatchObject({ ok: true });
    expect(aufgaben.openTasks(NOW.day)).toMatchObject([{ id, title: "Steuer", time: "10:00" }]);
  });

  it("nehmen das Abhaken zurück, aber nur bei heute Erledigtem", async () => {
    const id = aufgaben.createTask({ title: "Steuer", day: NOW.day, time: null });
    expect(await runTool("aufgabe_wieder_oeffnen", { id }, await loadToday(NOW))).toContain("Fehler");
  });

  it("melden Fehler ohne Quittung", async () => {
    const receipts: Receipt[] = [];
    expect(await runTool("einkaufsliste_ergaenzen", { artikel: [{ name: "Milch" }] }, await loadToday(NOW), receipts)).toContain("Fehler");
    expect(await runTool("einkaufsliste_entfernen", { ids: [] }, await loadToday(NOW), receipts)).toContain("Fehler");
    expect(receipts).toEqual([]);
  });

  it("zeigen Claude den Stand mit ids", async () => {
    const id = aufgaben.createTask({ title: "Steuer", day: NOW.day, time: null });
    expect(systemPrompt(await loadToday(NOW))).toContain(id);
  });
});

it("nennt den Grund, wenn Claude ausfällt", () => {
  expect(describeError({ status: 400, message: "Your credit balance is too low" })).toContain("Guthaben");
  expect(describeError({ status: 401, message: "" })).toContain("Schlüssel");
  expect(describeError(new Error("x"))).toContain("nicht erreichbar");
});
