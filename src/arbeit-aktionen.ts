"use server";

import { revalidatePath } from "next/cache";

import { doWork, loadWork, type WorkSaid } from "@/lib/arbeit";
import type { WorkBook } from "@/lib/arbeit-daten";
import { requireLogin } from "@/lib/auth";

/**
 * Was sich im Arbeitszimmer tun lässt. Gerechnet wird in `arbeit-schritte.ts`,
 * hier steht die Anmeldung; geprüft wird jeder Aufruf in `doWork`.
 */
export async function runWork(call: unknown): Promise<WorkSaid> {
  await requireLogin();
  const said = doWork(call);
  if (said.ok) revalidatePath("/", "layout");
  return said;
}

/** Der Stand von jetzt, etwa nachdem das Handy lange lag. */
export async function freshWork(): Promise<WorkBook> {
  await requireLogin();
  return loadWork();
}
