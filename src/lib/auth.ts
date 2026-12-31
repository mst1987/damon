import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { SESSION_COOKIE, sessionEnv, sessionValid } from "@/lib/sitzung";

export async function loggedIn(): Promise<boolean> {
  return sessionValid((await cookies()).get(SESSION_COOKIE)?.value, sessionEnv());
}

/**
 * Steht am Anfang jeder Seite und jeder Server Action. Die Middleware leitet nur
 * bequem um; verlassen darf sich darauf nichts, was Daten liest oder schreibt.
 */
export async function requireLogin(): Promise<void> {
  if (!(await loggedIn())) redirect("/login");
}

/** Für Aufrufe aus der eigenen App ohne Server Action. `null` heisst: in Ordnung. */
export async function checkOwnRequest(request: Request): Promise<Response | null> {
  // Das Cookie allein genügt nicht: Eine Nachbar-Subdomain schickte es mit.
  if (request.headers.get("sec-fetch-site") !== "same-origin") {
    return Response.json({ ok: false }, { status: 403 });
  }
  return (await loggedIn()) ? null : Response.json({ ok: false }, { status: 401 });
}
