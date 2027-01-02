import type { Call, HomeState, Said } from "@/wohnung/vertrag";
import { ahead } from "@/wohnung/vorgriff";

/**
 * Was in den Wagen kommt, geht nicht verloren, auch wenn der Laden ein Funkloch
 * ist. Jedes Abhaken wird zuerst auf dem Gerät aufgeschrieben und gilt sofort;
 * dann geht es an den Server. Klappt das nicht, versucht er es später noch
 * einmal, auch nach einem Neustart der App. Erledigt ist ein Wunsch erst, wenn
 * der Stand der App ihn zeigt. Je Ware zählt nur der letzte.
 */
export type Wishes = { /** Kennung des Zettels → liegt im Wagen? */ marks: Readonly<Record<string, boolean>>; /** „Fertig“ gesagt: Was im Wagen liegt, ist gekauft und soll weg, sobald alles angekommen ist. */ clear: boolean };
const NONE: Wishes = { marks: {}, clear: false };

/** Der Stand, als wäre alles Aufgeschriebene schon geschehen. */
export function wished(state: HomeState, { marks, clear }: Wishes): HomeState {
  const entries = Object.entries(marks);
  if (entries.length === 0 && !clear) return state;
  const next = ahead(state, entries.map(([id, cart]): Call => ({ do: "cart", id, cart })));
  return clear ? { ...next, shopping: { ...next.shopping, cart: [] } } : next;
}
/** Was davon noch aussteht, wenn der Server diesen Stand nennt. Fehlt die Liste ganz, weiss man es nicht. */
export function outstanding({ marks, clear }: Wishes, { shopping }: HomeState): Wishes {
  if (shopping.status !== "da") return { marks, clear };
  const open = new Set(shopping.open.map(({ id }) => id)), cart = new Set(shopping.cart.map(({ id }) => id));
  return { marks: Object.fromEntries(Object.entries(marks).filter(([id, inCart]) => (inCart ? open : cart).has(id))), clear: clear && cart.size > 0 };
}
export function parseWishes(text: string | null): Wishes {
  try {
    const { marks, clear } = JSON.parse(text ?? "{}") as { marks?: unknown; clear?: unknown };
    return { marks: typeof marks === "object" && marks !== null ? Object.fromEntries(Object.entries(marks).filter((entry): entry is [string, boolean] => entry[0].startsWith("ware:") && typeof entry[1] === "boolean")) : {}, clear: clear === true };
  } catch { return NONE; }
}

/** `lost` heisst: Der Server war gar nicht zu erreichen. */
export type Sent = Said & { lost?: boolean };
type Store = { read: () => string | null; write: (text: string) => void };
const KEY = "damon.wagen";
const local: Store = { read: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, write: (text) => { try { localStorage.setItem(KEY, text); } catch { /* Gesperrter Speicher: Dann hält es nur, solange die App offen ist. */ } } };

/** So lange wartet er bis zum nächsten Versuch, in Millisekunden. Sagt der Server selbst Nein, gibt er nach so vielen Malen auf. */
export const TRIES = [2000, 5000, 10_000, 20_000];
const LATER = "Gerade kein Empfang. Ich hab's mir gemerkt und trag es nach.";

/** Ein Wunsch: in den Wagen oder heraus, oder (ohne Kennung) alles als gekauft weg. */
type Wish = { id: string; cart: boolean; /** Noch nicht dort, angekommen, oder abgelehnt. */ state: "neu" | "da" | "nein"; times: number; said?: Said };
const ALL = "";

export class Keeper {
  private wishes: Map<string, Wish>; private busy: Promise<void> | null = null; private timer: ReturnType<typeof setTimeout> | undefined; private tries = 0; private asked = 0;
  /** Erreichen wir den Server gerade nicht? */
  lost = false;
  constructor(private send: (call: Call) => Promise<Sent>, private changed: () => void, private store: Store = local) {
    const { marks, clear } = parseWishes(store.read());
    this.wishes = new Map(Object.entries(marks).map(([id, cart]) => [id, { id, cart, state: "neu", times: 0 }]));
    if (clear) this.wishes.set(ALL, { id: ALL, cart: false, state: "neu", times: 0 });
  }
  private get list(): Wishes { const marks = [...this.wishes.values()].filter(({ id }) => id !== ALL); return { marks: Object.fromEntries(marks.map(({ id, cart }) => [id, cart])), clear: this.wishes.has(ALL) }; }
  private save() { this.store.write(JSON.stringify(this.list)); this.changed(); }
  /** Wie viele Wünsche noch nicht beim Server sind. */
  get waiting() { return [...this.wishes.values()].filter(({ state }) => state !== "da").length; }
  /** Kommt seit einer Weile keine Antwort? */
  get stuck() { return this.waiting > 0 && (this.lost || (this.busy !== null && Date.now() - this.asked > 5000)); }
  /** Der Stand, wie ihn der Mensch sehen soll. */
  over(state: HomeState) { return wished(state, this.list); }

