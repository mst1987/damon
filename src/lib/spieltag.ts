import type { Club, Football, Match, Score } from "@/lib/fussball-regeln";
import { addDays, daysAgo, weekday } from "@/lib/zeit";

/**
 * Was auf Damons Fernseher vom Lieblingsverein zu sehen ist: das nächste Spiel,
 * der Stand oder der Abpfiff. Rein. Eine Spielminute kennt die Quelle nicht
 * (`fussball-regeln.ts`), deshalb steht dort, von wann der Stand ist.
 */
export type Broadcast = {
  state: "next" | "soon" | "live" | "over"; home: Club; away: Club;
  /** Vor dem Spiel gibt es keinen. */ score: Score | null;
  /** Die Zeile oben: „läuft, Stand 15:52“. */ head: string;
  /** Vor dem Spiel gross in der Mitte: „Sa 15:30“. */ when: string;
};

const DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
/** „15:30“ heute, „Sa 15:30“ in dieser Woche, sonst mit Datum. Ist noch nicht angesetzt, ist auch die Uhrzeit nicht sicher. */
function kickoff({ day, time, open }: Match, today: string): string {
  if (day === today) return time;
  const date = `${Number(day.slice(8))}.${Number(day.slice(5, 7))}.`;
  return open ? `um den ${date}` : day < addDays(today, 7) ? `${DAYS[weekday(day) - 1]} ${time}` : `${date} ${time}`;
}

/** Ohne Verein oder ohne Daten bleibt der Fernseher aus. */
export function broadcastOf(football: Football | null, club: number | null, today: string): Broadcast | null {
  if (!football || club === null) return null;
  const plays = ({ home, away }: Match) => home.id === club || away.id === club, now = football.matches.find(plays);
  if (now) {
    const { home, away, state, score, day } = now, ago = daysAgo(day, today);
    if (state === "live") return { state, home, away, score: score ?? { home: 0, away: 0 }, head: `läuft, Stand ${football.at}`, when: "" };
    if (state === "soon") return { state, home, away, score: null, head: "Gleich geht es los", when: now.time };
    // Nach dem Spiel bleibt es bis zum nächsten Abend stehen. Fehlt das Ergebnis noch, sagt er auch das.
    if (state === "over" && score && ago <= 1) return { state, home, away, score, head: ago <= 0 ? "Abpfiff" : "Gestern", when: "" };
    if (state === "missing" && ago <= 1) return { state: "over", home, away, score, head: score ? "Letzter Stand" : "Noch kein Ergebnis", when: "" };
  }
  const next = football.next[club];
  return next ? { state: "next", home: next.home, away: next.away, score: null, head: "Nächstes Spiel", when: kickoff(next, today) } : null;
}
/** Dann sitzt er davor. */
export const isOnAir = (show: Broadcast | null): boolean => show?.state === "live" || show?.state === "soon";
/** Dasselbe als Satz. */
export function broadcastLine({ state, home, away, score, when, head }: Broadcast): string {
  const pair = `${home.short} gegen ${away.short}`, result = score ? `${score.home}:${score.away}` : "";
  if (state === "live") return `${pair} läuft, ${result}. ${head.slice(head.indexOf("Stand"))}.`;
  if (state === "soon") return `Gleich geht es los: ${pair}, Anpfiff ${when}.`;
  return state === "over" ? (result ? `${pair}, ${result}.` : `${pair} ist vorbei. Das Ergebnis fehlt noch.`) : `Als Nächstes ${pair}, ${when}.`;
}

// --- Farben ------------------------------------------------------------------

export const DYES = ["rot", "blau", "gruen", "gelb", "schwarz", "weiss"] as const;
export type Dye = (typeof DYES)[number];
/** Die Vereinsfarben der Liga, für Schal und Fernseher. Wer hier fehlt, etwa ein Aufsteiger, bekommt keinen Schal. Wappen nehmen wir nicht. */
const COLOURS: Readonly<Record<number, readonly Dye[]>> = {
  6: ["rot", "schwarz"], 7: ["gelb", "schwarz"], 9: ["blau", "weiss"], 16: ["weiss", "rot"], 31: ["blau", "schwarz"], 40: ["rot", "weiss"], 65: ["weiss", "rot"], 80: ["rot", "weiss", "gelb"], 81: ["rot", "weiss"],
  87: ["schwarz", "weiss", "gruen"], 91: ["schwarz", "weiss", "rot"], 95: ["rot", "weiss", "gruen"], 98: ["weiss", "schwarz", "rot"], 100: ["blau", "weiss", "schwarz"], 112: ["rot", "weiss", "schwarz"], 131: ["gruen", "weiss"], 134: ["gruen", "weiss"], 175: ["blau", "weiss"], 198: ["schwarz", "weiss"], 199: ["rot", "blau"], 1635: ["weiss", "rot"],
};
export const coloursOf = (club: number | null): readonly Dye[] | null => (club === null ? null : (COLOURS[club] ?? null));
