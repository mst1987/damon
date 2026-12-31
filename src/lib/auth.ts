import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { SESSION_COOKIE, sessionEnv, sessionValid } from "@/lib/sitzung";

/**
 * Steht am Anfang jeder Seite und jeder Server Action. Die Middleware leitet nur
 * bequem um; verlassen darf sich darauf nichts, was Daten liest oder schreibt.
 */
export async function requireLogin(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await sessionValid(token, sessionEnv()))) redirect("/login");
}
