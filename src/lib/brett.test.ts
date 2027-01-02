import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as aufgaben from "@/lib/aufgaben";
import { boardCard } from "@/lib/brett";
import { openDatabase } from "@/lib/db";
import { loadToday } from "@/lib/heute";

const NOW = { day: "2027-01-07", time: "09:00" };
const board = async () => boardCard(await loadToday(NOW));

beforeEach(() => {
  vi.stubEnv("HAUSHALT_URL", "");
  vi.stubEnv("WETTER_ORT", "aus");
  (globalThis as { damonDb?: unknown }).damonDb = openDatabase(":memory:");
});

describe("Das Widget in Windows", () => {
  it("stellt nach oben, was ansteht, mit Knöpfen", async () => {
    const id = aufgaben.createTask({ title: "Steuer", day: NOW.day, time: "09:05" });
    aufgaben.createTask({ title: "Zahnarzt", day: NOW.day, time: "14:00" });
    const card = await board();
    expect(card).toMatchObject({ kopf: "Jetzt, 09:05", titel: "Steuer", text: "Danach um 14:00: Zahnarzt", knoepfe: true });
    expect(card).toMatchObject({ erledigt: `erledigt:damon:${id}`, spaeter: `spaeter:damon:${id}`, stand: "Stand 09:00" });
    expect(card.offen.map(({ titel, wann }) => [titel, wann])).toEqual([["Zahnarzt", "14:00"]]);
  });

  it("drängt nichts vor und zählt, was nicht mehr hinpasst", async () => {
    for (const title of ["A", "B", "C", "D", "E"]) aufgaben.createTask({ title, day: NOW.day, time: null });
    const card = await board();
    expect(card).toMatchObject({ knoepfe: false, erledigt: "", mehr: "und 2 weitere" });
    expect(card.offen).toHaveLength(3);
  });

  it("schweigt nach Feierabend", async () => {
    aufgaben.createTask({ title: "Steuer", day: NOW.day, time: "09:05" });
    const card = boardCard({ ...(await loadToday(NOW)), closed: true });
    expect(card).toMatchObject({ kopf: "Feierabend", knoepfe: false, offen: [] });
  });

  it("füllt jedes Feld der Karte, auch wenn der Tag nicht zu haben ist", async () => {
    aufgaben.createTask({ title: "A", day: NOW.day, time: null });
    const card = await board();
    const used = [...readFileSync("public/widgets/heute.json", "utf8").matchAll(/\$\{([a-z]+)/g)].map(([, name]) => name);
    const known = [...Object.keys(card), ...Object.keys(card.offen[0])];
    for (const name of used) expect(known).toContain(name);
    const blank = readFileSync("public/sw.js", "utf8").match(/const blank = [\s\S]*?\}\);/)?.[0] ?? "";
    for (const name of Object.keys(card)) expect(blank).toMatch(new RegExp(`\\b${name}\\b`));
  });
});
