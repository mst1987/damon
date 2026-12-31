import "server-only";

import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { database } from "@/lib/db";

/**
 * Zugang für die Claude-App (OAuth 2.1 mit PKCE, siehe `mcp.ts`). Claude meldet
 * sich an, der Nutzer stimmt auf `/freigabe` zu, danach gibt es zwei Schlüssel:
 * einen kurzen für die Aufrufe und einen langen zum Erneuern.
 *
 * Hereingelassen werden nur Rückwege zu Claude selbst. Ein fremdes Programm
 * bekäme damit auch nach einem unbedachten „Erlauben“ keinen Schlüssel.
 */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const CODE_LIFE = 5 * MINUTE;
export const ACCESS_LIFE = 8 * 60 * MINUTE;
const REFRESH_LIFE = 90 * DAY;
/** Ging die Antwort unterwegs verloren, fragt Claude mit dem alten Schlüssel noch einmal. */
const REUSE_GRACE = 2 * MINUTE;
const MAX_NEW_CLIENTS_PER_DAY = 40;

const print = (token: string) => createHash("sha256").update(token).digest("hex");
const secret = (prefix: string) => `${prefix}_${randomBytes(32).toString("base64url")}`;

export function redirectAllowed(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.username || url.password || url.hash) return false;
  if (url.protocol === "https:") {
    return (url.host === "claude.ai" || url.host === "claude.com") && url.pathname === "/api/mcp/auth_callback" && !url.search;
  }
  // Claude Code am eigenen Rechner: jeder Port, aber nur dieser eine Weg.
  return (
    url.protocol === "http:" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
    url.pathname === "/callback" &&
    !url.search
  );
}

/** Ein Rückweg passt, wenn er angemeldet ist. Am eigenen Rechner zählt der Port nicht. */
function sameRedirect(registered: string, given: string): boolean {
  if (registered === given) return true;
  const [a, b] = [new URL(registered), new URL(given)];
  return a.protocol === "http:" && b.protocol === "http:" && a.hostname === b.hostname && a.pathname === b.pathname;
}

