import { describe, expect, it } from "vitest";

import { dayCard } from "@/lib/karte";
import type { PlanItem } from "@/lib/plan";

const now = { day: "2027-01-07", time: "14:00" };
const item = (title: string, time: string | null = null): PlanItem => ({
  id: title, source: "damon", title, day: now.day, time, routine: false,
});
const card = (open: PlanItem[], doneCount = 0, closed = false) => dayCard({ open, doneCount, closed, now });

describe("Heute-Karte", () => {
  it("zeigt das Nächste und was danach kommt", () => {
    expect(card([item("Müll", "14:05")])).toMatchObject({ title: "14:05 Müll", text: "Danach ist frei." });
    expect(card([item("Müll", "14:05"), item("Bad"), item("Post")])?.text).toBe("Danach Bad und Post.");
    expect(card(["a", "b", "c", "d", "e"].map((title) => item(title)))?.text).toBe("Danach b, c und 2 weitere.");
  });

  it("bleibt ohne Plan ganz weg und feiert am Ende kurz", () => {
    expect(card([])).toBeNull();
    expect(card([], 3)).toMatchObject({ title: "Alles geschafft", item: null });
    expect(card([item("x")], 0, true)?.title).toBe("Feierabend");
  });
});
