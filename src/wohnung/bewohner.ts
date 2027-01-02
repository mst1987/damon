import { TRICK_MS, type Trick } from "@/components/nummern";
import { Motion } from "@/figur3d/bewegung";
import { paceTo } from "@/figur3d/gang";
import { bring, GRIPS, padFrame, type Hand, type Look } from "@/figur3d/haltung";
import { HOLD } from "@/figur3d/hand";
import { sorting, sortingProps } from "@/figur3d/sortieren";
import { FLOWS, leafOf, lying, painting, propsOf, reaching, reading, SEAT, sitting, SPOUT, steppedBack, typing, watering } from "@/figur3d/taetigkeit";
import { creepTo, edgeOf, Mount } from "@/figur3d/sprung";
import { CALM, follow, mousing, padding, type Play } from "@/figur3d/zocken";
import { handsOf, spineOf, trunkOf } from "@/figur3d/rumpf";
import { chain, clamp, direction, ease, move, point, stretch, turn, type M4, type V3 } from "@/figur3d/mathe";
import { BACK, beamAt, GONE, type Beam } from "@/wohnung/beamen";
import { fromRoom, furniturePoint, GROUPS, inGroup, inRoom, roomOf, STANDS, type GroupName } from "@/wohnung/lageplan";
import { BEANBAG, BEANBAG_YAW, DINNER, EASEL, FRIDGE, HANDLE, LAID, MAT, OFFICE_SEAT, onPicture, PC_PLACE, PC_YAW, PLANT, PLAY, POT, POT_ROOM, READING_SEAT, READING_YAW, TV_SEAT, type RoomName } from "@/wohnung/moebel";
import { POST, POST_PLANT, SLOT } from "@/wohnung/moebel-post";
import { PROJEKTE } from "@/wohnung/moebel-projekte";
import { chance } from "@/wohnung/pinsel";
import type { SpotName } from "@/wohnung/tagesablauf";
import type { Sheet, Speck } from "@/wohnung/welt";
import { along, wayTo, type Way } from "@/wohnung/wege";
import { PAGE } from "@/wohnung/blatt";
import { Newspaper, type News } from "@/wohnung/zeitung";

/**
 * Damon wohnt hier. Er hat in jedem Zimmer Plätze, kennt den Weg dorthin, hüpft
 * auf Stühle, die für ihn zu hoch sind, und tut dort etwas. Orte stehen in
 * Einheiten der Welt (eine sind hundert der Möbel); `SIZE` sagt, wie gross eine
 * Einheit seines Körpers darin ist. Was er anfasst, wird immer aus der Welt
 * zurückgerechnet: So liegt die Hand wirklich am Griff, egal wie gross er ist.
 */
export const SIZE = 0.0086;
/** So hoch ist er, mit Hörnern, im Stehen; und so viel davon bleibt über dem Polster, wenn er sitzt. */
export const TALL = { stands: 200 * SIZE, sits: 158 * SIZE, mouth: 124 * SIZE, seated: 82 * SIZE };

export type Act = "steht" | "tippt" | "spielt" | "sitzt" | "schaut" | "schlaeft" | "liest" | "zeitung" | "giesst" | "kocht" | "trinkt" | "oeffnet" | "zeigt" | "pause" | "stellt" | "fiebert" | "trainiert" | "malt" | "sortiert";
export type Spot = { at: V3; yaw: number; act: Act; /** Steht oder sitzt er erhöht: Bis hierher geht er, die letzten Schrittchen bis an die Kante macht er rückwärts. */ from?: V3; /** Legt er sich dort hin: Er setzt sich erst vorn auf die Kante und rutscht im Umsinken bis hierher. */ lies?: V3; /** Steht vorn etwas im Weg, setzt er sich von der Seite: zuerst hierher, dann dreht er sich und rutscht bis `at`. */ perch?: V3; /** Davor steht ein Tisch: Beim Drehen nimmt er die Hände darüber. */ table?: true; /** Auf dieser Seite hat sein Schweif Platz: links (1, das ist er gewohnt) oder rechts (-1). */ tail?: 1 | -1 };
/** Ein Platz auf einem Stuhl: `edge` ist die Vorderkante des Polsters, von der Mitte aus. Dort ist seine Kniekehle. */
const seat = ([x, , z]: V3, high: number, edge: number, yaw = 0): V3 => { const ahead = edge / 100 - SEAT.ahead * SIZE; return [x / 100 + ahead * Math.sin(yaw), high, z / 100 + ahead * Math.cos(yaw)]; };
/** Ein Platz an einem Möbel, das man umstellen kann: gemessen wie das Möbel selbst, in Einheiten der Welt. */
const by = (group: GroupName, [x, y, z]: V3): V3 => { const [a, b, c] = inGroup(group, [x * 100, y * 100, z * 100]); return [a / 100, b / 100, c / 100]; };
/** Die Couch: Die Vorderkante des Polsters ist bei -347. Zum Schlafen rutscht er in die Mitte. */
const SOFA = by("couch", [-2.5, 0.43, -3.47 - SEAT.ahead * SIZE]), BEDSIDE = by("couch", [-2.45, 0.43, -3.47 - SEAT.ahead * SIZE]), BED = by("couch", [-2.45, 0.43, -3.78]), COUCH_YAW = GROUPS.couch.yaw;
export const SPOTS = {
  kueche: {
    platz: { at: [0.1, 0, -0.45], yaw: -0.1, act: "steht" },
    kuehlschrank: { at: [0.6, 0, -3.3], yaw: 2.5, act: "oeffnet", tail: -1 },
    herd: { at: [-1.1, 0.26, -3.7], yaw: 1.6, act: "kocht", from: [-1.1, 0, -2.86], tail: -1 },
    tisch: { at: seat(DINNER, 0.38, 23), yaw: -0.2, act: "trinkt", perch: [2.84, 0.38, -3.06], from: [2.39, 0, -3.46], table: true, tail: -1 },
  },
  heute: {
    platz: { at: [0.5, 0, 0.5], yaw: -0.1, act: "steht" },
    fenster: { at: [2.5, 0, -3.88], yaw: Math.PI + 0.25, act: "schaut" },
    sofa: { at: SOFA, yaw: COUCH_YAW, act: "sitzt", from: by("couch", [-2.5, 0, -2.98]) },
    zeitung: { at: SOFA, yaw: COUCH_YAW, act: "zeitung", from: by("couch", [-2.5, 0, -2.98]) },
    nickerchen: { at: BEDSIDE, yaw: COUCH_YAW, act: "schlaeft", from: by("couch", [-2.45, 0, -2.98]), lies: BED },
    fernseher: { at: by("couch", [TV_SEAT.at[0] / 100, 0.43, TV_SEAT.at[2] / 100]), yaw: COUCH_YAW + TV_SEAT.yaw, act: "spielt", from: by("couch", [TV_SEAT.from[0] / 100, 0, TV_SEAT.from[2] / 100]) },
    sessel: { at: seat(READING_SEAT, 0.415, 38, READING_YAW), yaw: READING_YAW, act: "liest", from: by("leseecke", [1.64, 0, -2.42]) },
    staffelei: { at: [EASEL[0] / 100 - 0.635, 0, EASEL[2] / 100 + 0.21], yaw: 1.0, act: "malt" },
    pflanze: { at: [PLANT[0] / 100 - 0.64, 0, PLANT[2] / 100 - 0.46], yaw: 0.8, act: "giesst", tail: -1 },
  },
  arbeit: {
    platz: { at: [OFFICE_SEAT[0] / 100, 0.472, -2.39 - 41 * SIZE], yaw: 0, act: "tippt", perch: [-0.83, 0.472, -2.93], from: [-0.14, 0, -3.05], table: true },
    tafel: { at: [0.84, 0, -3.84], yaw: 0.95, act: "zeigt" },
    kaffee: { at: [2.66, 0, -3.7], yaw: -0.5, act: "pause" },
  },
  gaming: {
    platz: { at: [PC_PLACE[0] / 100, PC_PLACE[1] / 100, PC_PLACE[2] / 100], yaw: PC_YAW, act: "spielt", perch: [-1.81, PC_PLACE[1] / 100, -3.23], from: [-2.45, 0, -2.95], table: true },
    sack: { at: seat(BEANBAG, 0.4, 59, BEANBAG_YAW), yaw: BEANBAG_YAW, act: "spielt", from: by("konsole", [2.36, 0, -2.81]) },
    anpfiff: { at: seat(BEANBAG, 0.4, 59, BEANBAG_YAW), yaw: BEANBAG_YAW, act: "fiebert", from: by("konsole", [2.36, 0, -2.81]) },
    regal: { at: [1.66, 0, -3.5], yaw: -1.5, act: "stellt" },
    matte: { at: [MAT[0] / 100 + 0.02, 0.03, MAT[2] / 100 + 0.12], yaw: GROUPS.sport.yaw - 0.3, act: "trainiert" },
  },
  post: POST.spots, projekte: PROJEKTE.spots,
} as const satisfies Record<RoomName, Partial<Record<SpotName, Spot>>>;
const spotOf = (room: RoomName, name: SpotName): Spot => (SPOTS[room] as Partial<Record<SpotName, Spot>>)[name] ?? SPOTS[room].platz;
export const hasSpot = (room: RoomName, name: SpotName) => name in SPOTS[room];
/** Dabei sitzt er: Die Füsse hängen frei. */
const SITS = new Set<Act | "geht">(["tippt", "spielt", "fiebert", "sitzt", "schlaeft", "liest", "zeitung", "trinkt"]);
const grip = (name: string): Hand => (name in GRIPS ? name : "ruht") as Hand;

