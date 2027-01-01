import { describe, expect, it } from "vitest";

import { dayCard } from "@/lib/karte";
import type { PlanItem } from "@/lib/plan";

const now = { day: "2027-01-07", time: "14:00" };
const item = (title: string, time: string | null = null): PlanItem => ({
  id: title, source: "damon", title, day: now.day, time, routine: false,
});
const card = (open: PlanItem[], over: { doneCount?: number; closed?: boolean; tip?: string } = {}) =>
  dayCard({ open, doneCount: 0, closed: false, now, ...over });

describe("Heute-Karte", () => {
  it("zeigt, was ansteht und was danach kommt", () => {
    expect(card([item("Müll", "14:05")])).toMatchObject({ title: "14:05 Müll", text: "Danach ist frei.", item: { id: "Müll" } });
    expect(card([item("Müll", "14:05"), item("Bad"), item("Post")])?.text).toBe("Danach Bad und Post.");
  });

  it("nennt sonst nur, wie viel offen ist, und den Tipp für den Tag", () => {
    expect(card([item("Müll", "18:00"), item("Bad")], { tip: "Ab etwa 16 Uhr regnet es." })).toEqual({
      title: "Heute noch 2 Dinge", text: "Ab etwa 16 Uhr regnet es.", item: null,
    });
    expect(card(["a", "b", "c", "d", "e"].map((title) => item(title)))?.text).toBe("a, b und 3 weitere.");
  });

  it("bleibt ohne Plan und ohne Tipp ganz weg und feiert am Ende kurz", () => {
    expect(card([])).toBeNull();
    expect(card([], { tip: "Morgen ist Sonntag." })).toMatchObject({ title: "Heute steht nichts an", text: "Morgen ist Sonntag." });
    expect(card([], { doneCount: 3 })).toMatchObject({ title: "Alles geschafft", item: null });
    expect(card([item("x")], { closed: true })?.title).toBe("Feierabend");
  });
});
