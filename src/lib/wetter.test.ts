import { describe, expect, it } from "vitest";

import { dayWeather, degrees, morningWeather, outlookFor, parseWeather, weatherNote, type Hour } from "@/lib/wetter-regeln";

const DAY = "2027-01-07";
const NEXT = "2027-01-08";

/** Ein Tag mit 5 Grad und trocken; `change` ändert einzelne Stunden. */
const day = (date: string, change: Record<number, Partial<Hour>> = {}): Hour[] =>
  Array.from({ length: 24 }, (_, hour) => ({
    day: date, time: `${String(hour).padStart(2, "0")}:00`, temp: 5, rain: 0, gust: 20, code: 3, ...change[hour],
  }));
const wet = (from: number, to: number, code = 61): Record<number, Partial<Hour>> =>
  Object.fromEntries(Array.from({ length: to - from }, (_, index) => [from + index, { rain: 0.8, code }]));
const at = (time: string) => ({ day: DAY, time });

describe("parseWeather", () => {
  const answer = (chance: unknown[]) => ({
    hourly: {
      time: ["2027-01-07T14:00", "2027-01-07T15:00", "2027-01-07T16:00"],
      temperature_2m: [5.4, 5, 4.8],
      precipitation: [0, 0, 1.2],
      precipitation_probability: chance,
      weather_code: [3, 3, 61],
      wind_gusts_10m: [20, 30, 40],
    },
  });

  it("legt den Niederschlag auf die Stunde, in der er fällt", () => {
    expect(parseWeather(answer([0, 10, 80]))).toEqual([
      { day: DAY, time: "14:00", temp: 5.4, rain: 0, gust: 30, code: 3 },
      { day: DAY, time: "15:00", temp: 5, rain: 1.2, gust: 40, code: 61 },
    ]);
  });

  it("lässt Unwahrscheinliches weg und verträgt Lücken", () => {
    expect(parseWeather(answer([0, 10, 20]))?.[1].rain).toBe(0);
    expect(parseWeather(answer([]))?.[1].rain).toBe(1.2);
    expect(parseWeather({ hourly: {} })).toBeNull();
    expect(parseWeather(null)).toBeNull();
  });
});

describe("dayWeather", () => {
  it("sagt, wann es nass wird und bis wann", () => {
    expect(dayWeather(day(DAY, wet(15, 19)), at("10:20"))).toMatchObject({ text: "Ab etwa 15 Uhr regnet es.", dryUntil: "15:00", urgent: true });
    expect(dayWeather(day(DAY, wet(8, 13)), at("10:20"))).toMatchObject({ text: "Bis etwa 13 Uhr regnet es noch.", dryUntil: null });
    expect(dayWeather(day(DAY, wet(8, 24)), at("10:20"))?.text).toBe("Es bleibt heute nass bei höchstens 5 Grad.");
  });

  it("zählt eine trockene Stunde zwischendurch nicht als Ende", () => {
    expect(outlookFor(day(DAY, { ...wet(12, 14), ...wet(15, 17) }), DAY, "10:00", "22:00")?.wet).toMatchObject({ from: "12:00", until: "17:00" });
  });

  it("unterscheidet Schnee, Gewitter, Sturm, Hitze und gar nichts", () => {
    expect(dayWeather(day(DAY, wet(15, 19, 73)), at("10:00"))).toMatchObject({ text: "Ab etwa 15 Uhr schneit es.", picture: "schnee" });
    expect(dayWeather(day(DAY, wet(15, 19, 95)), at("10:00"))?.text).toBe("Ab etwa 15 Uhr kann es gewittern.");
    expect(dayWeather(day(DAY, { 14: { gust: 74.6 } }), at("10:00"))).toMatchObject({ text: "Es wird stürmisch, mit Böen bis 75 km/h.", picture: "sturm" });
    expect(dayWeather(day(DAY, { 15: { temp: 32.7 } }), at("10:00"))?.text).toContain("33 Grad");
    expect(dayWeather(day(DAY), at("10:00"))).toMatchObject({ text: "Es bleibt trocken bei höchstens 5 Grad.", urgent: false });
  });

  it("schweigt ohne Vorhersage und spät am Abend", () => {
    expect(dayWeather(null, at("10:00"))).toBeNull();
    expect(dayWeather(day(NEXT), at("10:00"))).toBeNull();
    expect(dayWeather(day(DAY), at("23:10"))).toBeNull();
  });
});

describe("morningWeather", () => {
  const morning = (today: Hour[], tomorrow: Hour[]) => morningWeather([...today, ...tomorrow], DAY, NEXT)?.text;

  it("warnt vor Schnee, Glätte und Regen, sonst sagt es nichts", () => {
    expect(morning(day(DAY), day(NEXT, wet(7, 9, 73)))).toContain("schneit");
    expect(morning(day(DAY, wet(22, 24)), day(NEXT, { 7: { temp: -1 } }))).toBe("Früh kann es glatt sein.");
    expect(morning(day(DAY), day(NEXT, { 7: { temp: -1 } }))).toBeUndefined();
    expect(morning(day(DAY), day(NEXT, wet(7, 9)))).toBe("Früh regnet es.");
  });
});

it("schreibt Minusgrade aus", () => {
  expect([degrees(-3), degrees(0), degrees(12)]).toEqual(["minus 3 Grad", "0 Grad", "12 Grad"]);
});

it("fasst heute und morgen für Claude zusammen", () => {
  expect(weatherNote([...day(DAY, wet(15, 19)), ...day(NEXT)], at("10:00"), NEXT)).toBe("heute 5 bis 5 Grad, regen ab 15:00 bis 19:00; morgen 5 bis 5 Grad, trocken");
  expect(weatherNote(null, at("10:00"), NEXT)).toBeNull();
});
