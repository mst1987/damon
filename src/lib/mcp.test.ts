import { beforeEach, describe, expect, it, vi } from "vitest";

import * as aufgaben from "@/lib/aufgaben";
import { openDatabase } from "@/lib/db";
import { TOOLS } from "@/lib/gespraech";
import { loadToday } from "@/lib/heute";
import { answerRpc, MCP_TOOLS } from "@/lib/mcp";

const NOW = { day: "2027-01-07", time: "09:00" };

beforeEach(() => {
  vi.stubEnv("HAUSHALT_URL", "");
  (globalThis as { damonDb?: unknown }).damonDb = openDatabase(":memory:");
});

const rpc = (method: string, params?: unknown, id: unknown = 1) =>
  answerRpc({ jsonrpc: "2.0", id, method, params }, () => loadToday(NOW));
const call = async (name: string, args: object = {}) =>
  (await rpc("tools/call", { name, arguments: args }))?.result as {
    content: { text: string }[];
    structuredContent?: Record<string, unknown>;
    isError?: boolean;
  };

describe("Damon für die Claude-App", () => {
  it("einigt sich auf eine Version und schweigt zu Mitteilungen", async () => {
    expect((await rpc("initialize", { protocolVersion: "2025-06-18" }))?.result).toMatchObject({ protocolVersion: "2025-06-18" });
    expect((await rpc("initialize", { protocolVersion: "1999-01-01" }))?.result).toMatchObject({ protocolVersion: "2025-11-25" });
    expect(await answerRpc({ jsonrpc: "2.0", method: "notifications/initialized" }, () => loadToday(NOW))).toBeNull();
  });

  it("weist Unbekanntes und Kaputtes ab", async () => {
    expect((await rpc("resources/list"))?.error?.code).toBe(-32601);
    expect((await rpc("tools/call", { name: "alles_loeschen" }))?.error?.code).toBe(-32602);
    for (const message of [null, "x", [], { method: "ping", id: 1 }]) {
      expect((await answerRpc(message, () => loadToday(NOW)))?.error?.code).toBe(-32600);
    }
  });

  it("sagt bei jedem Werkzeug, ob es nur liest, ändert oder etwas wegnimmt", () => {
    expect(MCP_TOOLS).toHaveLength(TOOLS.length + 1);
    const readers = MCP_TOOLS.filter(({ annotations }) => annotations.readOnlyHint).map(({ name }) => name);
    expect(readers).toEqual(["heute"]);
    for (const { name, title } of MCP_TOOLS) {
      expect(name).toMatch(/^[a-z_]{3,64}$/);
      expect(title).not.toBe(name);
    }
  });

  it("verschweigt die Arbeit, auch wenn der Stand sie kennt", async () => {
    const id = aufgaben.createTask({ title: "Geheimplan", day: NOW.day, time: "09:05", area: "work" });
    for (const day of ["2027-01-09", null]) aufgaben.createTask({ title: "Geheimes Meeting", day, time: null });
    aufgaben.createTask({ title: "Lampe tauschen", day: NOW.day, time: null });
    const said = JSON.stringify(await call("heute"));
    expect(said).toContain("Lampe tauschen");
    expect(said).not.toMatch(/geheim/i);
    expect((await call("aufgabe_erledigt", { id })).isError).toBe(true);
  });

  it("liefert den Stand und hakt ab", async () => {
    const id = aufgaben.createTask({ title: "Steuer", day: NOW.day, time: "09:05" });
    const { structuredContent, content } = await call("heute");
    expect(structuredContent).toMatchObject({ jetzt: { id, titel: "Steuer", zeichen: "geld" }, als_naechstes: null, haushalt_verbunden: false, einkauf: [] });
    expect(structuredContent?.tipps).toContainEqual({ art: "Dein Tag", text: "Bis 09:05 steht nichts Festes an.", kurz: "Frei bis 09:05", bild: "uhr" });
    expect(JSON.parse(content[0].text)).toEqual(structuredContent);

    expect((await call("aufgabe_erledigt", { id })).isError).toBe(false);
    expect(aufgaben.taskById(id)).toMatchObject({ title: "Steuer" });
    expect((await call("aufgabe_erledigt", { id: "fremd" })).isError).toBe(true);
  });
});