  /** In den Wagen oder wieder heraus. Gilt sofort; die Antwort kommt, sobald feststeht, ob es angekommen ist. */
  mark(id: string, cart: boolean): Promise<Said> {
    // Wer nach „Fertig“ weiter einkauft, ist nicht fertig: Sonst räumte er das Neue gleich mit weg.
    if (this.wishes.get(ALL)?.state !== "da") this.wishes.delete(ALL);
    return this.add({ id, cart, state: "neu", times: 0 });
  }
  /** Alles im Wagen ist gekauft. */
  clear(): Promise<Said> { return this.add({ id: ALL, cart: false, state: "neu", times: 0 }); }
  private async add(wish: Wish): Promise<Said> {
    this.wishes.delete(wish.id); this.wishes.set(wish.id, wish); this.save();
    await this.flush();
    // War der Bote schon auf dem Rückweg, muss er noch einmal los.
    if (wish.state === "neu" && !this.lost) await this.flush();
    return wish.said ?? { ok: true, text: LATER };
  }

  /** Ein neuer Stand vom Server: Was er schon zeigt, ist erledigt. */
  arrived(state: HomeState) {
    const { marks, clear } = outstanding(this.list, state), before = this.wishes.size;
    for (const { id, state: now } of [...this.wishes.values()]) {
      // Aufgeräumt ist aufgeräumt: Liegt danach wieder etwas im Wagen, hat es jemand anders hineingelegt.
      if (id === ALL ? !clear || (now === "da" && state.shopping.status === "da") : !(id in marks)) this.wishes.delete(id);
    }
    if (this.wishes.size !== before) this.store.write(JSON.stringify(this.list));
  }
  /** Schickt ab, was noch wartet. Läuft schon einer, nimmt er das Neue mit. */
  flush(): Promise<void> {
    clearTimeout(this.timer);
    for (const wish of this.busy ? [] : this.wishes.values()) if (wish.state === "nein") wish.state = "neu";
    return (this.busy ??= this.work().finally(() => { this.busy = null; }));
  }
  private later() { clearTimeout(this.timer); this.timer = setTimeout(() => void this.flush(), TRIES[Math.min(this.tries, TRIES.length - 1)]); this.tries += 1; }
  /** Eins nach dem anderen, in der Reihenfolge, in der es geschah. Aufgeräumt wird erst, wenn alles andere dort ist. */
  private async work() {
    for (;;) {
      const all = [...this.wishes.values()], wish = all.find(({ id, state }) => id !== ALL && state === "neu") ?? all.find(({ id, state }) => id === ALL && state === "neu" && all.every((one) => one.id === ALL || one.state === "da"));
      if (!wish) break;
      this.asked = Date.now();
      const said = await this.send(wish.id === ALL ? { do: "clearCart" } : { do: "cart", id: wish.id, cart: wish.cart });
      if (said.lost) { this.later(); if (!this.lost) { this.lost = true; this.changed(); } return; }
      if (this.lost) { this.lost = false; this.tries = 0; this.changed(); }
      wish.said = said; wish.state = said.ok ? "da" : "nein"; wish.times += 1;
      // Lehnt er es immer wieder ab, steht es dort anders, und das gilt. Hat man es sich inzwischen anders überlegt, erst recht.
      if (!said.ok && wish.times >= TRIES.length && this.wishes.get(wish.id) === wish) { this.wishes.delete(wish.id); this.save(); }
    }
    if (this.waiting > 0) this.later(); else this.tries = 0;
  }
  stop() { clearTimeout(this.timer); }
}
