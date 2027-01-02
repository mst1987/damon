import "server-only";

import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/**
 * Verschliesst die Passwörter der Postfächer: AES-256-GCM mit einem Schlüssel,
 * der aus `AUTH_SECRET` abgeleitet ist und nur hierfür gilt. Wer die Datenbank
 * hat, aber nicht die `.env`, hat damit nichts. Jedes Passwort hängt an seinem
 * Postfach (`owner`), es lässt sich also nicht in ein anderes umhängen.
 */

const PURPOSE = "damon/post/postfach-passwort/v1";

function key(): Buffer | null {
  const secret = process.env.AUTH_SECRET ?? "";
  return secret.length >= 32 ? Buffer.from(hkdfSync("sha256", secret, "", PURPOSE, 32)) : null;
}

export const canLock = () => key() !== null;

export function lock(password: string, owner: string): string {
  const secret = key();
  if (!secret) throw new Error("AUTH_SECRET fehlt");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secret, iv).setAAD(Buffer.from(owner));
  const data = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), data].map((part) => (typeof part === "string" ? part : part.toString("base64url"))).join(".");
}

/** `null` heisst: verändert, für ein anderes Postfach oder mit einem anderen `AUTH_SECRET` verschlossen. */
export function unlock(locked: string, owner: string): string | null {
  const secret = key();
  const [version, iv, tag, data] = locked.split(".");
  if (!secret || version !== "v1" || !iv || !tag || data === undefined) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", secret, Buffer.from(iv, "base64url"), { authTagLength: 16 });
    decipher.setAAD(Buffer.from(owner)).setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
