import "server-only";

import type { Change, LetterKind, Ticket } from "@/lib/tickets-regeln";

/**
 * Der Bote zwischen Damon und Claude. Er kann zweierlei: abschicken und
 * nachsehen. Alles andere steht in `tickets.ts`, ein neuer Bote ersetzt nur
 * diese beiden.
 *
 * Bisher gibt es nur den Probeboten. Er schickt nichts hinaus.
 */

export type Letter = {
  kind: LetterKind;
  ticket: Ticket;
  /** Woran der Bote das Ticket draußen wiedererkennt. Beim ersten Mal `null`. */
  ref: string | null;
  /** Die Antwort auf die Frage oder was nicht stimmt. */
  text: string | null;
  /** Nimmt dieses Ticket ein anderes zurück, steht hier, woran der Bote das andere wiedererkennt. */
  undoes: string | null;
};

export type Sent =
  | { ok: true; ref: string }
  /** `voll`: In dieser Stunde geht nichts mehr. `netz`: Gerade nicht erreichbar. Beides wird später noch einmal versucht. */
  | { ok: false; why: "voll" | "netz" }
  /** Das nimmt er nicht an, auch später nicht. */
  | { ok: false; why: "nein"; text: string };

export type News = { ref: string; state: "arbeit" | "frage" | "testen" | "gescheitert" | "drin" | "haengt"; text?: string; choices?: string[]; link?: string; /** Was er geändert hat. */ changes?: Change[] };

export type Messenger = {
  /** Steht am Ticket: Nur der Bote, der es hinausgebracht hat, darf daran weitermachen. */
  name: string;
  /** Spielt er es nur durch? Dann sagt die Oberfläche das dazu. */
  probe: boolean;
  /**
   * Bringt etwas hinaus. Kommt derselbe Brief zweimal (gleiches Ticket, gleiche Art, gleicher Text), darf er draußen nur
   * einmal ankommen: Bricht die Verbindung nach dem Abschicken ab, versucht Damon es noch einmal.
   *
   * „uebernehmen“ kommt nur nach dem Test und dem OK des Nutzers. Steht `ticket.live` auf `false`, hat er dabei **nicht**
   * „online stellen“ gelesen: Ginge es trotzdem von selbst online, antwortet der Bote mit „nein“.
   */
  send: (letter: Letter) => Promise<Sent>;
  /**
   * Was seit dem letzten Brief geschehen ist. Wozu es nichts Neues gibt, fehlt. „drin“ meldet er erst, wenn es wirklich
   * so weit ist, bei `live` also wenn es online ist; „haengt“ mit Grund, wenn das nicht ging.
   */
  look: (refs: readonly string[]) => Promise<News[]>;
};

// --- Der Probebote -----------------------------------------------------------

const MINUTE = 60_000;
/** So viel nimmt er in einer Stunde an, damit man auch sieht, wie etwas ansteht. */
export const PROBE_PER_HOUR = 4;

/** So sieht es aus, wenn Claude dazuschreibt, was er geändert hat. */
const SAMPLE: Change[] = [
  { place: "Nur zur Probe: die erste Stelle", before: ["So sah es vorher aus."], after: ["So sieht es jetzt aus."], code: [{ sign: "-", text: "zeige(vorher)" }, { sign: "+", text: "zeige(jetzt)" }] },
  { place: "Nur zur Probe: eine zweite Stelle", before: [], after: ["Das hier ist neu dazugekommen."], code: [{ sign: "+", text: "zeige(neu)" }] },
];

/**
 * Spielt den ganzen Weg in ein paar Minuten durch, ohne Netz. Wie weit er ist,
 * rechnet er aus der Uhr: In `ref` steht, wann es losging und was geschehen soll.
 * Ein grosses Ticket scheitert beim ersten Mal und hängt nach dem ersten OK, sonst bekäme man das nie zu sehen.
 */
export function probeMessenger(now: () => number = Date.now): Messenger {
  let accepted: number[] = [];
  return {
    name: "probe",
    probe: true,
    async send({ kind, ticket }) {
      const at = now();
      accepted = accepted.filter((time) => time > at - 60 * MINUTE);
      if (kind !== "uebernehmen") {
        if (accepted.length >= PROBE_PER_HOUR) return { ok: false, why: "voll" };
        accepted.push(at);
      }
      const big = ticket.size === "groß";
      const ends = kind === "uebernehmen" ? (big && !ticket.reason ? "haengt" : "drin") : kind !== "ticket" ? "testen" : big ? "gescheitert" : "frage";
      return { ok: true, ref: `probe:${ticket.id}:${at}:${ends}` };
    },
    async look(refs) {
      return refs.flatMap((ref): News[] => {
        const [, , started, ends] = ref.split(":");
        const gone = now() - Number(started);
        if (gone < MINUTE) return [];
        if (ends === "drin") return [{ ref, state: "drin" }];
        if (ends === "haengt") return [{ ref, state: "haengt", text: "Nur zur Probe: Die Prüfung davor ist nicht durchgelaufen. Es ist alles noch wie vorher." }];
        if (gone < 3 * MINUTE) return [{ ref, state: "arbeit" }];
        if (ends === "frage") return [{ ref, state: "frage", text: "Nur zur Probe gefragt: Soll das auch für ältere Einträge gelten?", choices: ["Ja, für alle", "Nur für neue"] }];
        if (ends === "gescheitert") return [{ ref, state: "gescheitert", text: "Nur zur Probe: Das war zu groß für ein Mal. Im Projekt hat sich nichts geändert." }];
        return [{ ref, state: "testen", changes: SAMPLE }];
      });
    },
  };
}

const probe = probeMessenger();
/** Wer gerade läuft. Der echte Bote kommt hierher, sobald es einen Zugang und ein Ja dazu gibt. */
export const currentMessenger = (): Messenger => probe;
