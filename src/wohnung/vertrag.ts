import type { DishPicture } from "@/components/gerichtbilder";
import type { Ware } from "@/components/waren";
import type { Area } from "@/lib/bereich";
import type { RoutineInput } from "@/lib/eingabe";
import type { MealBook } from "@/lib/essen";
import type { DayMeal, MealDay } from "@/lib/essen-antworten";
import type { MealStep } from "@/lib/essen-daten";
import type { Football } from "@/lib/fussball-regeln";
import type { HobbyStep, Shelf } from "@/lib/hobby-regeln";
import type { TaskSymbol } from "@/lib/symbol";
import type { Now } from "@/lib/zeit";
import type { Choice, Paper } from "@/lib/zeitung-regeln";
import type { Undo } from "@/lib/zurueck";
import type { PostDesk } from "@/wohnung/posttisch";
import type { WorkDesk } from "@/wohnung/werktisch";

/**
 * Was zwischen der App und der gezeichneten Wohnung hin- und hergeht. Die App
 * (`lib/wohnung.ts`, `components/wohnung.tsx`) weiss, was ansteht, und führt
 * Handlungen aus. Die Wohnung (`wohnung/`) zeichnet, bewegt Damon und nimmt
 * Gesten entgegen. Keine Seite kennt die andere, nur diese Typen.
 */

/** Die Zimmer, in denen es etwas zu tun gibt. Wo sie liegen und welche schon in der Leiste stehen, sagt der Hausplan (`wohnung/lageplan.ts`). */
export type RoomName = "kueche" | "heute" | "arbeit" | "gaming" | "post" | "projekte";

export type Picture = { kind: "aufgabe"; name: TaskSymbol } | { kind: "ware"; name: Ware };

/** Ein Zettel: eine Aufgabe, eine Ware oder eine Routine. */
export type Slip = {
  /** Eindeutig in der Wohnung: `damon:<id>`, `haushalt:<id>`, `ware:<id>`, `routine:<id>`, und `hobby:<art>` für ein Hobby ohne feste Tage. */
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
  /** Wozu es gehört, und damit, in welchem Zimmer es liegt. Waren haben keinen. */
  area?: Area;
  /** Was damit geht. Was fehlt, bietet Damon nicht an. */
  can: readonly ("done" | "reopen" | "later" | "move" | "skip" | "remove")[];
  /** Nur Waren: in welcher Abteilung sie stehen. */
  shelf?: string;
  /** Nur Waren: der Tag, seit dem sie fehlen. */
  since?: string;
  /** Nur Routinen: diese Woche, Montag zuerst. */
  dots?: readonly ("geschafft" | "offen" | "frei")[];
  /** Nur Routinen: wie oft in den letzten vier Wochen. */
  rate?: { done: number; due: number };
  /** Nur Hobbys ohne feste Tage: an wie vielen Tagen diese Woche schon, und wie oft man es sich vorgenommen hat. 0 heisst mal so, mal so. */
  week?: { done: number; goal: number };
};

/** Alles, was die Wohnung auslösen kann. `id` ist immer die eines Zettels. */
export type Call =
  | { do: "complete" | "reopen" | "skip" | "remove"; id: string }
  | { do: "later"; id: string; minutes: number }
  | { do: "schedule"; id: string; time: string }
  | { do: "move"; id: string; day: string }
  | { do: "area"; id: string; area: Area }
  /** Freier Text aus dem Feld. Die App versteht Tag, Uhrzeit und Mengen; `day` gilt, wenn keiner drinsteht. Aus „Arbeit“ und „Gaming“ bekommt er deren Bereich. */
  | { do: "write"; room: RoomName; text: string; day?: string }
  | { do: "routine"; fields: RoutineInput; area?: Area }
  | { do: "cart"; id: string; cart: boolean }
  | { do: "clearCart" }
  | { do: "suggestion"; key: string; yes: boolean; time: string }
  | { do: "idea"; id: number; yes: boolean }
  | { do: "closeDay"; closed: boolean }
  | { do: "meal"; step: MealStep }
  | { do: "hobby"; step: HobbyStep }
  | { do: "undo"; undo: Undo };

/** Was am Essensplan aufgehen soll: die Woche, Vorschläge für einen Tag oder die ganze Woche, ein Rezept, der Kühlschrank, „essen wir nicht“. */
export type MealPlace = { view: "woche" | "vorschlag" | "schrank" | "nicht" } | { view: "ideen" | "gericht"; day: string };
/** Ein Bild vor der Antwort. Ohne eines nimmt die Wohnung das Zeichen für das, was sie tut. */
export type ReplyPicture = { kind: "ware"; name: Ware } | { kind: "gericht"; name: DishPicture; /** Die Reste davon. */ rest?: boolean };

