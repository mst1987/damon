import "server-only";

import { parseWeather, type Hour } from "@/lib/wetter-regeln";

/**
 * Die Vorhersage von Open-Meteo (frei, ohne Schlüssel). Dorthin geht nur der
 * Ort, grob als Koordinate. Fällt sie aus, fehlt ein Satz im Tipp, sonst nichts:
 * Keine Seite wartet länger als einen Moment darauf.
 */

/** Köln. Ein anderer Ort steht als "Breite,Länge" in `WETTER_ORT`; `aus` schaltet das Wetter ab. */
const DEFAULT_PLACE = "50.94,6.96";
const FRESH_MS = 30 * 60_000;
const RETRY_MS = 5 * 60_000;
/** Älter taugt eine Vorhersage nicht mehr. */
const STALE_MS = 6 * 60 * 60_000;
const PATIENCE_MS = 1200;

type Shelf = { hours: Hour[] | null; loaded: number; tried: number; loading: Promise<void> | null };
const shared = globalThis as unknown as { damonWetter?: Shelf };

function address(): string | null {
  const place = process.env.WETTER_ORT?.trim() || DEFAULT_PLACE;
  const match = /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(place);
  if (!match) return null;
  const query = new URLSearchParams({
    latitude: match[1],
    longitude: match[2],
    hourly: "temperature_2m,precipitation,precipitation_probability,weather_code,wind_gusts_10m",
    timezone: process.env.TZ?.trim() || "Europe/Berlin",
    forecast_days: "3",
  });
  return `${process.env.WETTER_URL?.trim() || "https://api.open-meteo.com/v1/forecast"}?${query}`;
}

async function fetchHours(url: string, shelf: Shelf): Promise<void> {
  try {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    const hours = response.ok ? parseWeather(await response.json()) : null;
    if (!hours) throw new Error(`Antwort ${response.status}`);
    Object.assign(shelf, { hours, loaded: Date.now() });
  } catch (error) {
    console.error("wetter:", (error as Error).message);
  } finally {
    shelf.loading = null;
  }
}

/** Die Stunden von heute bis übermorgen. Der Wecker hält sie warm, gewartet wird nur beim allerersten Mal. */
export async function loadWeather(): Promise<Hour[] | null> {
  const url = address();
  if (!url) return null;
  const shelf = (shared.damonWetter ??= { hours: null, loaded: 0, tried: 0, loading: null });
  const now = Date.now();
  if (now - shelf.loaded > FRESH_MS && !shelf.loading && now - shelf.tried > RETRY_MS) {
    shelf.tried = now;
    shelf.loading = fetchHours(url, shelf);
  }
  if (!shelf.hours && shelf.loading) {
    await Promise.race([shelf.loading, new Promise((resolve) => setTimeout(resolve, PATIENCE_MS))]);
  }
  return now - shelf.loaded < STALE_MS ? shelf.hours : null;
}
