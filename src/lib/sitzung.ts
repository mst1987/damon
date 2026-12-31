import { jwtVerify, SignJWT } from "jose";

/**
 * Die Anmeldung: ein Passwort, ein signiertes Cookie. Läuft auch in der
 * Middleware, deshalb nur Web-Krypto und keine Node-Module.
 *
 * Im Cookie steckt ein Fingerabdruck des Passworts. Ein neues Passwort meldet
 * damit alle Geräte ab.
 */

export const SESSION_COOKIE = "damon_sitzung";
export const SESSION_DAYS = 90;

export type SessionEnv = { password: string; secret: string };

/** `null`, solange die `.env` unvollständig ist – dann kommt niemand herein. */
export function sessionEnv(): SessionEnv | null {
  const password = process.env.DAMON_PASSWORT ?? "";
  const secret = process.env.AUTH_SECRET ?? "";
  return password && secret.length >= 32 ? { password, secret } : null;
}

async function digest(env: SessionEnv, value: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${env.secret}\n${value}`);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Vergleicht Fingerabdrücke gleicher Länge, ohne beim ersten Unterschied aufzuhören. */
export async function passwordMatches(given: string, env: SessionEnv): Promise<boolean> {
  const [a, b] = await Promise.all([digest(env, given), digest(env, env.password)]);
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}

export async function createSession(env: SessionEnv): Promise<string> {
  return new SignJWT({ pw: await digest(env, env.password) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(new TextEncoder().encode(env.secret));
}

export async function sessionValid(token: string | undefined, env: SessionEnv | null): Promise<boolean> {
  if (!token || !env) return false;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(env.secret), {
      algorithms: ["HS256"],
    });
    return payload.pw === (await digest(env, env.password));
  } catch {
    return false;
  }
}

/**
 * Bremst Durchprobieren: höchstens zehn Fehlversuche in fünf Minuten, für alle
 * zusammen. Es gibt nur einen Nutzer, und wer angemeldet ist, bleibt es.
 */
export function createThrottle(limit = 10, windowMs = 5 * 60_000) {
  let failures: number[] = [];
  return {
    blocked(now = Date.now()) {
      failures = failures.filter((at) => now - at < windowMs);
      return failures.length >= limit;
    },
    fail(now = Date.now()) {
      failures.push(now);
    },
  };
}
