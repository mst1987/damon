import { describe, expect, it } from "vitest";

import { checkTimes, EMPTY_BOOK, parseSteps, parseWorkCall, type StepWish, type WorkBook, type WorkCall } from "@/lib/arbeit-daten";
import { callNow, callsOn, MAX_CALLS } from "@/lib/arbeit-ruf";
import { sceneOf, toolsFor, type Turn } from "@/lib/arbeit-reden";
import { carry, dayOf, openOf, packing, tidy, usualOf } from "@/lib/arbeit-schritte";
import { workWish } from "@/lib/arbeit-verstehen";
import { clock, type WorkTimes } from "@/lib/arbeitstag";

/** Erfundene Zeiten. Der 12. Januar 2027 ist ein Dienstag. */
const TIMES: WorkTimes = { from: "07:30", to: "15:45", lunch: { at: "11:00", minutes: 45 }, meeting: { at: "12:00", minutes: 30 }, days: "12345", leave: 4 };
const book = (time: string, rest: Partial<WorkBook> = {}, day = "2027-01-12"): WorkBook => ({ ...EMPTY_BOOK, times: TIMES, now: { day, time }, ...rest });
const note = (text: string, time: string, day = "2027-01-12") => ({ day, time, text });
/** Tippt nacheinander und verstellt dabei die Uhr. */
function play(start: WorkBook, ...calls: [string, WorkCall][]): { book: WorkBook; text: string; ok: boolean } {
  return calls.reduce<{ book: WorkBook; text: string; ok: boolean }>((last, [time, call]) => { const said = carry({ ...last.book, now: { ...last.book.now, time } }, call); return { ok: said.ok, text: said.text, book: said.ok ? said.book : last.book }; }, { book: start, text: "", ok: true });
}
const step = (one: StepWish): WorkCall => ({ do: "step", step: one });
const later = (one: WorkBook, time: string): WorkBook => ({ ...one, now: { ...one.now, time } });
const labels = (one: WorkBook, turn: Turn | null = null) => sceneOf(one, turn)!.replies.map(({ label }) => label);
const word = step({ kind: "word", text: "GEHEIM-1" });

