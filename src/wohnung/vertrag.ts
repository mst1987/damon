import type { Ware } from "@/components/waren";
import type { RoutineInput } from "@/lib/eingabe";
import type { TaskSymbol } from "@/lib/symbol";
import type { Now } from "@/lib/zeit";
import type { Undo } from "@/lib/zurueck";

/**
 * Was zwischen der App und der gezeichneten Wohnung hin- und hergeht. Die App
 * (`lib/wohnung.ts`, `components/wohnung.tsx`) weiss, was ansteht, und führt
 * Handlungen aus. Die Wohnung (`wohnung/`) zeichnet, bewegt Damon und nimmt
 * Gesten entgegen. Keine Seite kennt die andere, nur diese Typen.
 */

export type RoomName = "kueche" | "heute" | "arbeit" | "gaming";

export type Picture = { kind: "aufgabe"; name: TaskSymbol } | { kind: "ware"; name: Ware };

/** Ein Zettel: eine Aufgabe, eine Ware oder eine Routine. */
export type Slip = {
  /** Eindeutig in der Wohnung: `damon:<id>`, `haushalt:<id>`, `ware:<id>`, `routine:<id>`. */
  id: string;
  title: string;
  /** Die grosse Zeile: „14:30“, „2 Liter“, „Mo bis Fr“. Leer, wenn es nichts zu sagen gibt. */
  head: string;
  /** Die kleine Zeile darunter, oder leer. */
  note: string;
  picture: Picture;
  tone: string;
  day: string | null;
  time: string | null;
  done: boolean;
  late: boolean;
  /** Kommt von selbst wieder. Künftige Tage einer Routine sind nur zum Ansehen. */
  routine: boolean;
  /** Was damit geht. Was fehlt, bietet Damon nicht an. */
  can: readonly ("done" | "reopen" | "later" | "move" | "skip" | "remove")[];
  /** Nur Routinen: diese Woche, Montag zuerst. */
  dots?: readonly ("geschafft" | "offen" | "frei")[];
};

/** Alles, was die Wohnung auslösen kann. `id` ist immer die eines Zettels. */
export type Call =
  | { do: "complete" | "reopen" | "skip" | "remove"; id: string }
  | { do: "later"; id: string; minutes: number }
  | { do: "schedule"; id: string; time: string }
  | { do: "move"; id: string; day: string }
  /** Freier Text aus dem Feld. Die App versteht Tag, Uhrzeit und Mengen; `day` gilt, wenn keiner drinsteht. */
  | { do: "write"; room: RoomName; text: string; day?: string }
  | { do: "routine"; fields: RoutineInput }
  | { do: "cart"; id: string; cart: boolean }
  | { do: "clearCart" }
  | { do: "suggestion"; key: string; yes: boolean; time: string }
  | { do: "idea"; id: number; yes: boolean }
  | { do: "closeDay"; closed: boolean }
  | { do: "undo"; undo: Undo };

/** Eine Antwort zum Antippen. */
export type Reply = { label: string } & ({ call: Call } | { href: string } | { ask: string } | { room: RoomName } | { close: true });

/** Was Damon von sich aus sagt: ein Tipp, eine Nachfrage, ein Vorschlag. Das Wichtigste zuerst. */
export type Remark = { key: string; label: string; text: string; replies: readonly Reply[] };

/** Was nach einer Handlung zu sagen ist. */
export type Said = { ok: boolean; text: string; undo?: Undo; replies?: readonly Reply[] };

export type Headline = { id: string; title: string; text: string; source: string; href: string; /** ISO-Zeit */ at: string };

export type HomeState = {
  now: Now;
  closed: boolean;
  /** Heute: Offenes und Erledigtes, nach Uhrzeit; ohne Uhrzeit ans Ende. */
  today: readonly Slip[];
  /** Was jetzt dran ist (`dueNow`), sonst `null`. */
  due: string | null;
  /** 42 Tage ab dem Montag der Woche, in der der Monat beginnt. */
  calendar: readonly { day: string; holiday: string | null; slips: readonly Slip[] }[];
  shopping: { status: "da" | "aus" | "fehler"; reason: string; open: readonly Slip[]; cart: readonly Slip[]; /** Was sonst oft gekauft wird. */ usual: readonly string[] };
  routines: readonly Slip[];
  streak: {
    /** So viele Tage in Folge war alles geschafft. */
    days: number;
    done: number;
    due: number;
    /** Die letzten 35 Tage, der älteste zuerst und an einem Montag beginnend: 0 bis 1, `null` wenn nichts dran war. */
    grid: readonly (number | null)[];
  };
  remarks: readonly Remark[];
  /** Kann man frei mit ihm reden? Sonst steht hier, warum nicht. */
  talk: { ready: boolean; reason: string };
  /** Dieser Zettel soll beim Öffnen vorn liegen (Hinweis, Widget). */
  focus: string | null;
  room: RoomName;
};

export type Bridge = {
  run: (call: Call) => Promise<Said>;
  /** Freies Gespräch. `onText` bekommt den ganzen bisherigen Text, so wie er entsteht. */
  ask: (text: string, onText: (soFar: string) => void) => Promise<Said>;
  news: () => Promise<readonly Headline[]>;
  go: (href: string) => void;
};

export type Home = { update: (state: HomeState) => void; show: (room: RoomName) => void; stop: () => void };
/** Baut die Wohnung in `host`. Wirft, wenn WebGL fehlt; dann zeigt die App die Liste. */
export type Mount = (host: HTMLElement, state: HomeState, bridge: Bridge) => Promise<Home>;
