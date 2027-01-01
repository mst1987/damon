import { describe, expect, it } from "vitest";

import type { PlanItem } from "@/lib/plan";
import { linesFor, salute } from "@/lib/tipps";
import type { Suggestion } from "@/lib/vorschlag";
import type { Hour } from "@/lib/wetter-regeln";

const DO = "2027-01-07";
const FR = "2027-01-08";
const SA = "2027-01-09";

const item = (title: string, time: string | null = null, day = DO, source: PlanItem["source"] = "haushalt"): PlanItem =>
  ({ id: title, source, title, day, time, routine: false });
const hours = (day: string, rain: readonly number[] = []): Hour[] =>
  Array.from({ length: 24 }, (_, hour) => ({
    day, time: `${String(hour).padStart(2, "0")}:00`, temp: 6, rain: rain.includes(hour) ? 1 : 0, gust: 10, code: 3,
  }));
const suggestion = (id: string): Suggestion => ({
  key: `planen:haushalt:${id}`, text: `„${id}“ liegt. Heute um 11:00?`, accept: "Ja, um 11:00",
  action: { kind: "planen", source: "haushalt", id, time: "11:00" },
});

type Input = Parameters<typeof linesFor>[0];
const lines = (time: string, over: Partial<Input> = {}, day = DO) =>
  linesFor({ now: { day, time }, open: [], later: [], doneCount: 0, shopping: 0, meals: [], weather: null, suggestions: [], ideas: [], claude: false, ...over });
const texts = (...args: Parameters<typeof lines>) => lines(...args).map(({ text }) => text);
const keys = (...args: Parameters<typeof lines>) => lines(...args).map(({ key }) => key);

describe("Dein Tag", () => {
  it("steht morgens vorn: Wetter, das Nächste mit Uhrzeit, Essen", () => {
    const open = [item("Paket", "18:30"), item("Bad")];
    expect(texts("08:00", { open, weather: hours(DO), meals: [{ day: DO, title: "Lasagne" }] })[0]).toBe(
      "Es bleibt trocken bei höchstens 6 Grad. Bis 18:30 steht nichts Festes an. Zu essen gibt es Lasagne."
    );
  });

  it("macht später Platz für Vorschläge", () => {
    const over = { open: [item("Bad", null, "2027-01-03")], suggestions: [suggestion("Bad")] };
    expect(keys("08:00", over)).toEqual(["tag", "planen:haushalt:Bad"]);
    expect(keys("14:00", over)).toEqual(["planen:haushalt:Bad", "tag"]);
  });

  it("nennt Aufgaben aus dem Haushalt nicht von sich aus", () => {
    const open = [item("Papiertonne", "18:30"), item("Bad", null, "2027-01-03")];
    for (const time of ["01:20", "08:00", "13:00"]) expect(texts(`${time}`, { open }).join()).not.toMatch(/Papiertonne|Bad/);
  });

  it("weiss auch an leeren Tagen etwas zu sagen", () => {
    expect(lines("09:00")[0]).toMatchObject({ text: "Heute steht nichts an.", link: { href: "/chat" } });
    expect(lines("16:00", { claude: true }).at(-1)).toMatchObject({ key: "mehr", link: { href: "/chat?frage=ideen" } });
    for (const time of ["00:30", "05:00", "11:00", "17:30", "19:30", "23:50"]) expect(lines(time).length).toBeGreaterThan(0);
  });
});

it("sagt alles auch in zwei, drei Wörtern, damit es in die kleine Blase passt", () => {
  const over: Partial<Input> = {
    open: [item("Altglas"), item("Paket", "09:00"), item("Zug", "18:30")], later: [item("Zahnarzt", "11:00", FR)], shopping: 4, claude: true,
    meals: [{ day: FR, title: "Curry" }], suggestions: [suggestion("Bad")], ideas: [{ id: 1, text: "Eine lange Idee.", reason: null, action: { kind: "tipp" } } as unknown as Input["ideas"][number]],
  };
  // Ein gewöhnlicher Tag, Samstag, Neujahr, Heiligabend, Karneval, Rosenmontag und die Zeitumstellung.
  const days = [DO, SA, "2027-01-01", "2027-12-24", "2027-02-04", "2027-02-08", "2027-03-27"];
  const said = days.flatMap((day) => ["01:00", "08:00", "12:00", "15:00", "20:00"].flatMap((time) =>
    [{}, over, { weather: hours(day, [16, 17]) }, { weather: hours(day) }, { doneCount: 2 }].flatMap((more) => lines(time, more, day))));
  expect(new Set(said.map(({ key }) => key)).size).toBeGreaterThan(12);
  for (const { short, text } of said) {
    expect([text, short.length > 3 && short.length <= 23]).toEqual([text, true]);
    expect(short).not.toMatch(/\.$/);
  }
});