export function challengeMatches(verifier: string, challenge: string): boolean {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false;
  const [given, expected] = [createHash("sha256").update(verifier).digest("base64url"), challenge].map((text) => Buffer.from(text));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export type Client = { id: string; name: string; redirects: string[] };

export function registerClient(
  input: { name: unknown; redirects: unknown },
  now = Date.now(),
  db: DatabaseSync = database()
): Client | null {
  const redirects = Array.isArray(input.redirects) ? input.redirects.filter((entry) => typeof entry === "string") : [];
  if (redirects.length === 0 || redirects.length > 5 || !redirects.every(redirectAllowed)) return null;

  // Angemeldet, aber nie erlaubt: nach einem Tag vergessen.
  db.prepare("DELETE FROM access_client WHERE created_at < ? AND id NOT IN (SELECT client_id FROM access_grant)").run(now - DAY);
  const { fresh } = db.prepare("SELECT count(*) AS fresh FROM access_client WHERE created_at > ?").get(now - DAY) as { fresh: number };
  if (fresh >= MAX_NEW_CLIENTS_PER_DAY) return null;

  const name = typeof input.name === "string" && input.name.trim() ? input.name.trim().slice(0, 60) : "Claude";
  const client = { id: randomUUID(), name, redirects };
  db.prepare("INSERT INTO access_client (id, name, redirects, created_at) VALUES (?, ?, ?, ?)").run(
    client.id,
    name,
    JSON.stringify(redirects),
    now
  );
  return client;
}

export function clientById(id: string, db: DatabaseSync = database()): Client | null {
  const row = db.prepare("SELECT id, name, redirects FROM access_client WHERE id = ?").get(id) as
    | { id: string; name: string; redirects: string }
    | undefined;
  return row ? { id: row.id, name: row.name, redirects: JSON.parse(row.redirects) as string[] } : null;
}

export type AccessRequest = { client: Client; redirect: string; challenge: string; state: string };

/** Prüft, womit Claude auf `/freigabe` ankommt. Der Text sagt, was nicht stimmt. */
export function checkRequest(
  params: Record<string, string | undefined>,
  db: DatabaseSync = database()
): { ok: true; value: AccessRequest } | { ok: false; error: string } {
  const client = clientById(params.client_id ?? "", db);
  if (!client) return { ok: false, error: "Diese Anfrage kenne ich nicht. Bitte in Claude noch einmal auf Verbinden tippen." };
  const redirect = params.redirect_uri ?? "";
  if (!redirectAllowed(redirect) || !client.redirects.some((entry) => sameRedirect(entry, redirect))) {
    return { ok: false, error: "Der Rückweg passt nicht zu dieser Anfrage." };
  }
  if (params.response_type !== "code" || params.code_challenge_method !== "S256" || !params.code_challenge) {
    return { ok: false, error: "Die Anfrage ist unvollständig." };
  }
  return { ok: true, value: { client, redirect, challenge: params.code_challenge, state: params.state ?? "" } };
}

function store(
  grant: { token: string; kind: string; client: string; family: string; detail?: object; expires: number },
  db: DatabaseSync
): void {
  db.prepare("INSERT INTO access_grant (token, kind, client_id, family, detail, expires_at) VALUES (?, ?, ?, ?, ?, ?)").run(
    print(grant.token),
    grant.kind,
    grant.client,
    grant.family,
    JSON.stringify(grant.detail ?? {}),
    grant.expires
  );
}

export function issueCode({ client, redirect, challenge }: AccessRequest, now = Date.now(), db: DatabaseSync = database()): string {
  const code = secret("code");
  store({ token: code, kind: "code", client: client.id, family: randomUUID(), detail: { redirect, challenge }, expires: now + CODE_LIFE }, db);
  return code;
}

export type Tokens = { access_token: string; refresh_token: string; token_type: "Bearer"; expires_in: number };

type GrantRow = { token: string; client_id: string; family: string; detail: string; used: number; expires_at: number };

const lookUp = (token: string, kind: string, db: DatabaseSync) =>
  db.prepare("SELECT * FROM access_grant WHERE token = ? AND kind = ?").get(print(token), kind) as GrantRow | undefined;

function issueTokens(client: string, family: string, now: number, db: DatabaseSync): Tokens {
  db.prepare("DELETE FROM access_grant WHERE expires_at < ?").run(now);
  const tokens = { access: secret("damon"), refresh: secret("neu") };
  store({ token: tokens.access, kind: "zugang", client, family, expires: now + ACCESS_LIFE }, db);
  store({ token: tokens.refresh, kind: "erneuern", client, family, expires: now + REFRESH_LIFE }, db);
  return { access_token: tokens.access, refresh_token: tokens.refresh, token_type: "Bearer", expires_in: ACCESS_LIFE / 1000 };
}

/** Tauscht Code oder Erneuerungsschlüssel ein. `null` heisst: ungültig, abgelaufen oder schon benutzt. */
export function exchange(form: URLSearchParams, now = Date.now(), db: DatabaseSync = database()): Tokens | null {
  const read = (name: string) => form.get(name) ?? "";
  const client = read("client_id");
  const byCode = read("grant_type") === "authorization_code";
  if (!byCode && read("grant_type") !== "refresh_token") return null;

  const grant = lookUp(read(byCode ? "code" : "refresh_token"), byCode ? "code" : "erneuern", db);
  if (!grant || grant.client_id !== client || grant.expires_at < now) return null;

  const replayed = grant.used > 0 && (byCode || now - grant.used > REUSE_GRACE);
  if (replayed) {
    // Zweimal dasselbe heisst: Jemand hat mitgelesen. Dann gilt die ganze Kette nicht mehr.
    db.prepare("DELETE FROM access_grant WHERE family = ?").run(grant.family);
    return null;
  }
  if (byCode) {
    const { redirect, challenge } = JSON.parse(grant.detail) as { redirect: string; challenge: string };
    if (read("redirect_uri") !== redirect || !challengeMatches(read("code_verifier"), challenge)) return null;
  }
  if (grant.used === 0) db.prepare("UPDATE access_grant SET used = ? WHERE token = ?").run(now, grant.token);
  return issueTokens(client, grant.family, now, db);
}

export function accessValid(header: string | null, now = Date.now(), db: DatabaseSync = database()): boolean {
  const token = header?.match(/^Bearer ([\w-]{20,200})$/i)?.[1];
  if (!token) return false;
  const grant = lookUp(token, "zugang", db);
  return grant !== undefined && grant.expires_at >= now;
}

/** Wer gerade Zugang hat, für „Mehr“. */
export function connectedClients(now = Date.now(), db: DatabaseSync = database()): { id: string; name: string; since: number }[] {
  const rows = db
    .prepare(
      `SELECT id, name, created_at AS since FROM access_client
       WHERE id IN (SELECT client_id FROM access_grant WHERE kind = 'erneuern' AND expires_at > ?) ORDER BY created_at DESC`
    )
    .all(now) as { id: string; name: string; since: number }[];
  return rows.map((row) => ({ ...row }));
}

export function revokeClient(id: string, db: DatabaseSync = database()): void {
  db.prepare("DELETE FROM access_grant WHERE client_id = ?").run(id);
  db.prepare("DELETE FROM access_client WHERE id = ?").run(id);
}

/** Unter welcher Adresse Damon von aussen erreichbar ist. Der Proxy reicht sie durch. */
export function publicOrigin(headers: Headers): string {
  const host = headers.get("x-forwarded-host") ?? headers.get("host") ?? "localhost";
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  return `${headers.get("x-forwarded-proto") ?? (local ? "http" : "https")}://${host}`;
}