describe("Ein Tipp und was daraus wird", () => {
  it("15 Minuten länger, und der Weg zurück", () => {
    const more = play(book("09:00"), ["09:05", step({ kind: "longer", minutes: 15 })]);
    expect(more.text).toBe("Gut, bis 9:25. Der nächste Fokus wird dafür kürzer.");
    expect(dayOf(more.book)!.moment.block!.to).toBe("09:25");
    const back = play(more.book, ["09:06", { do: "undo" }]);
    expect(back.text).toBe("Zurückgenommen.");
    expect(dayOf(back.book)!.moment.block!.to).toBe("09:10");
  });
  it("was nicht geht, sagt er, und der Plan bleibt", () => {
    const said = play(book("15:35"), ["15:35", step({ kind: "longer", minutes: 15 })]);
    expect(said).toMatchObject({ ok: false, text: "Mehr passt nicht mehr hinein. Gleich ist Feierabend." });
    expect(said.book.steps).toEqual([]);
  });
  it("nach Feierabend und am Wochenende nimmt er keine Schritte an", () => {
    expect(carry(book("18:00"), word).ok).toBe(false);
    expect(carry(book("09:00", {}, "2027-01-16"), word).ok).toBe(false);
  });
  it("merkt sich, wie lange Claude meistens braucht", () => {
    expect(usualOf([])).toBe(5);
    const first = play(book("08:00"), ["08:00", step({ kind: "claude", minutes: 5 })], ["08:04", step({ kind: "more", minutes: 10 })], ["08:12", step({ kind: "done" })]);
    expect(first.book.usual).toEqual([12]);
    expect(usualOf([12, 3, 4, 40, 4])).toBe(4);
    expect(toolsFor({ usual: [12] })[0].call).toEqual(step({ kind: "claude", minutes: 12 }));
  });
  it("Claude ist nach dem Mittag kein Thema mehr", () => {
    const on = play(book("10:50"), ["10:50", step({ kind: "claude", minutes: 5 })]).book;
    expect(openOf(later(on, "10:55"), dayOf(on)!).claude).not.toBeNull();
    expect(openOf(later(on, "11:01"), dayOf(on)!).claude).toBeNull();
  });
  it("ein Urlaub, den das Jahr nicht mehr hergibt, geht nicht hinein", () => {
    const leave = (from: string, to: string): WorkCall => ({ do: "leave", leave: { from, to, part: "ganz", kind: "urlaub" } });
    const first = carry(book("09:00"), leave("2027-02-01", "2027-02-03"));
    expect(first).toMatchObject({ ok: true, text: "1. bis 3. Februar: 3 Tage Urlaub, 5 Tage frei." });
    if (!first.ok) return;
    expect(carry(first.book, leave("2027-03-01", "2027-03-02"))).toMatchObject({ ok: false, text: "1. bis 2. März wären 2 Tage. Übrig ist noch 1 Tag." });
    expect(carry(first.book, leave("2027-03-06", "2027-03-07"))).toMatchObject({ ok: false, text: "6. bis 7. März: Da hast du ohnehin frei." });
  });
  it("auswärts heisst am Abend davor: etwas einpacken", () => {
    const meals = [{ day: "2027-01-12", title: "Linsensuppe" }];
    expect(packing(book("15:35", { meals }))).toBeNull();
    const said = carry(book("15:35", { meals }), { do: "away", day: "2027-01-13", on: true });
    expect(said).toMatchObject({ ok: true, text: "Gut. Morgen bist du auswärts. Pack dir etwas von heute ein: Linsensuppe." });
    expect(packing(book("15:35", { away: ["2027-01-13"], meals: [{ day: "2027-01-12", title: "Reste: Linsensuppe" }] }))).toBe("Morgen bist du auswärts. Pack dir etwas zu essen ein.");
  });
});

describe("Was nicht liegen bleibt", () => {
  it("die Stichworte fürs Meeting gehen mit dem Meeting", () => {
    const one = book("11:50", { notes: { ...EMPTY_BOOK.notes, meeting: note("Filter fertig", "11:48") } });
    expect(tidy(one)).toBe(one);
    expect(tidy(later(one, "12:29")).notes.meeting?.text).toBe("Filter fertig");
    expect(tidy(later(one, "12:30")).notes.meeting).toBeNull();
    // Dauert das Meeting länger, liegen sie so lange da.
    const longer = play(later(one, "12:20"), ["12:20", step({ kind: "meeting", minutes: 50 })]).book;
    expect(tidy(later(longer, "12:45")).notes.meeting).not.toBeNull();
  });
  it("der Satz für morgen wartet, bis der nächste Arbeitstag vorbei ist", () => {
    const friday = { ...EMPTY_BOOK.notes, morgen: note("Erst den leeren Fall", "15:35", "2027-01-15") };
    const on = (day: string, time: string) => tidy(book(time, { notes: friday }, day)).notes.morgen !== null;
    expect([on("2027-01-15", "18:00"), on("2027-01-17", "12:00"), on("2027-01-18", "07:31"), on("2027-01-18", "15:45")]).toEqual([true, true, true, false]);
  });
});

