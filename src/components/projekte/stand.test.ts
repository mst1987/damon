import { describe, expect, it } from "vitest";

import { backText, beside, cameBack, groupsOf, headOf, homeOf, sceneFrom, shownIn, signOf, startOf, ticketsIn, typingFor, waitsIn, withMore } from "@/components/projekte/stand";
import { PROJECT_IDS } from "@/lib/projekte";
import type { Board } from "@/lib/tickets";
import type { Ticket, TicketState } from "@/lib/tickets-regeln";

const now = { day: "2027-01-07", time: "12:00" }, LATER = "2027-01-09";
const ticket = (id: string, state: TicketState, more: Partial<Ticket> = {}): Ticket => ({ id, state, project: "tbc", title: `Ticket ${id}`, what: "Als Bild.", done: ["Es ist da"], size: "klein", since: "2027-01-07 11:00", question: null, choices: [], reason: null, link: null, until: null, live: false, stoppable: false, log: [], changes: [], ...more });
const board = (...tickets: Ticket[]): Board => ({ now, tickets, probe: true });
const STATES: readonly TicketState[] = ["entwurf", "wartet", "abgeschickt", "arbeit", "frage", "testen", "gescheitert", "uebergabe", "drin", "haengt"];
const YOURS: readonly TicketState[] = ["entwurf", "frage", "testen", "gescheitert", "haengt"];

describe("was wohin gehört", () => {
  it("legt ein Ticket ohne Projekt zu Damon", () => {
    const loose = ticket("a", "entwurf", { project: null });
    expect(homeOf(loose)).toBe("damon");
    expect(ticketsIn(board(loose, ticket("b", "entwurf")), "damon")).toEqual([loose]);
  });
  it("zeigt das gelbe Zeichen genau dann, wenn der Nutzer dran ist", () => {
    for (const state of STATES) expect(signOf(ticket("a", state), now.day) !== null, state).toBe(YOURS.includes(state));
    expect(signOf(ticket("a", "testen", { until: LATER }), now.day)).toBeNull();
    expect(signOf(ticket("a", "testen", { until: now.day }), now.day)).toBe("testen");
  });
  it("ordnet jedes Ticket in genau eine Gruppe und lässt leere weg", () => {
    const all = [...STATES.map((state) => ticket(state, state)), ticket("ruht", "frage", { until: LATER })], groups = groupsOf(board(...all), "tbc");
    expect(groups.map(({ kind }) => kind)).toEqual(["du", "weg", "liegt", "fertig"]);
    expect(groups.flatMap(({ list }) => list.map(({ id }) => id)).sort()).toEqual(all.map(({ id }) => id).sort());
    expect(groups.find(({ kind }) => kind === "liegt")!.list.map(({ id }) => id)).toEqual(["ruht"]);
    expect(groupsOf(board(ticket("a", "drin")), "tbc").map(({ kind }) => kind)).toEqual(["fertig"]);
    expect(groupsOf(board(), "tbc")).toEqual([]);
  });
  it("zählt je Projekt nur, was auf den Nutzer wartet", () => {
    const some = board(ticket("a", "frage"), ticket("b", "arbeit"), ticket("c", "testen", { until: LATER }), ticket("d", "testen", { project: "event" }));
    expect(PROJECT_IDS.map((id) => waitsIn(some, id))).toEqual([1, 1, 0]);
  });
  it("öffnet das gewählte Ticket, und das oberste, wenn es nicht mehr da ist", () => {
    const some = board(ticket("a", "frage"), ticket("b", "arbeit"));
    expect(shownIn(some, "tbc", "b")?.id).toBe("b"); expect(shownIn(some, "tbc", "weg")?.id).toBe("a"); expect(shownIn(some, "tbc", undefined)?.id).toBe("a");
    expect(shownIn(some, "event", "a")).toBeNull();
  });
  it("fängt beim ersten Projekt an, in dem etwas wartet, sonst vorn", () => {
    expect(startOf(board(ticket("a", "arbeit"), ticket("b", "frage", { project: "event" })))).toBe("event");
    expect(startOf(board())).toBe(PROJECT_IDS[0]);
    for (const id of PROJECT_IDS) expect(beside(id)).toEqual(PROJECT_IDS.filter((one) => one !== id));
  });
});

describe("was auf den gezeichneten Schirmen steht", () => {
  const view = { open: true, covers: false };
  it("zeigt auf dem grossen das gewählte Ticket, auf den schmalen das oberste", () => {
    const scene = sceneFrom(board(ticket("a", "frage"), ticket("b", "arbeit"), ticket("c", "testen", { project: "event" }), ticket("d", "frage", { project: "event" })), "tbc", "b", view);
    expect(scene).toMatchObject({ active: "tbc", ...view }); expect(scene.projects.map(({ id }) => id)).toEqual(PROJECT_IDS);
    expect(scene.projects[0]).toEqual({ id: "tbc", waits: 1, next: { title: "Ticket b", state: "bei Claude", sign: null }, rows: ["du", "weg"] });
    expect(scene.projects[1]).toMatchObject({ waits: 2, next: { title: "Ticket c", sign: "testen" } });
    expect(scene.projects[2]).toEqual({ id: "damon", waits: 0, next: null, rows: [] });
  });
  it("zeigt Fertiges nur auf dem grossen", () => {
    const done = board(ticket("a", "drin"), ticket("b", "drin", { project: "event" })), { projects } = sceneFrom(done, "tbc", undefined, view);
    expect(projects[0].next?.title).toBe("Ticket a"); expect(projects[1]).toMatchObject({ next: null, rows: ["fertig"] });
  });
});

