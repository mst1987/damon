import { withoutWork } from "@/lib/bereich";
import type { Article } from "@/lib/haushalt-daten";
import { runTool, TOOLS } from "@/lib/gespraech";
import type { Today } from "@/lib/heute";
import { dueNow, firstFixed, isLate, type PlanItem } from "@/lib/plan";
import { symbolFor } from "@/lib/symbol";

/**
 * Damon für die Claude-App: ein kleiner MCP-Server (JSON-RPC über HTTP, ohne
 * Sitzung). Er kann dasselbe wie der Chat und benutzt dieselben Werkzeuge; dazu
 * kommt `heute`, das den ganzen Stand in einem Aufruf liefert – auch für das
 * Widget auf dem Startbildschirm. Zugang prüft die Route.
 */

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];

const SHOW = "heute";
/** Lässt sich zwar zurücknehmen, nimmt aber etwas weg. */
const REMOVES = new Set(["aufgabe_streichen", "einkaufsliste_entfernen", "einkauf_abschliessen", "essen_streichen"]);
const TITLES: Record<string, string> = {
  aufgabe_anlegen: "Aufgabe anlegen",
  aufgabe_aendern: "Aufgabe ändern",
  aufgabe_erledigt: "Aufgabe abhaken",
  aufgabe_wieder_oeffnen: "Aufgabe wieder öffnen",
  aufgabe_streichen: "Aufgabe streichen",
  routine_anlegen: "Routine anlegen",
  einkaufsliste_ergaenzen: "Auf die Einkaufsliste setzen",
  einkaufsliste_entfernen: "Von der Einkaufsliste nehmen",
  einkaufsliste_im_wagen: "In den Wagen legen",
  einkauf_abschliessen: "Einkauf abschließen",
  essen_planen: "Essen planen",
  essen_streichen: "Essen streichen",
  essen_abneigung: "Essen wir nicht",
};

export const MCP_TOOLS = [
  {
    name: SHOW,
    title: "Tag ansehen",
    description:
      "Damons ganzer Stand: was gerade ansteht, Tipps für den Tag, offene und erledigte Aufgaben, die nächsten Tage, Einkaufsliste und Essen. Vor jeder Änderung aufrufen, die ids stehen hier.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "Tag ansehen", readOnlyHint: true, openWorldHint: false },
  },
  ...TOOLS.map(({ name, description, input_schema: inputSchema }) => ({
    name,
    title: TITLES[name] ?? name,
    description: `${description} Die ids kommen aus „${SHOW}“.`,
    inputSchema,
    annotations: {
      title: TITLES[name] ?? name,
      readOnlyHint: false,
      destructiveHint: REMOVES.has(name),
      idempotentHint: false,
      openWorldHint: false,
    },
  })),
];

const INSTRUCTIONS =
  "Damon ist der persönliche Tagesplaner des Nutzers: Aufgaben, Routinen, der Essensplan und die Einkaufsliste seines Haushalts. Uhrzeiten sind Ortszeit in Deutschland. Aufgaben erst abhaken oder streichen, wenn der Nutzer das sagt.";

type State = Pick<Today, "now" | "closed" | "open" | "upcoming" | "ahead" | "done" | "household" | "usual" | "lines" | "weather"> & Partial<Pick<Today, "meals" | "avoid">>;

/** Der Stand als schlichtes JSON, ohne Arbeit. Die Feldnamen benutzt auch das Widget – nicht umbenennen. */
export function describeState(today: State) {
  const { now, closed, open, upcoming, ahead, done, household, lines, meals, avoid = [] } = withoutWork(today);
  const task = (item: PlanItem) => ({
    id: item.id,
    titel: item.title,
    tag: item.day,
    uhrzeit: item.time,
    art: item.source === "haushalt" ? "haushalt" : item.routine ? "routine" : "eigene",
    ueberfaellig: isLate(item, now),
    zeichen: symbolFor(item.title),
  });
  const article = ({ id, name, amount, category, since }: Article) => ({ id, name, menge: amount, kategorie: category, seit: since });
  const home = household.status === "da" ? household.data : null;
  const due = closed ? null : dueNow(open, now);
  const next = closed ? null : firstFixed(open.filter((item) => item !== due), now);
  return {
    tag: now.day,
    uhrzeit: now.time,
    feierabend: closed,
    /** Nur was wirklich ansteht. Sonst ist es leer, und die Tipps sind dran. */
    jetzt: due && task(due),
    als_naechstes: next && task(next),
    tipps: lines.map((line) => ({ art: line.label, text: line.text, kurz: line.short, bild: line.kind === "tipp" ? line.picture : line.kind })),
    offen: open.map(task),
    spaeter: [...upcoming, ...ahead].map(task).sort((a, b) => (a.tag ?? "9").localeCompare(b.tag ?? "9")),
    erledigt: done.map(({ id, title }) => ({ id, titel: title })),
    haushalt_verbunden: home !== null,
    einkauf: (home?.shopping ?? []).map(article),
    im_wagen: (home?.cart ?? []).map(article),
    essen: (meals ?? home?.meals ?? []).map(({ day, title }) => ({ tag: day, titel: title })),
    essen_wir_nicht: avoid.map(({ name, strict }) => ({ name, vertragen_nicht: strict })),
  };
}

type Rpc = { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
export type RpcAnswer = { jsonrpc: "2.0"; id: string | number | null; result?: unknown; error?: { code: number; message: string } };

/** Beantwortet eine Nachricht. `null` heisst: Es war nur eine Mitteilung, darauf folgt nichts. */
export async function answerRpc(message: unknown, load: () => Promise<State>): Promise<RpcAnswer | null> {
  const { jsonrpc, id: rawId, method, params } = (typeof message === "object" && message !== null ? message : {}) as Rpc;
  const id = typeof rawId === "string" || typeof rawId === "number" ? rawId : null;
  const fail = (code: number, text: string): RpcAnswer => ({ jsonrpc: "2.0", id, error: { code, message: text } });
  const result = (value: unknown): RpcAnswer => ({ jsonrpc: "2.0", id, result: value });

  if (jsonrpc !== "2.0" || typeof method !== "string") return fail(-32600, "Invalid Request");
  if (id === null) return null;
  const given = (typeof params === "object" && params !== null ? params : {}) as Record<string, unknown>;

  switch (method) {
    case "initialize":
      return result({
        protocolVersion: VERSIONS.includes(String(given.protocolVersion)) ? given.protocolVersion : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "damon", title: "Damon", version: "1.0.0" },
        instructions: INSTRUCTIONS,
      });
    case "ping":
      return result({});
    case "tools/list":
      return result({ tools: MCP_TOOLS });
    case "tools/call": {
      const name = String(given.name ?? "");
      if (!MCP_TOOLS.some((tool) => tool.name === name)) return fail(-32602, `Unknown tool: ${name.slice(0, 60)}`);
      const today = await load();
      if (name === SHOW) {
        const state = describeState(today);
        return result({ content: [{ type: "text", text: JSON.stringify(state) }], structuredContent: state });
      }
      const input = (typeof given.arguments === "object" && given.arguments !== null ? given.arguments : {}) as Record<string, unknown>;
      const answer = await runTool(name, input, today);
      return result({ content: [{ type: "text", text: answer }], isError: answer.startsWith("Fehler") });
    }
    default:
      return fail(-32601, "Method not found");
  }
}