describe("Was Damon sagt", () => {
  it("fragt ohne feste Zeiten nicht drauflos", () => expect(sceneOf({ ...book("09:00"), times: null })).toBeNull());
  it("morgens liegt der Satz von gestern da", () => {
    const scene = sceneOf(book("07:31", { notes: { ...EMPTY_BOOK.notes, morgen: note("Test fehlt noch", "15:31", "2027-01-11") } }))!;
    expect(scene).toMatchObject({ say: "Morgen! Das hast du dir hingelegt.", card: { note: { by: "Von dir, gestern um 15:31", text: "Test fehlt noch" } }, tools: false });
    expect(scene.replies.map(({ label }) => label)).toEqual(["Los geht’s", "Ich hab einen Termin"]);
  });
  it("mitten im Fokus schweigt er, nur die drei Tasten liegen da", () => {
    const scene = sceneOf(play(book("07:31"), ["07:31", step({ kind: "hello" })], ["07:32", word]).book && later(play(book("07:31"), ["07:31", step({ kind: "hello" })], ["07:32", word]).book, "08:33"))!;
    expect(scene).toMatchObject({ say: null, tools: true, doing: "tippt", card: { big: "40", unit: "Minuten", name: "GEHEIM-1", then: "Um 9:10 Pause" } });
    expect(toolsFor({ usual: [] }).map(({ label }) => label)).toEqual(["Claude arbeitet", "Ich hänge fest", "Werde gebraucht"]);
  });
  it("vor dem Mittag, vor dem Meeting und am Ende fragt er, sonst nicht", () => {
    const ready = { steps: [{ kind: "hello", at: "07:31" }] } satisfies Partial<WorkBook>;
    expect(sceneOf(book("10:56", ready))!.say).toBe("Gleich Mittag. Wo steigst du nachher wieder ein?");
    expect(sceneOf(book("10:40", ready))!.say).toBeNull();
    expect(sceneOf(book("11:50", ready))!.say).toBe("Fang nichts Großes an. Was erzählst du gleich im Meeting?");
    expect(sceneOf(book("15:31", ready))!.say).toBe("Wo geht es morgen weiter?");
    // Am Freitag geht es am Montag weiter.
    expect(sceneOf(book("15:31", ready, "2027-01-15"))!.say).toBe("Wo geht es am Montag weiter?");
    // Einmal weggetippt, fragt er nicht wieder.
    expect(sceneOf(book("11:50", ready), null, ["meeting 2027-01-12"])!.say).toBeNull();
  });
  it("nach dem Mittag liegt da, wo man war", () => {
    const notes = { ...EMPTY_BOOK.notes, nachher: note("Beim Testen", "10:57") };
    expect(sceneOf(book("12:31", { notes, steps: [{ kind: "hello", at: "07:31" }] }))).toMatchObject({ say: "Da warst du:", card: { note: { text: "Beim Testen" } } });
  });
  it("mittags sagt er, was es gibt", () => {
    const meals = [{ day: "2027-01-12", title: "Linsensuppe" }], steps = [{ kind: "hello" as const, at: "07:31" }];
    expect(sceneOf(book("11:01", { meals, steps }))!.say).toBe("Mittag! Heute gibt es Linsensuppe.");
    expect(sceneOf(book("11:01", { meals, steps, away: ["2027-01-12"] }))!.say).toBe("Mittag! Lass den Rechner kurz allein.");
  });
  it("wird man gebraucht, hält er die Stelle", () => {
    const one = book("08:00", { steps: [{ kind: "hello", at: "07:31" }] });
    expect(sceneOf(one, { at: "needed" })!.say).toBe("Kann das bis 9:10 warten?");
    const gone = play(one, ["08:01", step({ kind: "hold", was: "testen" })]).book;
    expect(sceneOf(gone)).toMatchObject({ card: { big: "Halt", name: "Du warst beim Testen" }, doing: "haelt" });
    expect(play(gone, ["08:20", step({ kind: "back" })]).text).toBe("Da warst du: beim Testen.");
  });
  it("bietet nur an, was geht", () => {
    expect(labels(book("08:30"), { at: "more" })).toContain("15 Minuten länger");
    expect(labels(book("11:50"), { at: "more" })).not.toContain("15 Minuten länger");
    expect(labels(book("15:10"), { at: "until", from: "15:10" })).toEqual(["Bis 15:30", "Zurück"]);
  });
  it("jede Antwort führt irgendwohin, den ganzen Tag lang", () => {
    const turns: (Turn | null)[] = [null, { at: "more" }, { at: "when" }, { at: "until", from: "10:00" }, { at: "word" }, { at: "write", what: "meeting" }, { at: "needed" }, { at: "where" }, { at: "stuck" }, { at: "asked" }, { at: "waiting" }, { at: "tomorrow" }];
    for (let minute = 450; minute < 945; minute += 9) for (const turn of turns) {
      const one = book(clock(minute), { steps: [{ kind: "hello", at: "07:30" }] }), scene = sceneOf(one, turn)!;
      expect(scene.card).not.toBeNull();
      if (turn) expect(scene.replies.length).toBeGreaterThan(0);
      for (const { call } of scene.replies) if (call) { expect(parseWorkCall(call)).toEqual(call); expect(carry(one, call)).toMatchObject({ ok: true }); }
    }
  });
  it("auch ein Tag voller Tipps bleibt ein ganzer Tag mit zwei Reviews", () => {
    let seed = 1; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = <T>(list: readonly T[]) => list[Math.floor(chance() * list.length)];
    for (let run = 0; run < 20; run += 1) {
      let one = book("07:30");
      for (let minute = 450; minute < 940; minute += Math.ceil(chance() * 50)) {
        one = later(one, clock(minute));
        const turn = pick<Turn | null>([null, null, { at: "more" }, dayOf(one)!.moment.block?.kind === "appointment" ? null : { at: "until", from: one.now.time }, { at: "needed" }, { at: "waiting" }]), calls = sceneOf(one, turn)!.replies.flatMap(({ call }) => (call && !(call.do === "step" && call.step.kind === "finish") ? [call] : []));
        if (calls.length === 0) continue;
        const said = carry(one, pick(calls)); expect(said.ok).toBe(true); if (said.ok) one = said.book;
        const { blocks } = dayOf(one)!;
        expect(blocks.slice(1).map(({ from }) => from)).toEqual(blocks.slice(0, -1).map(({ to }) => to));
        expect(blocks.at(-1)!.to).toBe("15:45");
        expect(blocks.filter(({ kind }) => kind === "reviews").length).toBeGreaterThanOrEqual(2);
      }
    }
  }, 30_000);
  it("ausserhalb der Arbeitszeit fängt er nicht davon an", () => {
    const rest: [WorkBook, string, string][] = [[book("15:45"), "Feierabend", "Bis morgen."], [book("18:00", {}, "2027-01-15"), "Feierabend", "Bis Montag."], [book("10:00", {}, "2027-01-16"), "Wochenende", "Frei bis 17. Januar."], [book("10:00", { leave: [{ from: "2027-01-12", to: "2027-01-15", part: "ganz", kind: "urlaub" }] }), "Urlaub", "Frei bis 17. Januar."]];
    for (const [one, name, then] of rest) expect(sceneOf(one, { at: "stuck" })).toEqual({ say: null, card: { name, then, tone: "ruhig" }, replies: [], tools: false, doing: "weg" });
  });
});