const mixed = (a: number, b: number, t: number) => a + (b - a) * t;
const wave = (time: number, period: number, shift = 0) => Math.sin((time / period + shift) * Math.PI * 2);
/** In Metern je Sekunde. Gerannt wird nur, wenn wir schon weiter sind als er. */
/** Welt-Einheiten je Sekunde. Beim Gehen ist es das Tempo, das zu seinen kurzen Beinen passt (`gang.ts`), und so schnell dreht er sich in einer Kurve höchstens. */
const WALK = 0.96, /** Durch die halbe Wohnung geht er zügig. */ BRISK = 1.6, RUN = 3.3, TURNS = 3.5, /** Wie schnell er auf dem Polster an seinen Platz rutscht, als Anteil je Sekunde. */ SLIDES = 6;
export type Prop = { name: string; model: M4 };

export class Resident {
  readonly body = new Motion();
  at: [number, number, number] = [0, 0, 0];
  room: RoomName = "heute";
  /** Auf welcher Etage er ist; die Höhe in `at` zählt ab ihrem Boden. */
  storey = 0;
  name: SpotName = "platz";
  /** Er steht, wo man hingetippt hat, statt auf einem seiner Plätze. */
  private stray: { at: V3; yaw: number; storey: number } | null = null;
  act: Act | "geht" = "steht";
  /** Sekunden, seit er das tut. */
  since = 0;
  time = 0;
  gaze = { x: 0, y: 0 };
  trick: { name: Trick; since: number } | null = null;
  /** Bewegt er gerade den Mund? */
  speaks = false;
  /** Wird er eilig, tippt er schneller; freut er sich beim Spielen, reisst er die Arme hoch. */
  rush = 0;
  cheer = 0;
  /** Was im Spiel gerade geschieht, und ob er es mit dem Controller spielt. Ohne Spiel sitzt er ruhig davor. */
  game: Play = CALM;
  pad = true;
  /** Der Schal, den er am Spieltag trägt: die Namen seiner Teile. */
  scarf: readonly string[] = [];
  /** Man sieht sich gerade seinen Schirm an: Er lehnt sich aus dem Bild. */
  yields = false;
  private gives = 0;
  /** Dasselbe Spiel, weich für jedes Bild; und wo die Maus unter seiner Hand liegt (in seinen Massen). */
  private shown = CALM;
  private mouse: V3 | null = null;
  /** Wo auf der Leinwand seine Pinselspitze gerade ist, ob sie aufliegt, und ob er sie gerade in Farbe taucht (0 bis 1). */
  stroke = { u: 0.5, v: 0.5, on: 0, dips: 0 };
  /** Wie weit die Kühlschranktür offen ist: Solange er sie zieht, geht die Hand mit. */
  door = 0;
  /** Wohin auf der Tafel er zeigt: 0 ist Montag, 6 der Sonntag. */
  column = 2;
  /** Hört er gerade zu? Dann wendet er sich uns zu. */
  listens = false;
  /** Er beamt sich gerade dorthin. */
  private leap: { room: RoomName; name: SpotName; t: number; there: boolean } | null = null;
  get beam(): Beam | null { return this.leap && beamAt(this.leap.t); }
  /** Er wacht gerade auf und will dann dorthin. */
  private wakes: { room: RoomName; name: SpotName; /** Oder zu dieser Stelle. */ to?: { at: V3; storey: number; room: RoomName } } | null = null;
  /** So lange bleibt er uns noch zugewandt, wenn er sich zum Reden umgedreht hat. */
  private toUs = 0;
  private way: Way | null = null;
  private gone = 0;
  private speed = 0;
  private heading = 0;
  /** Er setzt sich gerade, steht gerade auf oder hüpft auf eine Stufe: wie weit er damit ist, von wo nach wo, und wohin er dabei schaut. `then` ist, was wir inzwischen von ihm wollen. */
  private hop: { mount: Mount; from: V3; to: V3; /** So weit muss er vorher noch rutschen, bis er bei `from` ist. */ slips: [x: number, z: number]; /** Steht vor dem Sitz ein Tisch: in welcher Richtung. */ table?: number; tail: 1 | -1; rest: number; then?: { room: RoomName; name: SpotName; to?: { at: V3; storey: number; room: RoomName } } } | null = null;
  /** Wie weit er in diesem Bild wirklich gekommen ist, und ob er dabei nur Schrittchen macht. */
  private moved: { x: number; z: number } | undefined;
  private small = false;
  private turning = 0;
  /** Wohin der Löffel zeigt. */
  private aim: V3 | null = null;
  private last: Look | null = null;
  /** Wie gross das Ding in seiner Hand schon ist, und was es zuletzt war. */
  private grown = 0;
  private carried: { act: Act; props: Prop[] } | null = null;
  private readonly paper = new Newspaper();
  /** Hat er die Zeitung in der Hand, und sei es noch im Weglegen? */
  private get papers() { return (this.carried?.act ?? this.act) === "zeitung"; }
  /** Wo die Zeitung auf dem Sofa liegt, von ihm aus gemessen. */
  private get laid(): M4 { const [x, y, z] = furniturePoint("heute", LAID.at), { at } = this; return chain(move((x - at[0]) / SIZE, (y - at[1]) / SIZE, (z - at[2]) / SIZE), turn(0, STANDS.heute.yaw, 0), turn(...LAID.turned)); }
  /** Wie sehr er gerade redet, weich. */
  private chat = 0;

