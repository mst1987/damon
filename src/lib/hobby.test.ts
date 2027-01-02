import { beforeEach, describe, expect, it, vi } from "vitest";

import * as aufgaben from "@/lib/aufgaben";
import { carryOut } from "@/lib/auftrag";
import { openDatabase } from "@/lib/db";
import { loadMemory } from "@/lib/hobby";
import { IDEAS } from "@/lib/hobby-ideen";
import { NOTHING_KNOWN } from "@/lib/hobby-regeln";
import { loadHome } from "@/lib/wohnung";
import { addDays, nowLocal } from "@/lib/zeit";
import type { Remark, Reply, Said } from "@/wohnung/vertrag";

/** Hier zählt der echte Tag: Gehandelt wird immer jetzt. */
const { day: TODAY } = nowLocal(), NOW = { day: TODAY, time: "12:00" };

beforeEach(() => {
  vi.stubEnv("HAUSHALT_URL", "");
  (globalThis as { damonDb?: unknown }).damonDb = openDatabase(":memory:");
});

const home = (day = TODAY) => loadHome({}, { ...NOW, day });
/** So wie im Browser: Die Antwort geht als JSON hinüber und kommt als Aufruf zurück. */
const press = (from: Pick<Remark, "replies"> | Said, label: string) => {
  const reply = (JSON.parse(JSON.stringify(from.replies ?? [])) as Reply[]).find((one) => one.label === label)!;
  return carryOut("call" in reply ? reply.call : null);
};
const back = (said: Said) => carryOut({ do: "undo", undo: JSON.parse(JSON.stringify(said.undo)) });
/** Sport geklärt, damit die Idee drankommt. */
const settle = async () => void (await carryOut({ do: "hobby", step: { kind: "nosport", later: false } }));
/** Die Idee, die er gerade anbietet. */
const idea = async () => (await home()).hobby!.ask!;

describe("Der Sport", () => {
  it("bekommt erst nach zwei Antworten sein Fach, und die lassen sich zurücknehmen", async () => {
    const before = await home();
    expect(before.hobby!.ask!.key).toBe("sport"); expect(before.hobby!.shelf.oben).toBeUndefined();
    const often = await press(before.hobby!.ask!, "Laufen");
    expect(often).toMatchObject({ ok: true, text: "Laufen, gut. Wie oft nimmst du es dir vor?" }); expect(loadMemory()).toEqual(NOTHING_KNOWN);
    const said = await press(often, "Zweimal");
    expect(said.text).toBe("Laufen, zweimal die Woche. Das steht jetzt im Regal.");
    const after = await home();
    expect(after.hobby!.shelf.oben).toBe("laufen"); expect(after.hobby!.ask?.key).not.toBe("sport");
    expect(after.routines).toMatchObject([{ id: "hobby:laufen", title: "Laufen", area: "hobby", day: null, done: false, week: { done: 0, goal: 2 } }]);
    await back(said); expect(loadMemory()).toEqual(NOTHING_KNOWN);
  });
  it("lässt sich abhaken, zählt in der Woche und liegt nicht doppelt da", async () => {
    await carryOut({ do: "hobby", step: { kind: "sport", of: "laufen", weekly: 1 } });
    const said = await carryOut({ do: "complete", id: "hobby:laufen" });
    expect(said.ok).toBe(true);
    const after = await home();
    expect(after.routines[0]).toMatchObject({ done: true, week: { done: 1, goal: 1 }, can: ["reopen", "remove"] }); expect(after.streak).toMatchObject({ weeks: 1 });
    await back(said); expect((await home()).routines[0]).toMatchObject({ done: false, week: { done: 0 } });
    await carryOut({ do: "complete", id: "hobby:laufen" }); await carryOut({ do: "reopen", id: "hobby:laufen" });
    expect((await home()).routines[0]).toMatchObject({ done: false }); expect(aufgaben.openTasks(TODAY)).toEqual([]);
  });
  it("geht erst nach einer Rückfrage aus dem Regal", async () => {
    await carryOut({ do: "hobby", step: { kind: "sport", of: "rad", weekly: 0 } });
    const question = await carryOut({ do: "remove", id: "hobby:rad" });
    expect(question.text).toBe("Soll „Radfahren“ aus dem Regal? Was du geschafft hast, bleibt stehen."); expect(loadMemory().own).toHaveLength(1);
    const said = await press(question, "Ja, herausnehmen"); expect(loadMemory().own).toEqual([]);
    await back(said); expect(loadMemory().own).toHaveLength(1);
    expect((await carryOut({ do: "skip", id: "hobby:rad" })).ok).toBe(false); expect((await carryOut({ do: "complete", id: "hobby:fehlt" })).ok).toBe(false);
  });
  it("steht nur einmal da, wenn es dafür auch eine Routine gibt", async () => {
    await carryOut({ do: "hobby", step: { kind: "sport", of: "laufen", weekly: 2 } });
    aufgaben.createRoutine({ title: "Joggen", days: "1234567", time: null }, TODAY);
    expect((await home()).routines.map(({ title }) => title)).toEqual(["Joggen"]);
  });
  it("fragt nicht, wenn eine Routine es schon verrät, und nicht nach Feierabend", async () => {
    aufgaben.createRoutine({ title: "Laufen", days: "1234567", time: null }, TODAY);
    expect((await home()).hobby).toMatchObject({ shelf: { oben: "laufen" } }); expect((await home()).hobby!.ask?.key).not.toBe("sport");
    aufgaben.setClosed(TODAY, true); expect((await home()).hobby!.ask).toBeNull();
  });
});