describe("Nachts und abends", () => {
  it("wünscht Damon eine gute Nacht und sagt, wann es losgeht", () => {
    expect(texts("01:20")).toEqual(["Heute hast du keine festen Termine. Schlaf gut."]);
    expect(texts("01:20", { open: [item("Zug", "07:10")] })[0]).toBe("Um 07:10 geht es los. Schlaf gut.");
    expect(texts("01:20", { open: [item("Paket", "18:30")] })[0]).toBe("Bis 18:30 steht nichts Festes an. Schlaf gut.");
  });

  it("fragt ab fünf nach dem, was heute ohne Uhrzeit dran war, und schlägt es dann nicht noch einmal vor", () => {
    const over = { open: [item("Bad")], suggestions: [suggestion("Bad")] };
    expect(keys("16:59", over)).toEqual(["planen:haushalt:Bad", "tag"]);
    expect(lines("17:00", over)[0]).toMatchObject({ kind: "frage", text: "„Bad“ ist für heute geplant. Schon erledigt?" });
    expect(keys("17:00", over)).toEqual(["frage:haushalt:Bad", "tag"]);
  });

  it("fragt nach, wenn eine Uhrzeit lange vorbei ist", () => {
    expect(lines("13:00", { open: [item("Zahnarzt", "09:00")] })[0]).toMatchObject({ kind: "frage", text: "„Zahnarzt“ war um 09:00 dran. Schon erledigt?" });
  });

  it("schaut abends auf morgen", () => {
    const later = [item("Müll", "07:00", FR), item("Betten", null, FR), item("Keller", "06:00", SA)];
    expect(texts("20:00", { later, weather: [...hours(DO), ...hours(FR, [7, 8])] })[0]).toBe("Morgen geht es um 07:00 mit „Müll“ los. Früh regnet es.");
    expect(texts("20:00", { later: later.slice(1) })[0]).toBe("Für morgen ist eine Sache geplant, ohne feste Uhrzeit.");
  });

  it("freut sich, wenn alles erledigt ist", () => {
    expect(lines("15:00", { doneCount: 3 })[0]).toMatchObject({ key: "geschafft", link: { href: "/abend" } });
    expect(texts("15:00", { doneCount: 3 })[0]).toContain("3 Dinge sind erledigt");
  });
});

describe("Läden und Kalender", () => {
  it("sagt an Feiertagen, wann es wieder etwas gibt", () => {
    expect(texts("10:00", { shopping: 6 }, "2027-01-01")).toContain("Heute ist Neujahr, die Läden haben zu. Was auf der Liste steht, bekommst du erst morgen.");
    expect(texts("10:00", { shopping: 6 }, "2027-03-29").join()).toContain("erst morgen");
    expect(texts("10:00", { shopping: 1 }, "2026-12-25").join()).toContain("erst am Montag");
  });

  it("erinnert vor Sonn- und Feiertagen an die Liste, aber nur, wenn etwas darauf steht", () => {
    expect(texts("10:00", { shopping: 6 }, SA)).toContain("Morgen ist Sonntag, da haben die Läden zu. Auf der Liste stehen noch 6 Sachen.");
    expect(texts("10:00", { shopping: 1 }, "2026-12-24")[1]).toBe("Heute schließen die Läden früher. Ab morgen haben die Läden 3 Tage zu. Auf der Liste steht noch eine Sache.");
    expect(keys("10:00", {}, SA)).toEqual(["tag"]);
    expect(keys("21:00", { shopping: 6 }, SA)).toEqual(["morgen"]);
  });

  it("kennt Karneval und die Zeitumstellung", () => {
    expect(texts("10:00", {}, "2027-02-08").join()).toContain("Heute ist Rosenmontag.");
    expect(texts("19:45", {}, "2027-02-07").join()).toContain("Morgen ist Rosenmontag.");
    expect(texts("15:00", {}, "2027-03-27").join()).toContain("vorgestellt");
  });

  it("legt zwei Wege zusammen und schlägt dasselbe dann nicht noch einmal vor", () => {
    const over = { open: [item("Altglas wegbringen", null, "2027-01-02")], shopping: 5, suggestions: [suggestion("Altglas wegbringen")] };
    expect(texts("13:00", over)[0]).toBe("Wenn du einkaufen gehst, nimm „Altglas wegbringen“ gleich mit auf den Weg.");
    expect(keys("13:00", over)).toEqual(["weg", "tag"]);
    expect(keys("13:00", over, "2027-01-10")).not.toContain("weg");
  });

  it("vermisst das Essen nur bei denen, die den Plan benutzen", () => {
    expect(keys("12:00", { meals: [{ day: FR, title: "Suppe" }] })).toContain("essen");
    expect(keys("12:00")).not.toContain("essen");
  });
});

describe("Wetter", () => {
  it("steht ab elf für sich, wenn es etwas ändert, und dann nicht zweimal", () => {
    const over = { weather: hours(DO, [16, 17, 18]), open: [item("Altglas wegbringen", null, "2027-01-02"), item("Bad")] };
    expect(texts("10:00", over)[0]).toBe("Ab etwa 16 Uhr regnet es. Vorher passt noch „Altglas wegbringen“. Feste Termine hast du heute keine.");
    expect(texts("12:00", over)).toEqual([
      "Ab etwa 16 Uhr regnet es. Vorher passt noch „Altglas wegbringen“.",
      "Feste Termine hast du heute keine.",
    ]);
    expect(keys("12:00", { ...over, shopping: 5 })).not.toContain("weg");
  });
});

it("wechselt Vorschläge und Ideen ab", () => {
  const idea = (id: number) => ({ id, text: `Idee ${id}`, reason: "", action: { kind: "tipp" as const } });
  const over = { suggestions: [suggestion("a"), suggestion("b")], ideas: [idea(1)] };
  expect(keys("14:00", over)).toEqual(["planen:haushalt:a", "idee:1", "planen:haushalt:b", "tag"]);
});

it("grüßt zu besonderen Tagen", () => {
  expect(salute({ day: "2027-01-01", time: "01:20" })).toBe("Frohes neues Jahr!");
  expect(salute({ day: DO, time: "07:00" })).toBe("Guten Morgen!");
  expect(salute({ day: DO, time: "12:00" })).toBeNull();
});
