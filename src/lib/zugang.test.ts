import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

import { openDatabase } from "@/lib/db";
import * as zugang from "@/lib/zugang";

const BACK = "https://claude.ai/api/mcp/auth_callback";
const NOW = 1_800_000_000_000;
const MINUTE = 60_000;
const verifier = "v".repeat(50);
const challenge = createHash("sha256").update(verifier).digest("base64url");
let db: DatabaseSync;
let client: zugang.Client;

beforeEach(() => {
  db = openDatabase(":memory:");
  client = zugang.registerClient({ name: "Claude", redirects: [BACK] }, NOW, db)!;
});

const ask = (over: Record<string, string> = {}) =>
  zugang.checkRequest(
    { client_id: client.id, redirect_uri: BACK, response_type: "code", code_challenge: challenge, code_challenge_method: "S256", state: "s", ...over },
    db
  );
const code = () => {
  const request = ask();
  if (!request.ok) throw new Error(request.error);
  return zugang.issueCode(request.value, NOW, db);
};
const trade = (fields: Record<string, string>, now = NOW) =>
  zugang.exchange(new URLSearchParams({ client_id: client.id, ...fields }), now, db);
const byCode = (value: string, over: Record<string, string> = {}, now = NOW) =>
  trade({ grant_type: "authorization_code", code: value, redirect_uri: BACK, code_verifier: verifier, ...over }, now);
const renew = (token: string, now = NOW) => trade({ grant_type: "refresh_token", refresh_token: token }, now);

describe("Rückwege", () => {
  it("führen nur zu Claude oder an den eigenen Rechner", () => {
    for (const ok of [BACK, "https://claude.com/api/mcp/auth_callback", "http://localhost:3118/callback", "http://127.0.0.1/callback"]) {
      expect(zugang.redirectAllowed(ok)).toBe(true);
    }
    for (const bad of [
      "https://claude.ai.example.com/api/mcp/auth_callback", "https://example.com/callback", "http://claude.ai/api/mcp/auth_callback",
      "https://claude.ai/api/mcp/auth_callback?x=1", "https://a@claude.ai/api/mcp/auth_callback", "https://claude.ai/anderswo",
      "http://localhost:80/x", "javascript:alert(1)", "",
    ]) {
      expect(zugang.redirectAllowed(bad)).toBe(false);
    }
    expect(zugang.registerClient({ name: "X", redirects: [BACK, "https://example.com/callback"] }, NOW, db)).toBeNull();
  });
});

describe("Anfrage", () => {
  it("braucht einen bekannten Absender, seinen Rückweg und S256", () => {
    expect(ask().ok).toBe(true);
    expect(ask({ client_id: "fremd" }).ok).toBe(false);
    expect(ask({ redirect_uri: "https://claude.com/api/mcp/auth_callback" }).ok).toBe(false);
    expect(ask({ code_challenge_method: "plain" }).ok).toBe(false);
    expect(ask({ code_challenge: "" }).ok).toBe(false);
  });
});

describe("Schlüssel", () => {
  it("gibt es einmal je Code und nur mit dem passenden Gegenstück", () => {
    expect(byCode(code(), { code_verifier: "x".repeat(50) })).toBeNull();
    expect(byCode(code(), { redirect_uri: "https://claude.com/api/mcp/auth_callback" })).toBeNull();
    expect(byCode(code(), { client_id: "fremd" })).toBeNull();
    expect(byCode(code(), {}, NOW + 6 * MINUTE)).toBeNull();

    const once = code();
    const tokens = byCode(once)!;
    expect(zugang.accessValid(`Bearer ${tokens.access_token}`, NOW, db)).toBe(true);
    // Ein zweiter Versuch mit demselben Code sperrt auch, was der erste bekam.
    expect(byCode(once)).toBeNull();
    expect(zugang.accessValid(`Bearer ${tokens.access_token}`, NOW, db)).toBe(false);
  });

  it("laufen ab, lassen sich erneuern und der alte gilt danach nicht mehr", () => {
    const first = byCode(code())!;
    const later = NOW + zugang.ACCESS_LIFE + MINUTE;
    expect(zugang.accessValid(`Bearer ${first.access_token}`, later, db)).toBe(false);

    const second = renew(first.refresh_token, later)!;
    expect(zugang.accessValid(`Bearer ${second.access_token}`, later, db)).toBe(true);
    // Kurz danach noch einmal: Die Antwort kann verloren gegangen sein.
    expect(renew(first.refresh_token, later + MINUTE)).not.toBeNull();
    // Viel später noch einmal: Das war nicht Claude.
    expect(renew(first.refresh_token, later + 10 * MINUTE)).toBeNull();
    expect(zugang.accessValid(`Bearer ${second.access_token}`, later + 10 * MINUTE, db)).toBe(false);
  });

  it("liegen nur als Fingerabdruck in der Datenbank und lassen sich entziehen", () => {
    const tokens = byCode(code())!;
    expect(JSON.stringify(db.prepare("SELECT * FROM access_grant").all())).not.toContain(tokens.access_token);
    expect(zugang.connectedClients(NOW, db)).toHaveLength(1);
    zugang.revokeClient(client.id, db);
    expect(zugang.accessValid(`Bearer ${tokens.access_token}`, NOW, db)).toBe(false);
    expect(renew(tokens.refresh_token)).toBeNull();
    expect(zugang.connectedClients(NOW, db)).toEqual([]);
  });

  it("nimmt nur, was wie ein Schlüssel aussieht", () => {
    for (const header of [null, "", "Bearer", "Bearer x", `Basic ${"a".repeat(40)}`]) {
      expect(zugang.accessValid(header, NOW, db)).toBe(false);
    }
  });
});