  private get spot(): Spot { const { stray } = this; return stray ? { at: inRoom(this.room, stray.at), yaw: stray.yaw - STANDS[this.room].yaw, act: "steht" } : spotOf(this.room, this.name); }
  /** Der Schirm vor ihm, samt Tasten und Maus. */
  private get before() { const game = this.stray ? undefined : PLAY[this.name]; return game?.room === this.room ? game : undefined; }
  /** Wohin er den Kopf nimmt, damit man an ihm vorbei auf den Schirm sieht: in seinen Massen. */
  private get duck() { const { before, gives } = this, { yaw, at } = this.spot; if (!before || gives < 0.01) return undefined; const way = 34 * gives * Math.sign(at[0] - before.screen[0] / 100); return { x: way * Math.cos(yaw), z: way * Math.sin(yaw) }; }
  private place(room: RoomName, at: V3): V3 { return fromRoom(room, at); }
  /** Wohin er an seinem Platz schaut, in der Wohnung gemessen. */
  private get facing() { return STANDS[this.room].yaw + this.spot.yaw; }
  /** Wo er wirklich steht: Beim Malen geht er vor der Leinwand hin und her. */
  get here(): V3 { const { x, z } = this.body.now; return [this.at[0] + x * SIZE, this.at[1], this.at[2] + z * SIZE]; }
  /** Ein Punkt der Welt, so wie er ihn vor sich hat: in Einheiten seines Körpers, nach seiner Drehung. */
  private mine([x, y, z]: V3): V3 {
    const [dx, dy, dz] = [(x - this.at[0]) / SIZE, (y - this.at[1]) / SIZE, (z - this.at[2]) / SIZE], [s, c] = [Math.sin(this.facing), Math.cos(this.facing)];
    return [c * dx - s * dz, dy, s * dx + c * dz];
  }
  /** Ein Punkt an einem Möbel, in Einheiten der Möbel vom Zimmer aus. */
  private thing(at: V3): V3 { return this.mine(furniturePoint(this.room, at)); }

