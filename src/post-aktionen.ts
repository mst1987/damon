"use server";

import { revalidatePath } from "next/cache";

import { requireLogin } from "@/lib/auth";
import { checkTask } from "@/lib/eingabe";
import * as handeln from "@/lib/handeln";
import type { Outcome } from "@/lib/handeln";
import { clearOut, isProtectKind } from "@/lib/post-ablage";
import { addBox, removeBox } from "@/lib/post-handeln";
import { isTopic } from "@/lib/post-fragen";
import { collectPost } from "@/lib/post-holen";
import { isFolder } from "@/lib/post-regeln";
import { isDay, isTime } from "@/lib/zeit";

/**
 * Was sich mit der Post tun lässt. Getan wird es in `handeln.ts` und
 * `post-handeln.ts`, hier stehen Anmeldung und Prüfung der Eingaben. Zurücknehmen
 * geht wie überall mit `takeBack` aus `aktionen.ts`.
 */

const str = (value: unknown) => (typeof value === "string" ? value : "");

async function act(run: () => Outcome | Promise<Outcome>): Promise<Outcome> {
  await requireLogin();
  const outcome = await run();
  revalidatePath("/", "layout");
  return outcome;
}

// --- Eine Mail ---------------------------------------------------------------

export async function settleMail(id: string): Promise<Outcome> {
  return act(() => handeln.settle(str(id)));
}

export async function trashMail(id: string): Promise<Outcome> {
  return act(() => handeln.trash(str(id)));
}

export async function bringBackMail(id: string): Promise<Outcome> {
  return act(() => handeln.bringBack(str(id)));
}

export async function laterMail(id: string, when: { day: string; time: string }): Promise<Outcome> {
  return act(() => {
    const day = str(when?.day);
    const time = str(when?.time) || "07:00";
    return isDay(day) && isTime(time) ? handeln.laterMail(str(id), { day, time }) : { ok: false, error: "Diesen Zeitpunkt gibt es nicht." };
  });
}

export async function putMail(id: string, folder: string): Promise<Outcome> {
  return act(() => (isFolder(folder) ? handeln.putIn(str(id), folder) : { ok: false, error: "Dieses Fach gibt es nicht." }));
}

export async function alwaysImportant(id: string): Promise<Outcome> {
  return act(() => handeln.always(str(id)));
}

export async function neverImportant(id: string): Promise<Outcome> {
  return act(() => handeln.never(str(id)));
}

/** `wide`: alles, was von derselben Firma oder Stelle kommt. */
export async function protectMail(id: string, wide = false): Promise<Outcome> {
  return act(() => handeln.protect(str(id), wide === true));
}

/** Den Titel hat der Nutzer gesehen und bestätigt. */
export async function taskFromMail(id: string, fields: { title: string; day: string; time: string }): Promise<Outcome> {
  return act(() => {
    const checked = checkTask(fields);
    return checked.ok ? handeln.taskFromMail(str(id), checked.value) : checked;
  });
}

// --- Antworten ---------------------------------------------------------------

/** Merkt sich den Entwurf nebenbei, ohne die Seiten neu zu laden. */
export async function saveReplyDraft(id: string, text: string): Promise<Outcome> {
  await requireLogin();
  return handeln.saveDraft(str(id), str(text));
}

/** Nur nach „Abschicken“: genau dieser Text an genau die gezeigte Adresse. */
export async function sendReply(id: string, letter: { to: string; text: string }): Promise<Outcome> {
  return act(() => handeln.queueReply(str(id), { to: str(letter?.to), text: str(letter?.text) }));
}

/** „Verstanden“ an einer Antwort, die nicht hinausging. Der Entwurf bleibt. */
export async function dismissReply(outId: string): Promise<Outcome> {
  return act(() => {
    clearOut(str(outId));
    return { ok: true, text: "Gut" };
  });
}

// --- Einstellungen -----------------------------------------------------------

export async function fetchPost(): Promise<Outcome> {
  return act(async () => {
    const { asked, failed } = await collectPost({ force: true });
    if (asked === 0) return { ok: false, error: "Es ist noch kein Postfach eingerichtet." };
    return failed === 0 ? { ok: true, text: "Ich habe nachgesehen" } : { ok: false, error: "Nicht jedes Postfach war erreichbar." };
  });
}

export async function addMailbox(fields: { address: string; password: string }): Promise<Outcome> {
  return act(() => addBox({ address: str(fields?.address), password: str(fields?.password) }));
}

export async function removeMailbox(id: string): Promise<Outcome> {
  return act(() => removeBox(str(id)));
}

/** `kind`: „arbeit“, „schule“, „familie“ oder einfach „schutz“. */
export async function protectSender(text: string, kind?: string): Promise<Outcome> {
  const wanted = str(kind);
  return act(() => handeln.protectSender(str(text), isProtectKind(wanted) ? wanted : "schutz"));
}

/** „Gehört … zur Familie?“ Nur ein klares `false` ist ein Nein. */
export async function answerFamily(address: string, yes: boolean): Promise<Outcome> {
  return act(() => handeln.answerFamily(str(address), yes !== false));
}

/** Die drei Fragen vor dem ersten Tipp auf Claude. Nur ein klares `null` heisst „Gibt es nicht“. */
export async function answerQuestion(topic: string, text: string | null): Promise<Outcome> {
  return act(() => (isTopic(topic) ? handeln.answerQuestion(topic, text === null ? null : str(text)) : { ok: false, error: "Diese Frage gibt es nicht." }));
}

export async function setFamilyNames(text: string): Promise<Outcome> {
  return act(() => handeln.setFamilyNames(str(text)));
}

export async function forgetRule(id: number): Promise<Outcome> {
  return act(() => handeln.forgetRule(Number(id)));
}
