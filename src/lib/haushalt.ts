import "server-only";

import { parseHistory, parseHousehold, type Household } from "@/lib/haushalt-daten";

/**
 * Die Verbindung zum Haushaltshilfer (`/api/damon/*` dort). Damon speichert
 * die Aufgaben nicht: Sie gehören dem Haushalt, hier werden sie nur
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

async function call(path: string, method = "GET", body?: unknown): Promise<Response> {
  const target = connection();
  if (!target) throw new Error("nicht eingerichtet");
  return fetch(`${target.url}/api/damon/${path}`, {
    method,
    headers: { Authorization: `Bearer ${target.secret}` },
    ...(body !== undefined && { body: JSON.stringify(body) }),
    cache: "no-store",
    // Der Schlüssel soll keiner Weiterleitung zu einer anderen Adresse folgen.
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

/** Für Änderungen: der Inhalt der Antwort oder `null`, wenn es nicht geklappt hat. */
async function change(path: string, method: string, body?: unknown): Promise<Record<string, unknown> | null> {
  try {
    const response = await call(path, method, body);
    return response.ok ? ((await response.json()) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Mit dem Statuscode, für alles, was die Gegenstelle vielleicht noch nicht kennt (404). `null` heisst: nicht erreichbar. */
export async function exchange(path: string, method = "GET", body?: unknown): Promise<{ status: number; body: unknown } | null> {
  try {
    const response = await call(path, method, body);
    return { status: response.status, body: await response.json().catch(() => null) };
  } catch {
    return null;
  }
}

/** Ein Foto aus dem Rezeptbuch, höchstens `limit` Bytes. Was für eines es ist, prüft der Aufrufer. */
export async function fetchPhoto(dish: string, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    const response = await call(`gerichte/${encodeURIComponent(dish)}/bild`);
    if (!response.ok || !response.body || Number(response.headers.get("content-length") ?? 0) > limit) return null;
    const pieces: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    for (const reader = response.body.getReader(); ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) return void reader.cancel(), null;
      pieces.push(value);
    }
    return new Uint8Array(await new Blob(pieces).arrayBuffer());
  } catch {
    return null;
  }
}

const task = (id: string) => `aufgaben/${encodeURIComponent(id)}`;
const article = (id: string) => `einkauf/${encodeURIComponent(id)}`;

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

export async function loadHistory(): Promise<{ day: string; title: string }[]> {
  return parseHistory(await change("verlauf", "GET"));
}

export async function completeHouseholdTask(id: string): Promise<boolean> {
  return (await change(`${task(id)}/erledigt`, "POST")) !== null;
}

/** `before` ist die alte Fälligkeit; nur damit lässt sich der Schritt zurücknehmen. */
export async function shiftHouseholdTask(
  id: string,
  aktion: "morgen" | "auslassen"
): Promise<{ before: string | null } | null> {
  const answer = await change(task(id), "PATCH", { aktion });
  return answer && { before: typeof answer.vorher === "string" ? answer.vorher : null };
}

export async function reopenHouseholdTask(id: string): Promise<boolean> {
  return (await change(task(id), "PATCH", { aktion: "oeffnen" })) !== null;
}

export async function restoreHouseholdTask(id: string, due: string): Promise<boolean> {
  return (await change(task(id), "PATCH", { aktion: "zurueck", faellig: due })) !== null;
}

export async function addArticles(
  articles: readonly { name: string; amount: string | null }[]
): Promise<{ added: string[]; already: string[] } | null> {
  const names = (value: unknown) =>
    Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
  const answer = await change("einkauf", "POST", {
    artikel: articles.map(({ name, amount }) => ({ name, ...(amount && { menge: amount }) })),
  });
  return answer && { added: names(answer.hinzugefuegt), already: names(answer.schonDa) };
}

export async function putInCart(id: string, imWagen: boolean): Promise<boolean> {
  return (await change(article(id), "PATCH", { imWagen })) !== null;
}

export async function removeArticle(id: string): Promise<boolean> {
  return (await change(article(id), "DELETE")) !== null;
}

export async function clearCart(): Promise<boolean> {
  return (await change("einkauf", "DELETE")) !== null;
}
