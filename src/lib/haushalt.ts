import "server-only";

import { parseHousehold, type Household } from "@/lib/haushalt-daten";

/**
 * Die Verbindung zum Haushaltshilfer (`/api/damon/*` dort). Damon speichert
 * nichts davon: Die Aufgaben gehören dem Haushalt, hier werden sie nur
 * eingeplant. Ist er nicht erreichbar, läuft der Rest des Tages weiter.
 */

const TIMEOUT_MS = 5000;

export type HouseholdState =
  | { status: "aus" }
  | { status: "fehler"; reason: string }
  | { status: "da"; data: Household };

function connection(): { url: string; secret: string } | null {
  const url = process.env.HAUSHALT_URL?.trim().replace(/\/+$/, "");
  const secret = process.env.HAUSHALT_SECRET?.trim();
  return url && secret ? { url, secret } : null;
}

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  const target = connection();
  if (!target) throw new Error("nicht eingerichtet");
  return fetch(`${target.url}/api/damon/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${target.secret}` },
    cache: "no-store",
    // Der Schlüssel soll keiner Weiterleitung zu einer anderen Adresse folgen.
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

export async function loadHousehold(): Promise<HouseholdState> {
  if (!connection()) return { status: "aus" };
  try {
    const response = await call("heute");
    if (response.status === 401) return { status: "fehler", reason: "Der Schlüssel passt nicht." };
    if (response.status === 503) {
      return { status: "fehler", reason: "Die Schnittstelle ist dort noch nicht freigeschaltet." };
    }
    if (!response.ok) return { status: "fehler", reason: `Er antwortet mit Fehler ${response.status}.` };
    const data = parseHousehold(await response.json());
    return data ? { status: "da", data } : { status: "fehler", reason: "Die Antwort ist unverständlich." };
  } catch {
    return { status: "fehler", reason: "Er ist gerade nicht erreichbar." };
  }
}

export async function completeHouseholdTask(id: string): Promise<boolean> {
  try {
    return (await call(`aufgaben/${encodeURIComponent(id)}/erledigt`, { method: "POST" })).ok;
  } catch {
    return false;
  }
}

export async function addShoppingItem(name: string): Promise<boolean> {
  try {
    const body = JSON.stringify({ artikel: [{ name }] });
    return (await call("einkauf", { method: "POST", body })).ok;
  } catch {
    return false;
  }
}
