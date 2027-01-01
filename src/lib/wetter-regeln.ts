import { toMinutes, type Now } from "@/lib/zeit";

/**
 * Aus der stündlichen Vorhersage wird ein Satz, mit dem man etwas anfangen
 * kann: wann es nass wird, nicht wie viele Millimeter fallen. Geholt wird sie
 * in `wetter.ts`.
 */

export type Hour = {
  day: string;
  /** Beginn der Stunde, "15:00". */
  time: string;
  temp: number;
  /** Was in dieser Stunde wohl fällt, in Millimetern. Unwahrscheinliches zählt nicht. */
  rain: number;
  gust: number;
  /** Wettercode nach WMO. */
  code: number;
};

type Kind = "regen" | "schnee" | "gewitter";
export type Outlook = {
  low: number;
  high: number;
  gust: number;
  clear: boolean;
  /** Wann es nass wird und wann es wieder aufhört. Ohne `until` bleibt es dabei. */
  wet: { from: string; until: string | null; kind: Kind } | null;
};

/** Ab hier zählt eine Stunde als nass. Darunter merkt es kaum jemand. */
const WET = 0.2;
const LIKELY = 40;
const STORM = 65;
const HOT = 30;

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const number = (value: unknown, other: number) => (typeof value === "number" && Number.isFinite(value) ? value : other);

/** Liest die Antwort von Open-Meteo. Niederschlag und Böen stehen dort bei der Stunde, die gerade endet. */
export function parseWeather(value: unknown): Hour[] | null {
  const hourly = (value as { hourly?: Record<string, unknown> } | null)?.hourly;
  const times = list(hourly?.time);
  if (!hourly || times.length === 0) return null;
  const [temps, mm, chance, gusts, codes] = [
    "temperature_2m", "precipitation", "precipitation_probability", "wind_gusts_10m", "weather_code",
  ].map((name) => list(hourly[name]));
  return times.slice(0, -1).flatMap((time, index) => {
    const match = typeof time === "string" ? /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(time) : null;
    if (!match || typeof temps[index] !== "number") return [];
    return [{
      day: match[1],
      time: match[2],
      temp: temps[index],
      rain: number(chance[index + 1], 100) >= LIKELY ? number(mm[index + 1], 0) : 0,
      gust: number(gusts[index + 1], 0),
      code: number(codes[index + 1], 0),
    }];
  });
}

const kindOf = (codes: readonly number[]): Kind =>
  codes.some((code) => code >= 95)
    ? "gewitter"
    : codes.some((code) => (code >= 71 && code <= 77) || code === 85 || code === 86)
      ? "schnee"
      : "regen";

/** Fasst einen Teil eines Tages zusammen. `null`, wenn die Vorhersage dafür fehlt. */
export function outlookFor(hours: readonly Hour[], day: string, from: string, to: string): Outlook | null {
  const part = hours.filter((hour) => hour.day === day && hour.time >= `${from.slice(0, 2)}:00` && hour.time <= to);
  if (part.length === 0) return null;
  const temps = part.map(({ temp }) => temp);
  const start = part.findIndex(({ rain }) => rain >= WET);
  // Eine trockene Stunde zwischendurch ist noch kein Ende.
  const end = part.findIndex((hour, index) => index > start && hour.rain < WET && (part[index + 1]?.rain ?? 0) < WET);
  return {
    low: Math.round(Math.min(...temps)),
    high: Math.round(Math.max(...temps)),
    gust: Math.round(Math.max(...part.map(({ gust }) => gust))),
    clear: part.filter(({ code }) => code <= 1).length > part.length / 2,
    wet: start < 0 ? null : {
      from: part[start].time,
      until: end < 0 ? null : part[end].time,
      kind: kindOf(part.slice(start, end < 0 ? undefined : end).map(({ code }) => code)),
    },
  };
}

export const degrees = (value: number) => (value < 0 ? `minus ${-value} Grad` : `${value} Grad`);
const clock = (time: string) => `${Number(time.slice(0, 2))} Uhr`;

export type WeatherLine = {
  text: string;
  /** Dasselbe in zwei, drei Wörtern, fürs Widget. */
  short: string;
  picture: "regen" | "schnee" | "sturm" | "sonne" | "wolke";
  /** Etwas, worauf man sich einstellen sollte. */
  urgent: boolean;
  /** Bis dahin ist es noch trocken. */
  dryUntil: string | null;
};