describe("Was am Handy ankommt", () => {
  const day = (rest: Partial<WorkBook> = {}) => callsOn(book("07:30", rest));
  it("höchstens sechs am Tag, und nur die vor dem Meeting darf brummen", () => {
    expect(day().map(({ key, time, loud }) => `${time} ${key}${loud ? " laut" : ""}`)).toEqual(["07:30 start", "09:10 pause-1", "11:00 mittag", "11:55 meeting laut", "13:30 pause-2", "15:30 abschluss"]);
    const busy = day({ steps: [{ kind: "remind", at: "08:00", due: "10:15" }] });
    expect(busy.length).toBeLessThanOrEqual(MAX_CALLS);
    expect(busy.some(({ key }) => key.startsWith("gebraucht"))).toBe(true);
    expect(busy.filter(({ loud }) => loud).map(({ key }) => key)).toEqual(["meeting"]);
  });
  it("kein Stichwort und kein Satz steht darin", () => {
    const secret = "GEHEIM-1", all = callsOn(play(book("07:31", { notes: { morgen: note(secret, "15:00", "2027-01-11"), nachher: note(secret, "07:30"), meeting: note(secret, "07:30") } }), ["07:31", step({ kind: "word", text: secret })], ["07:40", step({ kind: "remind", due: "09:10" })]).book);
    expect(all.length).toBeGreaterThan(3);
    expect(JSON.stringify(all)).not.toContain(secret);
  });
  it("jede kommt einmal und zu ihrer Zeit, danach lohnt sie nicht mehr", () => {
    expect(callNow(book("11:55"), () => false)?.key).toBe("meeting");
    expect(callNow(book("11:55"), (key) => key === "meeting")).toBeNull();
    expect(callNow(book("11:59"), () => false)).toBeNull();
  });
  it("rückt etwas, rückt die Nachricht mit; frei heisst keine", () => {
    expect(day({ steps: [{ kind: "longer", at: "09:05", minutes: 15 }] }).find(({ key }) => key === "pause-1")?.time).toBe("09:25");
    expect(callsOn(book("09:00", {}, "2027-01-16"))).toEqual([]);
    expect(callsOn({ ...book("09:00"), times: null })).toEqual([]);
  });
});

