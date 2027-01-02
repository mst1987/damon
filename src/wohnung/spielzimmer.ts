import { CALM, type Play } from "@/figur3d/zocken";
import { chance } from "@/wohnung/pinsel";
import { bodyOf, gameAt, GAME_NAMES, GAMES, paintConsole, PAUSED, play, remark, startConsole, tellGame, type Console, type ConsoleEvent, type Favourites } from "@/wohnung/spiele";

/**
 * Was auf den Schirmen im Gaming-Zimmer läuft, und wer weiterspielt: Jeder Platz
 * hat seine eigene Konsole. Gespielt wird nur, solange Damon davor sitzt; steht
 * er auf, bleibt die Partie stehen, und kommt er bald wieder, geht es weiter.
 * Die Wohnung ruft `step` in jedem Bild und malt mit `paint`, wenn sich etwas
 * geändert hat.
 */
export type Sitting = {
  /** Wo er gerade spielt, oder null. */ spot: string | null; /** Was man dort spielt: mit Maus und Tastatur, mit dem Controller oder beides. */ only?: "maus" | "pad";
  /** Sekunden seit 1970: Danach richtet sich, welches Spiel dran ist. */ clock: number; /** Man spricht mit ihm. */ paused: boolean; /** „Weniger Bewegung“: Das Bild steht. */ still?: boolean;
};
/** So oft je Sekunde malt der Schirm. */
const BEATS = 10, /** Nach so langer Pause fängt er neu an, und so viele Sekunden liegen zwischen zwei Sätzen. */ FORGOTTEN = 180, QUIET = 110;
/** Was ihm immer einen Satz wert ist; der Rest nur ab und zu. */
const BIG: readonly ConsoleEvent[] = ["gewonnen", "verloren", "wechsel"];

export class Games {
  private readonly consoles = new Map<string, { console: Console; left: number }>();
  private rest = 0; private told = -Infinity; private count = 0; private spot: string | null = null;
  /** Steigt, sobald ein Schirm neu gemalt werden muss. */
  version = 0;
  /** Was er gerade mit Händen und Körper tut. */
  body: Play = CALM;
  /** `likes` sagt, was er gern spielt: 2 heisst doppelt so oft, 0 nie. */
  constructor(private readonly likes: Favourites = {}) {}

  /** Ein Bild weiter. Gibt zurück, was ihm dazu einfällt, oder null. */
  step(dt: number, { spot, only, clock, paused, still = false }: Sitting): string | null {
    this.spot = spot; if (!spot) { this.body = CALM; return null; }
    const choice = only ? GAME_NAMES.filter((name) => GAMES[name].with === only) : GAME_NAMES, want = gameAt(clock, choice, this.likes), seed = Math.floor(clock / 7) % 9973; let seat = this.consoles.get(spot);
    // Wer hereinkommt, findet ihn mitten in einer Partie.
    if (!seat || (clock - seat.left > FORGOTTEN && seat.console.game.game !== want)) { seat = { console: startConsole(want, seed, 8 + 22 * chance(seed)), left: clock }; this.consoles.set(spot, seat); this.version += 1; this.body = bodyOf(seat.console); }
    seat.left = clock; if (still) { this.body = { ...CALM }; return null; }
    this.rest += Math.min(dt, 0.25); if (this.rest < 1 / BEATS) return null;
    const events: ConsoleEvent[] = []; while (this.rest >= 1 / BEATS) { this.rest -= 1 / BEATS; seat.console = play(seat.console, 1 / BEATS, { want, paused }); events.push(...seat.console.events); }
    this.version += 1; this.body = bodyOf(seat.console);
    if (paused || clock - this.told < QUIET || !(events.some((event) => BIG.includes(event)) || (events.length > 0 && chance(clock * 1.3) < 0.06))) return null;
    const line = remark(seat.console, events, (this.count += 1)); if (line) this.told = clock; return line;
  }
  /** Läuft an diesem Platz gerade ein Spiel, und er sitzt davor? */
  runs(spot: string) { return this.spot === spot && this.consoles.has(spot); }
  /** Spielt er mit dem Controller? */
  get pad() { const seat = this.spot && this.consoles.get(this.spot); return !seat || GAMES[seat.console.menu?.to ?? seat.console.game.game].with === "pad"; }
  paint(spot: string, sheet: HTMLCanvasElement) { const seat = this.consoles.get(spot); if (seat) paintConsole(sheet, seat.console); }
  /** Was er sagt, wenn man ihn mitten im Spiel anspricht, und was auf „Was spielst du?“ kommt. */
  get pauses() { return PAUSED[(this.count += 1) % PAUSED.length]; }
  get tells(): string | null { const seat = this.spot && this.consoles.get(this.spot); return seat ? tellGame(seat.console) : null; }
}