/** Eine Antwort zum Antippen. */
export type Reply = { label: string; picture?: ReplyPicture } & ({ call: Call } | { href: string } | { ask: string } | { room: RoomName } | { meals: MealPlace } | { close: true });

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
  /** Offenes ohne Tag, und was erst nach den sechs Wochen des Kalenders kommt. */
  later: readonly Slip[];
  /** Was heute als Block auf dem Stundenstreifen steht, etwa die Arbeitszeit. */
  blocks: readonly { from: string; to: string; name: string }[];
  /** Was jetzt dran ist (`dueNow`), sonst `null`. */
  due: string | null;
  /** 42 Tage ab dem Montag der Woche, in der der Monat beginnt. */
  calendar: readonly { day: string; holiday: string | null; slips: readonly Slip[] }[];
  shopping: { status: "da" | "aus" | "fehler"; reason: string; open: readonly Slip[]; cart: readonly Slip[]; /** Was sonst oft gekauft wird. */ usual: readonly string[]; /** Die Abteilungen auf der Liste, in der Reihenfolge, in der man durch den Laden geht. */ shelves?: readonly string[] };
  /** Was regelmässig wiederkommt: die Routinen, und die Hobbys ohne feste Tage (`week`). */
  routines: readonly Slip[];
  /** Die Serie der Hobbys. */
  streak: {
    /** So viele Wochen in Folge war mindestens die Hälfte geschafft. */
    weeks: number;
    /** Letzte Woche fiel aus. Die Serie wartet, bis diese Woche wieder etwas geht. */
    waits?: boolean;
    done: number;
    due: number;
    /** Die letzten 35 Tage, der älteste zuerst und an einem Montag beginnend: 0 bis 1, `null` wenn nichts dran war. */
    grid: readonly (number | null)[];
  };
  /** Der Hobbyraum: was im Regal steht, was er von sich aus fragt, und was er am hellen Fach sagt. */
  hobby?: { shelf: Shelf; ask: Remark | null; free: Remark; /** Der Lieblingsverein, wie in der Zeitung gewählt. */ club: number | null };
  remarks: readonly Remark[];
  /** Was es heute zu essen gibt; `null`, wenn noch nichts feststeht. */
  meal?: DayMeal | null;
  /** Der Essensplan für heute und die nächsten sechs Tage. */
  week?: readonly MealDay[];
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
  /** Die ganze Zeitung mit ihren Rubriken, und die Bundesliga. `null` heisst: gerade nicht zu bekommen, dann bleibt die letzte liegen. */
  paper: () => Promise<Paper | null>; football: () => Promise<Football | null>;
  /** Der Essensplan mit allem, was man zum Planen braucht. */ meals: () => Promise<MealBook | null>;
  /** Merkt sich Lieblingsrubriken und Verein. */ choose: (choice: Choice) => Promise<boolean>;
  go: (href: string) => void;
  /** In den Laden. Die App öffnet ihn über der Wohnung. */ shop: () => void;
};

export type Home = { /** Der Platz unten, auf dem die App die Zettel zeigt. */ tray: Tray; update: (state: HomeState) => void; show: (room: RoomName) => void; /** Hält still, solange der Laden darüber liegt. */ pause: (on: boolean) => void; stop: () => void; /** Der Tisch im Postzimmer: Darauf legt die App die Post. */ post: PostDesk; /** Die Schirme im Projektzimmer, und der Platz davor. */ work: WorkDesk };
/** Baut die Wohnung in `host`. Wirft, wenn WebGL fehlt; dann zeigt die App die Liste. */
export type Mount = (host: HTMLElement, state: HomeState, bridge: Bridge) => Promise<Home>;

/** Was der Laden auslösen kann. Haken gehen über `mark`: Die überstehen auch ein Funkloch (`wagen.ts`). */
export type ShopBridge = {
  run: Bridge["run"]; mark: (id: string, cart: boolean) => Promise<Said>; clear: () => Promise<Said>; leave: () => void;
  /** Wie viel noch nicht beim Server ist, und ob wir ihn gerade nicht erreichen. */
  net: () => { waiting: number; stuck: boolean };
};
export type Shop = { update: (state: HomeState) => void; stop: () => void };
/** Baut den Laden in `host`, den Gang mit dem Wagen. Auch er wirft, wenn WebGL fehlt. */
export type MountShop = (host: HTMLElement, state: HomeState, bridge: ShopBridge) => Promise<Shop>;

/** Was unten zum Abarbeiten liegt, so wie es gerade gilt. `state` zeigt schon, was man eben erst angetippt hat. */
export type TrayView = {
  state: HomeState; room: RoomName;
  /** Der ganze Bildschirm. */ size: { width: number; height: number; wide: boolean };
  /** Dieser Zettel soll zu sehen sein, mit `open` gleich samt Einzelheiten. `n` zählt jeden Wunsch. */ focus: { id: string; open: boolean; n: number } | null;
};
/** Die Ablage: Die Wohnung gibt den Platz und die Wege, wie es dort aussieht, weiss die App (`components/zettel/`). */
export type Tray = {
  host: HTMLElement;
  view: () => TrayView; watch: (show: () => void) => () => void;
  /** Führt etwas aus. Rückfragen kommen in `replies` zurück und werden gleich dort gestellt, alles andere sagt Damon. */
  run: (call: Call) => Promise<Said>;
  /** Abgehakt: wie `run`, nur dass Damon sich freut. `at` ist die Stelle auf dem Bildschirm. */ finish: (id: string, at: readonly [number, number]) => Promise<Said>;
  /** Schlägt den Essensplan auf, dort wo man hinwill. */ meals: (place: MealPlace) => void;
  /** Malt das Bild einer Sache auf dieses Blatt. */ paint: (sheet: HTMLCanvasElement, picture: Picture, title: string) => void;
  /** Gibt einen Finger oder das Mausrad ans Zimmer weiter, etwa zum Wischen ins nächste. */ pass: (event: Event) => void;
};