/** Der Rest des Tages in einem Satz. */
export function dayWeather(hours: readonly Hour[] | null, { day, time }: Now): WeatherLine | null {
  const outlook = hours && outlookFor(hours, day, time, "22:00");
  if (!outlook) return null;
  const { wet, high, gust, clear } = outlook;
  const line = (short: string, text: string, picture: WeatherLine["picture"], urgent = true, dryUntil: string | null = null) => ({ short, text, picture, urgent, dryUntil });

  if (gust >= STORM) return line("Es wird stürmisch", `Es wird stürmisch, mit Böen bis ${gust} km/h.`, "sturm");
  if (wet) {
    const snow = wet.kind === "schnee";
    const picture = snow ? "schnee" : "regen";
    if (toMinutes(wet.from) > toMinutes(time)) {
      const what = { regen: "regnet es", schnee: "schneit es", gewitter: "kann es gewittern" }[wet.kind];
      return line(`${{ regen: "Regen", schnee: "Schnee", gewitter: "Gewitter" }[wet.kind]} ab ${clock(wet.from)}`, `Ab etwa ${clock(wet.from)} ${what}.`, picture, true, wet.from);
    }
    if (wet.until) return line(`${snow ? "Schnee" : "Regen"} bis ${clock(wet.until)}`, `Bis etwa ${clock(wet.until)} ${snow ? "schneit" : "regnet"} es noch.`, picture);
    return line(snow ? "Es schneit weiter" : "Es bleibt nass", snow ? `Es schneit heute weiter bei höchstens ${degrees(high)}.` : `Es bleibt heute nass bei höchstens ${degrees(high)}.`, picture, false);
  }
  if (high >= HOT) return line(`Heute ${degrees(high)}`, `Heute werden es ${degrees(high)}. Lüfte früh und lass dann die Rollläden unten.`, "sonne");
  return line(`${degrees(high).replace("minus", "Minus")}, trocken`, `Es bleibt trocken bei höchstens ${degrees(high)}.`, clear ? "sonne" : "wolke", false);
}

/** Womit man am nächsten Morgen rechnen muss. `null`, wenn mit nichts Besonderem. */
export function morningWeather(hours: readonly Hour[] | null, today: string, tomorrow: string): WeatherLine | null {
  const early = hours && outlookFor(hours, tomorrow, "06:00", "10:00");
  if (!early) return null;
  const night = [...hours].filter((hour) => (hour.day === today && hour.time >= "20:00") || (hour.day === tomorrow && hour.time < "10:00"));
  const line = (short: string, text: string, picture: WeatherLine["picture"]) => ({ short, text, picture, urgent: true, dryUntil: null });
  if (early.wet?.kind === "schnee") return line("Früh schneit es", "Früh schneit es, plan etwas mehr Zeit ein.", "schnee");
  if (early.low <= 0 && night.some(({ rain }) => rain >= WET)) return line("Früh ist es glatt", "Früh kann es glatt sein.", "schnee");
  if (early.gust >= STORM) return line("Früh ist es stürmisch", `Früh wird es stürmisch, mit Böen bis ${early.gust} km/h.`, "sturm");
  if (early.wet) return line("Früh regnet es", "Früh regnet es.", "regen");
  return null;
}

/** Heute und morgen in Stichworten, damit Claude beim Planen daran denkt. */
export function weatherNote(hours: readonly Hour[] | null, { day, time }: Now, tomorrow: string): string | null {
  const parts = ([["heute", day, time], ["morgen", tomorrow, "07:00"]] as const).flatMap(([label, date, from]) => {
    const outlook = hours && outlookFor(hours, date, from, "22:00");
    if (!outlook) return [];
    const { low, high, gust, wet } = outlook;
    const rain = wet ? `${wet.kind} ab ${wet.from}${wet.until ? ` bis ${wet.until}` : ""}` : "trocken";
    return [`${label} ${low} bis ${high} Grad, ${rain}${gust >= STORM ? `, Böen bis ${gust} km/h` : ""}`];
  });
  return parts.length > 0 ? parts.join("; ") : null;
}