describe("Prüfen, was von aussen kommt", () => {
  it("lässt nur durch, was es gibt", () => {
    expect(parseWorkCall({ do: "step", step: { kind: "longer", minutes: 9999 } })).toBeNull();
    expect(parseWorkCall({ do: "step", step: { kind: "hold", was: "toString" } })).toBeNull();
    expect(parseWorkCall({ do: "leave", leave: { from: "2027-02-03", to: "2027-02-01", part: "ganz", kind: "urlaub" } })).toBeNull();
    expect(parseWorkCall({ do: "step", step: { kind: "word", text: `  ${"x".repeat(99)}\n` } })).toEqual(step({ kind: "word", text: "x".repeat(40) }));
    expect(parseWorkCall(null)).toBeNull();
    expect(parseSteps("kein JSON")).toEqual([]);
    expect(parseSteps('[{"kind":"hello"},{"kind":"hello","at":"07:31"}]')).toEqual([{ kind: "hello", at: "07:31" }]);
  });
  it("feste Zeiten: Was nicht passt, steht in einem Satz da", () => {
    expect(checkTimes(TIMES)).toEqual({ ok: true, times: TIMES });
    expect(checkTimes({ ...TIMES, to: "08:00" })).toEqual({ ok: false, error: "Der Feierabend liegt zu nah am Anfang." });
    expect(checkTimes({ ...TIMES, meeting: { at: "11:30", minutes: 30 } })).toEqual({ ok: false, error: "Mittag und Meeting liegen übereinander." });
    expect(checkTimes({ ...TIMES, days: "" })).toEqual({ ok: false, error: "An welchen Tagen arbeitest du?" });
  });
});

describe("Getippte Sätze", () => {
  const now = { day: "2026-03-10", time: "10:00" }, leave = (from: string, to: string, rest = {}) => ({ do: "leave", leave: { from, to, part: "ganz", kind: "urlaub", ...rest } });
  it.each([
    ["morgen bin ich im Büro", { do: "away", day: "2026-03-11", on: true }], ["Heute auswärts", { do: "away", day: "2026-03-10", on: true }], ["Donnerstag bin ich beim Kunden", { do: "away", day: "2026-03-12", on: true }],
    ["morgen doch zu Hause", { do: "away", day: "2026-03-11", on: false }], ["Urlaub vom 3. bis 7. Mai", leave("2026-05-03", "2026-05-07")], ["Urlaub 24.12. - 2.1.", leave("2026-12-24", "2027-01-02")],
    ["morgen nachmittag frei", leave("2026-03-11", "2026-03-11", { part: "nachmittag" })], ["Ich bin heute krank", leave("2026-03-10", "2026-03-10", { kind: "krank" })], ["krank bis Freitag", leave("2026-03-10", "2026-03-13", { kind: "krank" })],
  ])("%s", (text, call) => expect(workWish(text, now)).toEqual(call));
  it.each(["morgen Büro aufräumen", "morgen im Büro anrufen", "Urlaub buchen", "Krankenkasse anrufen", "wann habe ich Urlaub?", "Morgen Arzt", "ins Büro fahren"])("%s bleibt eine Aufgabe", (text) => expect(workWish(text, now)).toBeNull());
});
