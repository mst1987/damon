import { describe, expect, it } from "vitest";

import { IDEAS } from "@/lib/hobby-ideen";
import { ideaRemark, SPORT_QUESTION, shelfRemark, verdictRemark, whenToTry } from "@/lib/hobby-regeln";
import { leads, meaningOf, topicOf } from "@/wohnung/sinn";
import type { HomeState, Slip } from "@/wohnung/vertrag";
import { aboutShelf, aboutSlip, greeting } from "@/wohnung/worte";

const NOW = { day: "2027-01-07", time: "12:00" };
const slip = (title: string, more: Partial<Slip> = {}): Slip => ({ id: `damon:${title}`, title, head: "", note: "", picture: { kind: "aufgabe", name: "aufgabe" }, tone: "#fff", day: NOW.day, time: null, done: false, late: false, routine: false, area: "hobby", can: ["done", "later", "move", "remove"], ...more });
const home = (more: Partial<HomeState> = {}): HomeState => ({
  now: NOW, closed: false, today: [], later: [], blocks: [], due: null, calendar: [], shopping: { status: "da", reason: "", open: [], cart: [], usual: [] }, routines: [],
  streak: { weeks: 0, done: 0, due: 0, grid: [] }, remarks: [], talk: { ready: false, reason: "" }, focus: null, room: "gaming", ...more,
});
const idea = IDEAS[0], free = (planned: { title: string; day: string | null } | null = null) => shelfRemark({ verdict: null, idea: planned ? null : idea, planned }, NOW.day);

describe("Im Hobbyraum", () => {
  it("sagt er, wie viele Wochen es sind, was heute fehlt und wann der nächste Spieleabend ist", () => {
    const loose = slip("Laufen", { id: "hobby:laufen", day: null, week: { done: 0, goal: 2 } });
    expect(greeting(home({ routines: [loose] }), "gaming").text).toBe("Diese Woche fängt eine neue Serie an. Heute ist frei.");
    expect(greeting(home({ today: [slip("Dehnen")], streak: { weeks: 1, done: 1, due: 1, grid: [] } }), "gaming").text).toBe("1 Woche in Folge. Heute fehlt noch: Dehnen.");
    expect(greeting(home({ today: [slip("Dehnen", { done: true })], later: [slip("Spieleabend", { day: "2027-01-09", time: "19:00" })], streak: { weeks: 4, waits: true, done: 1, due: 1, grid: [] } }), "gaming").text)
      .toBe("4 Wochen. Letzte fiel aus, diese zählt wieder. Für heute ist alles geschafft. Am Samstag um 19:00 steht „Spieleabend“ an.");
  });
  it("bietet er die Idee an, wenn es diese Woche noch eine gibt", () => {
    const shelf = { shelf: {}, ask: null, club: null }, labels = (more: Partial<HomeState>) => greeting(home(more), "gaming").answers.map(({ label }) => label);
    expect(labels({ hobby: { ...shelf, free: free() } })).toContain("Hast du eine Idee?"); expect(labels({ hobby: { ...shelf, free: free({ title: "Schach", day: null }) } })).not.toContain("Hast du eine Idee?"); expect(labels({})).not.toContain("Hast du eine Idee?");
  });
  it("gibt das helle Fach immer eine Antwort", () => {
    expect(aboutShelf(free())).toEqual({ text: ideaRemark(idea).text, answers: ideaRemark(idea).replies });
    const planned = aboutShelf(free({ title: "Schach", day: "2027-01-09" })); expect(planned.text).toBe("Schach steht für Samstag, 9. Januar im Plan."); expect(planned.answers.map(({ label }) => label)).toEqual(["Mir fällt etwas ein", "Gut so"]);
  });
  it("sagen die Zeichen, was eine Antwort tut", () => {
    const senses = (answers: Parameters<typeof leads>[0]) => answers.map((answer) => meaningOf(answer, answers).sense);
    expect(senses(ideaRemark(idea).replies)).toEqual(["yes", "skip", "no"]); expect(leads(ideaRemark(idea).replies)).toBe(true); expect(topicOf(ideaRemark(idea).replies, home())).toBe("idea");
    expect(senses(verdictRemark(idea, true).replies)).toEqual(["yes", "fine", "no", "skip"]);
    // Kein Sport ist wichtiger als der andere.
    expect(leads(SPORT_QUESTION.replies)).toBe(false); expect(senses(SPORT_QUESTION.replies).at(-1)).toBe("no");
    expect(meaningOf(whenToTry(idea, NOW.day).replies[0])).toEqual({ sense: "day", day: NOW.day });
  });
  it("heisst ein Hobby ohne feste Tage nicht Routine", () => {
    const labels = (one: Slip) => aboutSlip(one, "gaming", NOW).answers.map(({ label }) => label);
    expect(labels(slip("Laufen", { id: "hobby:laufen", day: null, can: ["done", "remove"], week: { done: 0, goal: 1 } }))).toContain("Aus dem Regal");
    expect(labels(slip("Laufen", { id: "routine:1", routine: true, can: ["done", "remove"] }))).toContain("Routine beenden");
  });
});