  /** Sofort dorthin. */
  put(room: RoomName, name: SpotName = "platz") {
    Object.assign(this, { room, name, stray: null, storey: roomOf(room).storey, way: null, hop: null, speed: 0, turning: 0, since: 5, trick: null, wakes: null, carried: null, grown: 0, toUs: 0, leap: null });
    this.at = [...this.place(room, this.spot.lies ?? this.spot.at)]; this.act = this.spot.act;
    this.body.settle({ ...this.moment(), walk: 0, step: 0, pace: 0 });
    for (let n = 0; n < 60; n += 1) this.step(1 / 60);
  }
  /** In ein anderes Zimmer geht es ohne Fussweg. Überlegt man es sich unterwegs anders, kommt er gleich am neuen Ziel heraus. */
  beamTo(room: RoomName, name: SpotName = "platz") {
    if (this.leap && !this.leap.there) Object.assign(this.leap, { room, name });
    else if (room === this.room) this.go(room, name);
    else this.leap = { room, name, t: 0, there: false };
  }
  /** Er macht sich auf den Weg. Wechselt er nur, was er am selben Platz tut, bleibt er sitzen. */
  go(room: RoomName, name: SpotName = "platz", anyway = false) {
    if (this.leap && !this.leap.there) return this.beamTo(room, name);
    if (this.stray && !this.wakes) { Object.assign(this, { room, name, stray: null, since: 0, trick: null, act: "geht", turning: 0, gone: 0, way: null }); return; }
    if (!anyway && room === this.room && name === this.name) { if (this.hop) this.hop.then = undefined; if (this.wakes) Object.assign(this, { wakes: null, act: this.spot.act, since: 0 }); return; }
    // Setzt er sich gerade erst, bringt er das zu Ende und steht dann wieder auf.
    if (this.hop && this.hop.to[1] > this.hop.from[1]) { if (this.hop.mount.stands) this.hop = null; else { this.hop.then = { room, name }; return; } }
    const old = this.spot, next = spotOf(room, name), sits = this.act !== "geht" && !this.hop && old.from !== undefined;
    // Die Zeitung legt er erst neben sich, dann tut er etwas anderes.
    if (this.papers && this.grown > 0 && (this.act === "zeitung" || this.wakes)) { if (!this.wakes) { this.act = "sitzt"; this.since = 0; } this.wakes = { room, name }; return; }
    if (!anyway && room === this.room && sits && next.from && Math.hypot(old.at[0] - next.at[0], old.at[2] - next.at[2]) < 0.15) { Object.assign(this, { name, act: next.act, since: 0, wakes: null }); this.body.now.drop = 0; return; }
    // Wer liegt, setzt sich erst auf. Dann steht er auf und geht.
    if (this.act === "schlaeft" || this.wakes) { if (!this.wakes) { this.act = "sitzt"; this.since = 0; this.body.now.drop = 0; } this.wakes = { room, name }; return; }
    const seat = SITS.has(this.act), up = old.from && this.act !== "geht" ? this.edge(this.room, old) : null, sat = old.perch && this.place(this.room, old.perch), table = old.table && this.facing, { tail } = old;
    Object.assign(this, { room, name, since: 0, trick: null, cheer: 0, act: "geht", turning: 0, gone: 0, way: null });
    if (up) this.hop = this.mounts(up, seat, { table, tail }, sat);
  }
  /** Wo er vor einem Sitz oder einer Stufe steht, gleich an der Kante. */
  private edge(room: RoomName, { at, perch = at, from, act }: Spot): V3 { const [a, b] = [this.place(room, perch), this.place(room, from!)], [x, z] = edgeOf([b[0], b[2]], [a[0], a[2]], SITS.has(act) ? "seat" : "step", SIZE); return [x, b[1], z]; }
  /** Von hier nach `to`, hinauf oder herunter. Auf einen Sitz geht es mit dem Rücken voran. */
  private mounts(to: V3, seat: boolean, { table, tail }: { table?: number; tail?: 1 | -1 }, from: V3 = [...this.at]) {
    const [x, y, z] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], rest = seat && y > 0 ? Math.atan2(-x, -z) : Math.atan2(x, z);
    // Der Schweif bleibt auf der Seite, auf der kein Tisch ist.
    return { mount: new Mount({ rise: y / SIZE, far: Math.hypot(x, z) / SIZE, seat }), from, to, slips: [this.at[0] - from[0], this.at[2] - from[2]] as [number, number], table, rest, tail: table === undefined ? (tail ?? 1) : Math.sin(table - rest) > 0 ? (-1 as const) : (1 as const) };
  }
  /** Er geht zu einer Stelle auf dem Boden und bleibt dort stehen, auch hinter der nächsten Tür. Gemessen in der Wohnung. */
  stroll([x, , z]: V3, storey = this.storey, room = this.room) {
    if (this.leap) return;
    if (!this.stray) { this.go(this.room, "platz", true); if (this.hop?.then) { this.hop.then.to = { at: [x, 0, z], storey, room }; return; } if (this.wakes) { this.wakes.to = { at: [x, 0, z], storey, room }; return; } }
    const [dx, dz] = [x - this.at[0], z - this.at[2]];
    Object.assign(this, { room, name: "platz", stray: { at: [x, 0, z], yaw: Math.hypot(dx, dz) > 0.2 ? 0.55 * Math.atan2(dx, Math.max(0.2, dz)) : 0, storey }, since: 0, trick: null, act: "geht", turning: 0, gone: 0, way: null });
  }
  get strays() { return this.stray !== null; }
  /** Wohin er zu Fuss muss. */
  private get goal(): V3 { return this.place(this.room, this.spot.from ?? this.spot.at); }
  play(name: Trick) { if (this.act === "steht") this.trick = { name, since: 0 }; }
  get busy() { return this.act === "geht" || this.wakes !== null || this.hop !== null || this.trick !== null || this.leap !== null; }
  get sits() { return SITS.has(this.act); }
  /** Wo sein Mund ist, und wie hoch er gerade ragt: für die Sprechblase und die Kamera. */
  get mouth(): V3 { const [x, y, z] = this.here; return this.act === "schlaeft" ? [x - 0.5, y + 0.3, z + 0.2] : [x + 0.2 * Math.sin(this.body.now.yaw), y + (this.sits ? TALL.seated : TALL.mouth), z + 0.2 * Math.cos(this.body.now.yaw)]; }
  /** Was er gerade in der Hand hat, liegt nicht mehr an seinem Platz. */
  has(act: Act | "maus") { return act === "maus" ? this.mouse !== null : this.grown > 0 && this.carried?.act === act; }
  /** So breit muss das Bild sein, damit er ganz darauf ist, und wo dann die Mitte ist. Spielt er, gehört der Schirm dazu. */
  get span(): { wide: number; aside: number; /** Und so viel weiter hinten und tiefer. */ deep?: number; low?: number; /** So weit gehen wir um ihn herum. */ round?: number } {
    // Sitzt er mit dem Rücken zu uns am Schirm, gehen wir zur Seite: So sehen wir, was er spielt, und wie er dabei schaut. Die Mitte liegt zwischen ihm und dem Schirm.
    const screen = this.act === "spielt" || this.act === "fiebert";
    if (screen && this.before && Math.cos(this.spot.yaw) < 0) {
      const { yaw } = this.spot, [x, , z] = inRoom(this.room, this.at), { screen } = this.before;
      return { wide: 2.3, aside: 0.4 * (screen[0] / 100 - x), deep: 0.4 * (screen[2] / 100 - z), low: 0.7 * Math.max(0, 1.1 - screen[1] / 100), round: yaw + (Math.sin(-yaw) < 0 ? -1 : 1) * 1.35 };
    }
    if (screen && this.before) { const beside = this.before.screen[0] / 100 - inRoom(this.room, this.at)[0], far = Math.abs(beside) > 1.7; return { wide: far ? 2.9 : 1.9 + 0.5 * Math.min(1, Math.abs(beside)), aside: far ? 0.85 * Math.sign(beside) : 0.5 * beside }; } return this.act === "schlaeft" ? { wide: 2.15, aside: -0.1 } : { wide: this.act === "zeitung" ? 1.6 : 1.5, aside: 0 }; }
  /** Dasselbe hochkant, wenn er ein Spiel schaut: Nebeneinander passen er und der Fernseher da nicht hin, also sehen wir ihm über die Schulter. */
  get spanTall(): Resident["span"] {
    if (this.act !== "fiebert" || !this.before) return this.span;
    const [x, , z] = inRoom(this.room, this.at), { screen } = this.before, dx = screen[0] / 100 - x, dz = screen[2] / 100 - z;
    return { wide: 2.75, aside: 0.5 * dx, deep: 0.5 * dz, low: 0, round: 0.68 - Math.atan2(dx, -dz) };
  }
  get high() { return this.act === "schlaeft" ? 0.9 : this.sits ? TALL.sits : TALL.stands; }

  private moment() {
    const { trick, act, time, gaze } = this;
    return { mood: act === "schlaeft" ? ("schlaeft" as const) : ("bereit" as const), trick: act === "steht" ? (trick?.name ?? null) : null, since: trick?.since ?? this.since, lasts: trick ? TRICK_MS[trick.name] / 1000 : act === "schlaeft" ? YAWNS : 1, time, facing: -1 as const, gaze };
  }

  step(dt: number, { hidden = false, hurry = false } = {}) {
    if (this.leap) { const { leap } = this; leap.t += dt; if (!leap.there && leap.t >= GONE) { this.put(leap.room, leap.name); this.leap = { ...leap, there: true }; } else if (leap.t >= BACK) this.leap = null; }
    // Ist er nicht im Bild, kürzt er ab: Er ist gleich auf dem letzten Stück seines Wegs.
    if (hidden && !this.hop && this.act === "geht" && this.way && this.way.long - this.gone > 4.5) { this.gone = this.way.long - 4; const { x, z, y, storey } = along(this.way, this.gone); this.at = [x, y, z]; this.storey = storey; this.speed = WALK; }
    this.time += dt; this.since += dt; if (this.act === "sortiert") this.sorted += dt * (1 - this.still); if (this.act === "zeitung") this.paper.read(dt, this.listens || this.since < 2); else if (this.papers) this.paper.finish(dt);
    if (this.trick) { this.trick.since += dt; if (this.trick.since > TRICK_MS[this.trick.name] / 1000) this.trick = null; }
    { const goal = this.listens || this.speaks ? (this.act === "zeitung" && !this.listens ? 0.35 : 1) : 0; this.up += (goal - this.up) * (1 - Math.exp(-dt * 6)); this.still += ((this.listens ? 1 : 0) - this.still) * (1 - Math.exp(-dt * 6)); }
    this.shown = follow(this.shown, this.act === "spielt" ? this.game : CALM, dt); this.gives += ((this.yields ? 1 : 0) - this.gives) * (1 - Math.exp(-dt * 5)); this.cheer = Math.max(0, this.cheer - dt / 1.5); this.rush = Math.max(0, this.rush - dt / 1.2);
    if (this.wakes && (hidden || (this.since > 0.75 && Math.abs(this.body.now.lie) < 0.12 && !(this.papers && this.grown > 0)))) { const { room, name, to } = this.wakes; this.wakes = null; this.act = "sitzt"; if (to) this.stroll(to.at, to.storey, to.room); else this.go(room, name); }
    this.toUs = this.listens || this.speaks ? 1.6 : Math.max(0, this.toUs - dt);
    this.moved = undefined; this.small = false;
    const { at, spot } = this, turns = this.act === "steht" || this.act === "pause" || this.act === "zeigt" || this.act === "stellt";
    // Am Fenster steht er mit dem Rücken zu uns. Redet er, dreht er sich um.
    let way = 0, rest = STANDS[this.room].yaw + (this.act === "schaut" && this.toUs > 0 ? 0.75 : this.listens && turns ? 0.12 * Math.sign(spot.yaw) : spot.yaw);
    // Auf dem Sofa rückt er sich zurecht. Legt er sich hin, rutscht er dabei nach hinten, und beim Aufsetzen wieder vor an die Kante.
    if (this.act !== "geht" && !this.hop && spot.from && (!this.wakes || spot.lies)) { const sits = this.place(this.room, spot.at), lies = this.place(this.room, spot.lies ?? spot.at), down = Math.min(1, Math.abs(this.body.now.lie)); for (const axis of [0, 2] as const) at[axis] += (sits[axis] + (lies[axis] - sits[axis]) * down - at[axis]) * (1 - Math.exp(-dt * (spot.lies ? 9 : spot.perch ? SLIDES : 3))); }
    if (this.hop) {
      // Erst wendet er sich dorthin, wo es hinuntergeht, dann stützt er sich auf. Wie hoch die Bühne ihn trägt, weiss man erst, wenn sein Körper sich bewegt hat.
      const { mount, from, to, slips, rest: faces, then } = this.hop, off = this.body.now.yaw - faces;
      if (mount.t > 0 || Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.5) mount.t += dt;
      for (const axis of [0, 1] as const) slips[axis] *= Math.exp(-dt * SLIDES);
      this.carries(from[0] + slips[0] + (to[0] - from[0]) * mount.gone, from[2] + slips[1] + (to[2] - from[2]) * mount.gone);
      this.pose(dt, 0, faces); at[1] = from[1] + mount.high(this.body.shown.hip) * SIZE;
      if (mount.done) { this.at = [...to]; this.hop = null; this.speed = 0; if (to[1] > from[1]) { this.act = spot.act; this.since = 0; if (then?.to) this.stroll(then.to.at, then.to.storey, then.to.room); else if (then) this.go(then.room, then.name); } }
      return;
    } else if (this.act === "geht" && (!this.way || this.gone < this.way.long)) {
      if (!this.way) { this.way = wayTo(at, this.goal, this.storey, this.stray?.storey ?? roomOf(this.room).storey); this.gone = 0; }
      const { way: line } = this, left = line.long - this.gone, first = along(line, 0.12).heading;
      // Erst umdrehen, dann losgehen.
      if (this.gone === 0 && this.turning < 0.8 && Math.abs(Math.atan2(Math.sin(this.body.now.yaw - first), Math.cos(this.body.now.yaw - first))) > 0.95) { this.turning += dt; this.speed = 0; this.heading = first; this.pose(dt, 0, first); return; }
      // In Kurven nimmt er Tempo heraus, vor dem Ziel läuft er aus.
      const here = along(line, this.gone), ahead = along(line, this.gone + 0.35), bend = Math.abs(Math.atan2(Math.sin(ahead.heading - here.heading), Math.cos(ahead.heading - here.heading)));
      const top = (hurry ? RUN : mixed(WALK, BRISK, ease(line.long, 4.5, 7))) * (1 - 0.45 * Math.min(1, bend / 0.9));
      this.speed = paceTo(this.speed / SIZE, top / SIZE, left / SIZE, dt) * SIZE;
      const far = Math.min(left, this.speed * dt); this.gone += far; way = far / SIZE;
      const next = along(line, this.gone); this.moved = { x: (next.x - at[0]) / SIZE, z: (next.z - at[2]) / SIZE }; at[0] = next.x; at[2] = next.z; { const open = along(line, this.gone + 0.12).heading - this.heading, off = Math.atan2(Math.sin(open), Math.cos(open)), most = TURNS * (hurry ? 2 : 1) * dt; this.heading += clamp(off, -most, most); }
      // Auf der Treppe steigt er, und auf halber Höhe ist er oben.
      if (next.storey !== this.storey) { this.storey = next.storey; at[1] = next.y; } else at[1] += (next.y - at[1]) * (1 - Math.exp(-dt * 14));
      if (line.long - this.gone < 0.004) { this.gone = line.long; this.turning = 0; if (!spot.from) { this.act = spot.act; this.since = 0; } }
    } else if (this.act === "geht") {
      if (!spot.from) { this.speed = 0; this.act = spot.act; this.since = 0; return; }
      // Vor einem Sitz dreht er sich um und tritt dabei mit ein paar Schrittchen rückwärts an die Kante. Auf eine Stufe geht es vorwärts.
      const seat = SITS.has(spot.act), goal = this.place(this.room, spot.perch ?? spot.at), [x, , z] = this.edge(this.room, spot), [dx, dz] = [x - at[0], z - at[2]], left = Math.hypot(dx, dz) / SIZE;
      this.turning += dt; rest = seat ? Math.atan2(x - goal[0], z - goal[2]) : Math.atan2(goal[0] - x, goal[2] - z);
      this.speed = creepTo(this.speed / SIZE, left, dt) * SIZE; const share = left > 0.01 ? Math.min(1, (this.speed * dt) / SIZE / left) : 0; this.carries(at[0] + dx * share, at[2] + dz * share);
      const off = Math.abs(Math.atan2(Math.sin(this.body.now.yaw - rest), Math.cos(this.body.now.yaw - rest)));
      if (left < 0.5 && (off < 0.3 || this.turning > 1.6)) { this.hop = this.mounts(goal, seat, { table: spot.table && this.facing, tail: spot.tail }); this.speed = 0; }
    }
    this.pose(dt, way, rest);
  }
  /** Die Bühne trägt ihn ein kleines Stück, und seine Füsse wissen davon. */
  private carries(x: number, z: number) { const { at } = this; this.moved = { x: (x - at[0]) / SIZE, z: (z - at[2]) / SIZE }; this.small = true; at[0] = x; at[2] = z; }
  private pose(dt: number, way: number, rest: number) {
    // Was er hält, wächst in die Hand, sobald sie oben ist, und geht wieder, wenn er es ablegt.
    // Hatte er eben noch etwas anderes in der Hand, geht das erst weg.
    const swaps = this.carried !== null && this.carried.act !== this.act, holds = !swaps && this.act !== "geht" && !this.hop && Math.abs(this.body.now.lie) < 0.15 && this.since > (this.act === "zeitung" ? 0.3 : this.act === "malt" || this.act === "giesst" ? 0.35 : 0.22);
    this.grown = clamp(this.grown + (holds ? dt : -dt) / (!this.papers ? 0.16 : holds ? 0.65 : 0.95), 0, 1); if (swaps && this.grown === 0) this.carried = null; this.chat += ((this.speaks ? 1 : 0) - this.chat) * (1 - Math.exp(-dt * 7));
    this.aim = null;
    this.last = this.body.update(this.moment(), dt, way, { heading: this.heading, rest, by: this.moved, small: this.small, what: this.hop ? "hüpft" : `${this.act}${this.listens && this.act === "malt" ? " hört" : ""}`, shape: (look, walking) => this.shape(look, walking) });
  }

  /** Sitzt er an einem Tisch und dreht sich davon weg, bleiben die Hände darüber, bis er daran vorbei ist. Und kommt er, sind sie schon oben, bevor er sich hindreht. */
  private clears({ pose }: Look) {
    const { mount, table, tail } = this.hop!; pose.tailSide = tail; if (table === undefined) return;
    const off = Math.abs(Math.atan2(Math.sin(this.body.now.yaw - table), Math.cos(this.body.now.yaw - table))), share = mount.way.rise < 0 ? 1 - ease(off, 0.8, 1.25) : mount.settles;
    if (share > 0) for (const side of [-1, 1] as const) { const [x, y, z] = trunkOf(pose).back([15 * side, TABLE, 23]); bring(pose, side, [side * x, y, z], share, { elbow: 0.3 }); }
  }
  /** Was er hier gerade tut, verändert die Haltung. */
  private shape(look: Look, walking: boolean) {
    const { pose } = look, { time, act, since, gaze } = this; this.mouse = null;
    if (this.hop) { this.hop.mount.shape(look, time); this.clears(look); return; }
    // Mit dem Rücken zur Kante hebt er den Schweif, sonst wäre er im Polster.
    if (this.small) pose.tailUp = 2.6;
    if (walking || act === "geht") return;
    pose.tailSide *= this.spot.tail ?? 1;
    if (act === "steht") { if (this.speaks && !this.trick) look.face = "redet"; return; }
    if (act === "schaut") { if (this.toUs > 0) { pose.turn -= 0.45; if (this.speaks) look.face = "redet"; return; } Object.assign(pose, { nod: -0.1 + 0.03 * wave(time, 7), turn: 0.3 * Math.tanh(2 * wave(time, 11)), eyeX: 0, eyeY: -2 }); return; }
    if (act === "schlaeft") {
      // Erst legt er sich hin und gähnt dabei, dann fallen die Augen zu, und erst dann schläft er wirklich.
      lying(look, time); pose.drop *= ease(since, YAWNS + 1.2, YAWNS + 2.4); if (since < YAWNS) look.face = "gaehnen"; return;
    }
    // Beim Landen federt das Polster nach.
    const dip = -4 * Math.exp(-since * 7) * Math.sin(since * 16), talks = this.speaks, seen = { x: gaze.x, y: gaze.y };
    switch (act) {
      case "tippt": {
        // Wer angesprochen wird, hört auf zu schreiben und schaut auf.
        const up = talks || this.listens ? 1 : clamp(-gaze.y * 1.5, 0, 1);
        typing(look, time, { quick: clamp(this.rush, 0, 1), up, gaze: seen }); break;
      }
      case "spielt": {
        // Er schaut auf den Schirm. Spricht man ihn an, dreht er den Kopf zu uns, über die Schulter, die näher liegt; redet er nur, schaut er halb herüber.
        const { before } = this, play = this.cheer > 0 ? { ...this.shown, cheer: Math.max(this.shown.cheer, hump(this.cheer)) } : this.shown, away = { share: Math.max(this.still, 0.35 * this.chat), side: Math.sin(-this.spot.yaw) < 0 ? (-1 as const) : (1 as const), gaze: seen, duck: this.duck };
        const place = before ? { screen: this.thing(before.screen), keys: before.keys && this.thing(before.keys), mouse: before.mouse && this.thing(before.mouse) } : { screen: [0, 60, 120] as V3 };
        if (this.pad || !place.mouse) padding(look, time, play, place, away); else this.mouse = mousing(look, time, play, place, away);
        break;
      }
      case "fiebert": {
        // Er schaut das Spiel: derselbe Blick wie beim Spielen, aber ohne Controller. Die Hände liegen auf den Knien, und wird es spannend, ballt er eine Faust. Fällt ein Tor, reisst er die Arme hoch.
        const { before } = this, cheer = hump(this.cheer), tense = ease(wave(time, 17), 0.35, 0.7) * (1 - cheer), side = Math.sin(-this.spot.yaw) < 0 ? (-1 as const) : (1 as const);
        padding(look, time, { ...CALM, cheer }, { screen: before ? this.thing(before.screen) : [0, 60, 120] }, { share: Math.max(this.still, 0.35 * this.chat), side, gaze: seen });
        bring(pose, -1, [40, 45, 31], 1 - cheer, { elbow: 0.45 }); bring(pose, 1, [43 - 3 * tense, 45 + 20 * tense, 31], 1 - cheer, { elbow: 0.45 });
        if (cheer < 0.45) { look.left = grip("ruht"); look.right = grip(tense > 0.5 ? "faust" : "ruht"); look.taps = undefined; }
        break;
      }
      case "liest": reading(look, time, { what: "buch", up: this.up, gaze: seen }); break;
      case "zeitung": reading(look, this.paper.time, { what: "zeitung", up: this.up, gaze: seen, breath: 0.016 * wave(time, 3.6) }); this.paper.turnsPage(look); this.paper.carries(look, this.grown, this.laid); if (!this.listens) look.face = "arbeitet"; break;
      case "trinkt": sitting(look, time); this.sips(look); break;
      case "sitzt": sitting(look, time); pose.twist = 0.1 * gaze.x; pose.turn = 0.35 * gaze.x; if (this.papers && this.grown > 0) this.paper.carries(look, this.grown, this.laid); break;
      default: this.stands(look); return void (talks && (look.face = "redet"));
    }
    pose.hip += dip;
    // Wer redet, redet mit dem ganzen Oberkörper.
    if (this.chat > 0.01 && act !== "tippt") { pose.nod += this.chat * 0.055 * wave(time, 0.87); pose.tilt += this.chat * 0.06 * wave(time, 2.3); pose.turn += this.chat * 0.07 * wave(time, 1.9); if (act === "sitzt") bring(pose, wave(time, 7.3) > 0 ? 1 : -1, [40 + 6 * wave(time, 1.3), 70 + 9 * wave(time, 0.95), 32], 0.9 * this.chat * Math.abs(wave(time, 7.3)) ** 0.4, { elbow: 0.4, palm: 0.5 }); }
    if (talks && !(act === "spielt" && Math.max(this.cheer, this.shown.cheer) > 0.3)) look.face = act === "zeitung" && !this.listens ? "vorlesen" : "redet";
  }

  /** Ein Schluck, alle paar Sekunden: Die Tasse geht bis an den Mund, und der Kopf kommt ihr entgegen. */
  private sips(look: Look) {
    // So hoch ist sein Mund, gemessen am geraden Rumpf: Damit rechnet `bring`, im Sitzen wie im Stehen.
    const { pose } = look, mouth = 109, slot = Math.floor(this.time / 11), sip = hump2((this.time - slot * 11 - 1 - 6.5 * chance(slot * 3 + 1)) / 2.8) * (1 - this.chat);
    bring(pose, 1, [24 - 15 * sip, mouth - 48 + 42 * sip, 34 + 21 * sip], 1, { elbow: 0.5 + 0.3 * sip });
    pose.nod = 0.04 - 0.16 * sip; pose.turn = 0.1 * sip; look.right = grip("haelt"); look.face = sip > 0.5 ? "freut" : "bereit"; this.tipped = sip;
  }
  private tipped = 0;
  /** Wie lange er schon sortiert. Hört er uns zu, bleibt der Brief, wo er ist. */
  private sorted = 0;
  /** Schaut er vom Lesen auf? Das geht nicht ruckartig. */
  private up = 0;
  private still = 0;
  /** Malt er gerade wirklich? Ab und zu tritt er zurück und schaut, und dann wächst das Bild nicht. */
  get paints() { return this.act === "malt" && !this.listens && this.since > 0.8 && steppedBack(this.time) === 0; }
  /** Was er im Stehen mit den Händen tut. */
  private stands(look: Look) {
    const { pose } = look, { act, time, since } = this, on = ease(since, 0, 0.45);
    if (act === "kocht") {
      // Die Hand kreist über dem Topf, der Löffel steckt darin. Er steht links davon, damit man beides neben seinem Kopf sieht.
      const a = time * 2.5, tip = this.thing([POT[0] + POT_ROOM * 0.7 * Math.cos(a), POT[1] - 10, POT[2] + POT_ROOM * 0.7 * Math.sin(a)]), over = this.thing([POT[0] - 6 + 7 * Math.cos(a), POT[1] + 26, POT[2] + 15 + 6 * Math.sin(a)]);
      bring(pose, -1, [30, 74, 20], on, { elbow: 0.4 }); reaching(look, 1, over, on); const slot = Math.floor(time / 12), glance = Math.max(this.still, this.chat, hump2((time - slot * 12 - 2 - 7 * chance(slot + 9)) / 2.6));
      pose.nod += 0.06 * (1 - glance); pose.turn += 0.05 * wave(time, 5) - 1.05 * glance; pose.twist -= 0.45 * glance; pose.hips -= 0.2 * glance; look.right = grip("haelt"); this.aim = tip;
    }
    if (act === "giesst") { const post = this.room === "post"; watering(look, time, { at: this.thing(post ? POST_PLANT : [PLANT[0] - 11, 50, PLANT[2] + 8]), pour: this.pours, side: post ? 1 : -1 }); }
    if (act === "sortiert") sorting(look, this.sorted, { slot: this.thing(SLOT), front: this.thing([SLOT[0], SLOT[1], SLOT[2] + 12]), rests: this.still, on, breath: time });
    if (act === "oeffnet") {
      // Er zieht an der Tür, geht ein Stück mit und lässt dann los.
      const pulls = ease(since, 0.05, 0.5) * (1 - ease(this.door, 0.3, 0.55));
      reaching(look, -1, this.thing(this.handle), pulls); if (pulls > 0.5) look.left = grip("haelt");
      if (this.door > 0.5) { pose.lean += 0.1 * ease(this.door, 0.5, 1); pose.nod += 0.08; pose.turn += 0.2 * wave(time, 4); }
    }
    if (act === "zeigt") {
// Die Tafel hängt hoch: Der Arm geht neben dem Kopf schräg hinauf, für die hinteren Tage etwas flacher.
      const late = this.column / 6; bring(pose, 1, [70 + 2 * late, 119 - 7 * late + 1.5 * wave(time, 2.7), 6 + 3 * wave(time, 4.1)], on, { elbow: 0.15 }); look.right = "zeigt";
      // Mal schaut er auf die Tafel, mal zu uns.
      const us = Math.max(this.still, this.chat, ease(wave(time, 8.3), -0.25, 0.25)); pose.turn += (0.42 - 1.05 * us) * on; pose.nod -= (0.12 - 0.1 * us) * on;
    }
    if (act === "pause") { this.sips(look); pose.hipX = 3 * wave(time, 9); pose.sway = 0.025 * wave(time, 9); }
    if (act === "stellt") {
      // Vor dem Regal: Er zeigt auf das freie Fach und schaut dabei zu uns, zwischendurch wandert sein Blick hinüber.
      const shelf = 0.5 * (1 - Math.max(this.still, this.chat)) * ease(wave(time, 9.1), 0.1, 0.6);
      bring(pose, -1, [70, 96 + 1.5 * wave(time, 2.9), 30 + 2 * wave(time, 4.3)], on, { elbow: 0.15, palm: 0.5 }); bring(pose, 1, [40, 44, 10], on, { elbow: 0.3 });
      pose.turn += (0.85 - 1.1 * shelf) * on; pose.twist += 0.3 * on; pose.hipX = 2 * wave(time, 9); look.left = "zeigt"; if (this.listens || shelf < 0.1) look.face = "freut";
    }
    if (act === "trainiert") {
      // Abwechselnd heben, Ellbogen am Körper.
      const l = 0.5 - 0.5 * Math.cos(time * 1.9), r = 1 - l;
      for (const [side, up] of [[-1, l], [1, r]] as const) bring(pose, side, [36 - 4 * up, 50 + 48 * up, 14 + 22 * Math.sin(Math.PI * (0.15 + 0.7 * up))], on, { elbow: 0.15 });
      Object.assign(pose, { hip: -2 - 2 * Math.abs(l - r), sway: 0.04 * (l - r), nod: -0.03 }); look.left = look.right = grip("haelt"); look.face = "arbeitet";
    }
    if (act === "malt") { const { u, v, on: down, dips } = this.stroke; painting(look, time, { at: this.canvas(u, v, 1.5 + 7 * (1 - down)), on: down, dips, rests: this.still, side: 1 }); }
  }
  /** Wo der Griff der Kühlschranktür gerade ist, in Einheiten der Möbel. */
  private get handle(): V3 { const a = 1.7 * this.door, [x, y, z] = HANDLE; return [FRIDGE.right - 1 + Math.cos(a) * x + Math.sin(a) * z, FRIDGE.foot + y, FRIDGE.front - Math.sin(a) * x + Math.cos(a) * z]; }
  /** Darf die Tür aufgehen? Erst wenn seine Hand am Griff ist; findet sie ihn nicht, geht sie nach einer Weile trotzdem auf. */
  get opens() {
    if (this.act !== "oeffnet" || !this.last) return false;
    if (this.door > 0.02 || this.since > 1.8) return true;
    const [x, y, z] = point(handsOf(this.last, spineOf(this.last.pose))[0], HOLD), [hx, hy, hz] = furniturePoint(this.room, this.handle);
    return this.since > 0.3 && Math.hypot(this.at[0] + x * SIZE - hx, this.at[1] + y * SIZE - hy, this.at[2] + z * SIZE - hz) < 0.04;
  }
  /** Giesst er gerade, oder setzt er kurz ab? */
  private get pours() { const t = this.since % 8.6; return ease(t, 0.9, 1.7) * (1 - ease(t, 4.6, 5.3)); }
  /** Die Stelle auf der Leinwand, `before` vor dem Stoff. */
  private canvas(u: number, v: number, before: number): V3 { return this.mine(this.place(this.room, onPicture(u, v, before))); }

  /** Alles, was die Zeichnung braucht: er selbst, was er in den Händen hält, die Schrift auf der Zeitung und das Wasser aus der Kanne. */
  show(news: News, specks: Speck[]) {
    const look = this.last!, moment = this.moment(), { act, time } = this, props: Prop[] = [], sheets: Sheet[] = [], swaps = this.carried !== null && this.carried.act !== act, ready = act !== "geht" && !this.hop && !swaps;
    const spine = spineOf(look.pose), hands = handsOf(look, spine), [left, right] = hands, l = point(left, HOLD), r = point(right, HOLD), chest: M4 = Object.assign(spine.chest.slice() as unknown as M4, { 12: 0, 13: 0, 14: 0 });
    const hold = (name: string, [x, y, z]: V3, nod: number, yaw = 0, roll = 0) => { props.push({ name, model: chain(move(x, y, z), chest, turn(nod, yaw, roll)) }); };
    // Der Controller liegt genau zwischen den Händen; beim Jubeln bleibt er in der rechten. Spielt er mit der Maus, liegt die unter seiner Hand.
    if (act === "spielt" && ready && !this.mouse) props.push({ name: "controller", model: padFrame(left, right, Math.max(this.shown.cheer, hump(this.cheer))) });
    const own: Prop[] = []; if (this.mouse) { const turned = turn(0, this.facing, 0); own.push({ name: "maus", model: chain(move(...direction(turned, this.mouse)), turned) }); }
    // Den Schal hat er schon auf dem Weg zum Fernseher um.
    if (this.name === "anpfiff" && !this.stray) for (const name of this.scarf) own.push({ name, model: chain(spine.chest, move(0, 84, 0)) });
    if (ready && this.grown > 0) {
      if (act === "trinkt" || act === "pause") hold("becher", r, -0.95 * this.tipped);
      if (act === "trainiert") { hold("hantel", l, 0, 0.2); hold("hantel", r, 0, -0.2); }
      if (act === "kocht" && this.aim) {
        // Der Löffel ist nach unten gebaut: Er zeigt auf die Stelle im Topf und reicht genau dorthin.
        const [x, y, z] = direction(turn(0, this.facing, 0), this.aim), d: V3 = [x - r[0], y - r[1], z - r[2]];
        props.push({ name: "kelle", model: chain(move(...r), turn(-Math.atan2(d[1], Math.hypot(d[0], d[2])), Math.atan2(d[0], d[2]), 0), turn(-Math.PI / 2, 0, 0), stretch(1, clamp(Math.hypot(...d) / 42, 0.7, 1.4), 1)) });
      }
      if (act === "liest") { const leaf = leafOf(look, time, "buch", hands); props.push(...propsOf(look, time, act, hands)); if (leaf) props.push({ name: "buchblatt", model: leaf }); }
      if (act === "malt" || act === "giesst") props.push(...propsOf(look, time, act, hands));
      if (act === "sortiert") props.push(...sortingProps(this.sorted, hands));
      if (act === "giesst" && this.pours > FLOWS && this.grown === 1) {
        // Tropfen für Tropfen von der Tülle in die Erde
        const can = props.find(({ name }) => name === "kanne"); if (can) { const [x, y, z] = point(can.model, SPOUT), [ax, ay, az] = this.at, from: V3 = [ax + x * SIZE, ay + y * SIZE, az + z * SIZE], deep = Math.max(0.02, from[1] - 0.47), s = this.facing; for (let n = 0; n < 12; n += 1) { const t = (time * 2.6 + n / 12) % 1, far = 0.05 * t; specks.push({ x: from[0] + Math.sin(s) * far + 0.004 * wave(n, 2.7), y: from[1] - deep * t * t, z: from[2] + Math.cos(s) * far, size: 0.015, spin: 0, tip: 1.5, type: 4, shade: 0, tone: WATER }); } }
      }
    }
    if (ready) this.carried = { act: act as Act, props: [...props] }; else if (this.grown > 0 && this.carried) props.push(...this.carried.props);
    if (this.papers && this.grown > 0) {
      // Er nimmt sie vom Polster, schlägt sie auf und legt sie zusammengeklappt wieder dorthin. Liegt sie, zeichnet sie das Zimmer (`RESTS`).
      const { model, leaves, fresh, picture, version } = this.paper.show(news, look, time, { open: this.grown, low: this.up, rest: this.laid, lays: act !== "zeitung" }), whole = chain(move(...this.at), stretch(SIZE), model);
      if (this.grown === 1) props.push({ name: "zeitungblatt", model });
      for (const layer of [{ leaves, fade: 1 }, ...(fresh ? [fresh] : [])]) sheets.push({ at: [whole[12], whole[13], whole[14]], model: whole, ...layer, yaw: 0, tip: 0, wide: PAGE.wide, high: PAGE.high, bend: 0, blow: 0, phase: 0, pop: 0, picture, version });
    }
    const k = ease(this.grown), sized = k >= 1 ? props : props.map(({ name, model }) => ({ name, model: chain(model, stretch(k, k, k)) }));
    return { at: this.at as unknown as V3, size: SIZE, scene: { ...look, time, since: moment.since, lasts: moment.lasts }, props: [...own, ...(k > 0.02 ? sized : [])], sheets, half: act === "schlaeft" ? 190 : 128, beam: this.beam };
  }
}
/** So hoch über dem Polster sind seine Handgelenke, wenn er sie über eine Tischplatte hebt. */
const TABLE = 36;
/** So lange gähnt er, bevor er einschläft. */
const YAWNS = 1.6;
const WATER = [0.36, 0.7, 0.95] as const;
/** Vom Absprung bis zur Landung, beim Hüpfen. */
/** Auf und wieder ab, während `left` von 1 auf 0 fällt. */
const hump = (left: number) => (left <= 0 ? 0 : Math.min(ease(1 - left, 0, 0.14), ease(left, 0, 0.3)));
/** Hin und zurück: `t` läuft von 0 bis 1, dazwischen bleibt er kurz oben. */
const hump2 = (t: number) => (t <= 0 || t >= 1 ? 0 : Math.min(ease(t, 0, 0.35), 1 - ease(t, 0.65, 1)));