describe("die Zeile über dem Titel", () => {
  it("sagt erst „online“, wenn es so ist", () => {
    for (const state of STATES) expect(headOf(ticket("a", state), now), state).not.toMatch(/^Online/);
    expect(headOf(ticket("a", "drin"), now)).toBe("Übernommen, noch nicht online, seit 1 Std.");
    expect(headOf(ticket("a", "drin", { live: true }), now)).toBe("Online, seit 1 Std.");
    expect(headOf(ticket("a", "haengt", { live: true }), now)).toBe("Ging nicht online"); expect(headOf(ticket("a", "haengt"), now)).toBe("Ließ sich nicht übernehmen");
  });
  it("beugt die Zeit richtig", () => {
    for (const [since, text] of [["2027-01-07 11:59", "gerade eben"], ["2027-01-07 11:45", "seit 15 Min."], ["2027-01-06 11:00", "seit 1 Tag"], ["2027-01-04 11:00", "seit 3 Tagen"], ["2026-12-20 11:00", "seit 2 Wochen"]]) expect(headOf(ticket("a", "arbeit", { since }), now)).toBe(`Claude arbeitet daran, ${text}`);
  });
  it("unterscheidet, ob sich die Übergabe noch aufhalten lässt", () => {
    const head = (live: boolean, stoppable: boolean) => headOf(ticket("a", "uebergabe", { live, stoppable }), now);
    expect([head(true, true), head(false, true), head(true, false), head(false, false)]).toEqual(["Geht gleich online", "Wird gleich übernommen", "Ist unterwegs und gleich online", "Wird gerade übernommen"]);
  });
  it("sagt beim Entwurf, ob noch etwas fehlt", () => {
    expect(headOf(ticket("a", "entwurf"), now)).toBe("Wartet auf deine Freigabe");
    for (const more of [{ done: [] }, { project: null }]) expect(headOf(ticket("a", "entwurf", more), now)).toBe("Da fehlt noch etwas");
  });
});

describe("was mit dem Getippten geschieht", () => {
  it("warnt genau dann, wenn es an Claude hinausgeht", () => {
    for (const state of STATES) { const { does, hinaus } = typingFor(ticket("a", state)); expect(hinaus, state).toBe(["frage", "testen", "haengt"].includes(state)); expect(hinaus, state).toBe(does === "antwort" || does === "nacharbeit"); }
  });
  it("macht ohne Ticket und bei Laufendem ein neues daraus", () => {
    for (const one of [null, ticket("a", "arbeit"), ticket("a", "uebergabe"), ticket("a", "drin")]) expect(typingFor(one).does).toBe("neu");
    for (const state of ["entwurf", "gescheitert"] as const) expect(typingFor(ticket("a", state)).does).toBe("dazu");
  });
  it("hängt Sätze mit genau einem Punkt an", () => {
    expect(withMore("Als Bild", "mit Namen")).toBe("Als Bild. mit Namen.");
    expect(withMore("Geht das? ", " Ja! ")).toBe("Geht das? Ja!");
  });
});

describe("was von Claude zurück ist", () => {
  it("meldet nur, was vorher unterwegs war", () => {
    const before = board(ticket("a", "arbeit"), ticket("b", "arbeit"), ticket("c", "testen"), ticket("d", "uebergabe"), ticket("e", "wartet"));
    // b läuft noch, c lag schon da, e wurde angehalten und ist wieder Entwurf, f ist neu.
    const after = board(ticket("a", "frage"), ticket("b", "arbeit"), ticket("c", "testen"), ticket("d", "drin"), ticket("e", "entwurf"), ticket("f", "testen"));
    expect(cameBack(before, after).map(({ id }) => id)).toEqual(["a", "d"]); expect(cameBack(after, after)).toEqual([]);
  });
  it("sagt dazu, wie es ausging", () => {
    const text = (state: TicketState, live = false) => backText(ticket("a", state, { live }));
    expect(text("frage")).toBe("„Ticket a“ ist zurück, Claude fragt etwas."); expect(text("testen")).toBe("„Ticket a“ ist fertig zum Testen."); expect(text("gescheitert")).toBe("„Ticket a“ ging leider nicht.");
    expect(text("drin", true)).toBe("„Ticket a“ ist online."); expect(text("drin")).toBe("„Ticket a“ ist übernommen, aber noch nicht online.");
    expect(text("haengt", true)).toBe("„Ticket a“ ging nicht online."); expect(text("haengt")).toBe("„Ticket a“ ließ sich nicht übernehmen.");
  });
});