describe("Die Idee der Woche", () => {
  it("wird eine Aufgabe, und danach fragt er einmal, wie es war", async () => {
    await settle();
    const ask = await idea(), id = ask.key.slice(5), { title } = IDEAS.find((one) => one.id === id)!;
    const when = await press(ask, "Probier ich"); expect(when.replies!.map(({ label }) => label)).toContain("Morgen"); expect(aufgaben.openTasks(TODAY)).toEqual([]);
    const said = await press(when, "Heute"); expect(said.text).toBe(`${title} steht jetzt für heute im Plan.`);
    const [task] = aufgaben.openTasks(TODAY); expect(task).toMatchObject({ title, area: "hobby", day: TODAY });
    expect((await home()).hobby).toMatchObject({ ask: null, free: { text: `${title} steht für heute im Plan.` } });
    aufgaben.completeTask(task.id, TODAY);
    const verdict = (await home()).hobby!.ask!; expect(verdict.key).toBe(`war:${id}`);
    const often = await press(verdict, "Gern öfter"), good = await press(often, "Einmal die Woche");
    expect(good.ok).toBe(true); expect((await home()).routines.map((slip) => slip.title)).toContain(title); expect((await home()).hobby!.ask).toBeNull();
    await back(good); expect((await home()).hobby!.ask!.key).toBe(`war:${id}`);
  });
  it("geht mit „Zurücknehmen“ samt der Aufgabe weg", async () => {
    await settle();
    const ask = await idea(), said = await press(await press(ask, "Probier ich"), "Morgen");
    expect(aufgaben.upcomingTasks(TODAY)).toHaveLength(1);
    await back(said); expect(aufgaben.upcomingTasks(TODAY)).toEqual([]); expect((await home()).hobby!.ask).toEqual(ask);
  });
  it("kommt nach einem Nein nie wieder, und diese Woche gar keine mehr", async () => {
    await settle();
    const ask = await idea(); await press(ask, "Nichts für mich");
    expect((await home()).hobby!.ask).toBeNull();
    for (let week = 1; week < 30; week += 1) expect((await home(addDays(TODAY, week * 7))).hobby!.free.key).not.toBe(ask.key);
  });
  it("wartet an einem vollen Tag, und wer auf das Fach tippt, bekommt sie trotzdem", async () => {
    await settle(); const ask = await idea();
    for (let n = 0; n < 5; n += 1) aufgaben.createTask({ title: `Sache ${n}`, day: TODAY, time: null });
    expect((await home()).hobby).toMatchObject({ ask: null, free: { key: ask.key } });
  });
  it("nimmt keinen vergangenen Tag und nichts Erfundenes", async () => {
    expect((await carryOut({ do: "hobby", step: { kind: "try", id: "schach", day: addDays(TODAY, -1) } })).ok).toBe(false);
    expect((await carryOut({ do: "hobby", step: { kind: "try", id: "fremd", day: TODAY } })).ok).toBe(false); expect(aufgaben.openTasks(TODAY)).toEqual([]);
  });
});
