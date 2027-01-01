import { TRICK_MS, type Trick } from "@/components/nummern";
import { Motion } from "@/figur3d/bewegung";
import { paceTo } from "@/figur3d/gang";
import { bring, GRIPS, mixPose, padFrame, type Hand, type Look } from "@/figur3d/haltung";
import { HOLD } from "@/figur3d/hand";
import { FLOWS, leafOf, lying, painting, playing, propsOf, reaching, reading, SEAT, sitting, SPOUT, steppedBack, typing, watering } from "@/figur3d/taetigkeit";
import { handsOf, spineOf } from "@/figur3d/rumpf";
import { chain, clamp, direction, ease, move, point, stretch, turn, type M4, type V3 } from "@/figur3d/mathe";
import { ARCADE_YAW, atArcade, BEANBAG, DINNER, EASEL, FRIDGE, GAMING_SEAT, GAMING_YAW, HANDLE, KNOBS, LAID, LEVER, OFFICE_SEAT, onPicture, PLANT, POT, POT_ROOM, READING_SEAT, READING_YAW, ROOMS, type RoomName } from "@/wohnung/moebel";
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

export type Act = "steht" | "tippt" | "spielt" | "sitzt" | "schaut" | "schlaeft" | "liest" | "zeitung" | "giesst" | "kocht" | "trinkt" | "oeffnet" | "zeigt" | "pause" | "automat" | "trainiert" | "malt";
type Spot = { at: V3; yaw: number; act: Act; /** Steht oder sitzt er erhöht, hüpft er von hier hinauf und hier wieder herunter. */ from?: V3 };
/** Ein Platz auf einem Stuhl: `edge` ist die Vorderkante des Polsters, von der Mitte aus. Dort ist seine Kniekehle. */
const seat = ([x, , z]: V3, high: number, edge: number, yaw = 0): V3 => { const ahead = edge / 100 - SEAT.ahead * SIZE; return [x / 100 + ahead * Math.sin(yaw), high, z / 100 + ahead * Math.cos(yaw)]; };
/** Das Sofa: Die Vorderkante des Polsters ist bei -347, seine Mitte bei -245 und -380. */
const SOFA: V3 = [-2.5, 0.43, -3.47 - SEAT.ahead * SIZE];
/** Zum Schlafen rutscht er in die Mitte des Polsters. */
const BED: V3 = [-2.45, 0.43, -3.78];
const onArcade = (y: number, z: number): V3 => { const [px, py, pz] = atArcade(0, y, z); return [px / 100, py / 100, pz / 100]; };
export const SPOTS = {
  kueche: {
    platz: { at: [0.1, 0, -0.45], yaw: -0.1, act: "steht" },
    kuehlschrank: { at: [0.6, 0, -3.3], yaw: 2.5, act: "oeffnet" },
    herd: { at: [-1.1, 0.26, -3.7], yaw: 1.6, act: "kocht", from: [-1.1, 0, -2.86] },
    tisch: { at: seat(DINNER, 0.38, 23), yaw: -0.2, act: "trinkt", from: [2.3, 0, -3.24] },
  },
  heute: {
    platz: { at: [0.82, 0, -0.35], yaw: -0.1, act: "steht" },
    fenster: { at: [0.9, 0, -4.3], yaw: Math.PI + 0.25, act: "schaut" },
    sofa: { at: SOFA, yaw: 0, act: "sitzt", from: [-2.5, 0, -2.98] },
    zeitung: { at: SOFA, yaw: 0, act: "zeitung", from: [-2.5, 0, -2.98] },
    nickerchen: { at: BED, yaw: 0, act: "schlaeft", from: [-2.6, 0, -2.98] },
    sessel: { at: seat(READING_SEAT, 0.415, 36, READING_YAW), yaw: READING_YAW, act: "liest", from: [1.64, 0, -2.42] },
    staffelei: { at: [EASEL[0] / 100 - 0.56, 0, EASEL[2] / 100 + 0.16], yaw: 1.0, act: "malt" },
    pflanze: { at: [PLANT[0] / 100 - 0.64, 0, PLANT[2] / 100 - 0.46], yaw: 0.8, act: "giesst" },
  },
  arbeit: {
    platz: { at: [OFFICE_SEAT[0] / 100, 0.472, -2.39 - 41 * SIZE], yaw: 0, act: "tippt", from: [-0.28, 0, -3.24] },
    tafel: { at: [0.84, 0, -3.84], yaw: 0.95, act: "zeigt" },
    kaffee: { at: [2.66, 0, -3.7], yaw: -0.5, act: "pause" },
  },
  gaming: {
    platz: { at: seat(GAMING_SEAT, 0.4, 33, GAMING_YAW), yaw: GAMING_YAW, act: "spielt", from: [-0.5, 0, -1.1] },
    sack: { at: seat(BEANBAG, 0.44, 34, -0.3), yaw: -0.3, act: "spielt", from: [2.6, 0, -2.48] },
    automat: { at: onArcade(22, 72), yaw: Math.PI + ARCADE_YAW, act: "automat", from: onArcade(0, 146) },
    matte: { at: [2.1, 0.03, -1], yaw: -0.3, act: "trainiert" },
  },
} as const satisfies Record<RoomName, Partial<Record<SpotName, Spot>>>;
const spotOf = (room: RoomName, name: SpotName): Spot => (SPOTS[room] as Partial<Record<SpotName, Spot>>)[name] ?? SPOTS[room].platz;
export const hasSpot = (room: RoomName, name: SpotName) => name in SPOTS[room];
/** Dabei sitzt er: Die Füsse hängen frei. */
const SITS = new Set<Act | "geht">(["tippt", "spielt", "sitzt", "schlaeft", "liest", "zeitung", "trinkt"]);
const grip = (name: string): Hand => (name in GRIPS ? name : "ruht") as Hand;

const wave = (time: number, period: number, shift = 0) => Math.sin((time / period + shift) * Math.PI * 2);
/** In Metern je Sekunde. Gerannt wird nur, wenn wir schon weiter sind als er. */
/** Welt-Einheiten je Sekunde. Beim Gehen ist es das Tempo, das zu seinen kurzen Beinen passt (`gang.ts`), und so schnell dreht er sich in einer Kurve höchstens. */
const WALK = 0.96, RUN = 3.3, TURNS = 3.5;
export type Prop = { name: string; model: M4 };

export class Resident {
  readonly body = new Motion();
  at: [number, number, number] = [0, 0, 0];
  room: RoomName = "heute";
  name: SpotName = "platz";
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
  /** Wo auf der Leinwand seine Pinselspitze gerade ist, ob sie aufliegt, und ob er sie gerade in Farbe taucht (0 bis 1). */
  stroke = { u: 0.5, v: 0.5, on: 0, dips: 0 };
  /** Wie weit die Kühlschranktür offen ist: Solange er sie zieht, geht die Hand mit. */
  door = 0;
  /** Wohin auf der Tafel er zeigt: 0 ist Montag, 6 der Sonntag. */
  column = 2;
  /** Hört er gerade zu? Dann wendet er sich uns zu. */
  listens = false;
  /** Er wacht gerade auf und will dann dorthin. */
  private wakes: { room: RoomName; name: SpotName } | null = null;
  /** So lange bleibt er uns noch zugewandt, wenn er sich zum Reden umgedreht hat. */
  private toUs = 0;
  private way: Way | null = null;
  private gone = 0;
  private speed = 0;
  private heading = 0;
  private hop: { from: V3; to: V3; t: number; lasts: number; down: boolean; /** Sitzt er am Anfang oder am Ende? */ seat: boolean } | null = null;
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
  private get laid(): M4 { const { at: [x, y, z], turned } = LAID, { at } = this; return chain(move((x / 100 + ROOMS.heute / 100 - at[0]) / SIZE, (y / 100 - at[1]) / SIZE, (z / 100 - at[2]) / SIZE), turn(...turned)); }
  /** Wie sehr er gerade redet, weich. */
  private chat = 0;

  private get spot() { return spotOf(this.room, this.name); }
  private place(room: RoomName, [x, y, z]: V3): V3 { return [x + ROOMS[room] / 100, y, z]; }
  /** Wo er wirklich steht: Beim Malen geht er vor der Leinwand hin und her. */
  get here(): V3 { const { x, z } = this.body.now; return [this.at[0] + x * SIZE, this.at[1], this.at[2] + z * SIZE]; }
  /** Ein Punkt der Welt, so wie er ihn vor sich hat: in Einheiten seines Körpers, nach seiner Drehung. */
  private mine([x, y, z]: V3): V3 {
    const [dx, dy, dz] = [(x - this.at[0]) / SIZE, (y - this.at[1]) / SIZE, (z - this.at[2]) / SIZE], [s, c] = [Math.sin(this.spot.yaw), Math.cos(this.spot.yaw)];
    return [c * dx - s * dz, dy, s * dx + c * dz];
  }
  /** Ein Punkt an einem Möbel, in Einheiten der Möbel vom Zimmer aus. */
  private thing([x, y, z]: V3): V3 { return this.mine([(x + ROOMS[this.room]) / 100, y / 100, z / 100]); }

  /** Sofort dorthin. */
  put(room: RoomName, name: SpotName = "platz") {
    Object.assign(this, { room, name, way: null, hop: null, speed: 0, turning: 0, since: 5, trick: null, wakes: null, carried: null, grown: 0, toUs: 0 });
    this.at = [...this.place(room, this.spot.at)]; this.act = this.spot.act;
    this.body.settle({ ...this.moment(), walk: 0, step: 0, pace: 0 });
    for (let n = 0; n < 60; n += 1) this.step(1 / 60);
  }
  /** Er macht sich auf den Weg. Wechselt er nur, was er am selben Platz tut, bleibt er sitzen. */
  go(room: RoomName, name: SpotName = "platz") {
    if (room === this.room && name === this.name) { if (this.wakes) Object.assign(this, { wakes: null, act: this.spot.act, since: 0 }); return; }
    const old = this.spot, next = spotOf(room, name), sits = this.act !== "geht" && !this.hop && old.from !== undefined;
    // Die Zeitung legt er erst neben sich, dann tut er etwas anderes.
    if (this.papers && this.grown > 0 && (this.act === "zeitung" || this.wakes)) { if (!this.wakes) { this.act = "sitzt"; this.since = 0; } this.wakes = { room, name }; return; }
    if (room === this.room && sits && next.from && Math.hypot(old.at[0] - next.at[0], old.at[2] - next.at[2]) < 0.15) { Object.assign(this, { name, act: next.act, since: 0, wakes: null }); this.body.now.drop = 0; return; }
    // Wer liegt, setzt sich erst auf. Dann steht er auf und geht.
    if (this.act === "schlaeft" || this.wakes) { if (!this.wakes) { this.act = "sitzt"; this.since = 0; this.body.now.drop = 0; } this.wakes = { room, name }; return; }
    const seat = SITS.has(this.act), up = old.from && this.act !== "geht" ? this.place(this.room, old.from) : null;
    if (this.hop && !this.hop.down) this.hop = { from: [...this.at], to: this.place(this.room, old.from!), t: 0.2, lasts: 0.8, down: true, seat: this.hop.seat };
    Object.assign(this, { room, name, since: 0, trick: null, cheer: 0, act: "geht", turning: 0, gone: 0, way: null });
    if (up) this.hop = { from: [...this.at], to: up, t: 0, lasts: 0.9, down: true, seat };
  }
  /** Wohin er zu Fuss muss. */
  private get goal(): V3 { return this.place(this.room, this.spot.from ?? this.spot.at); }
  play(name: Trick) { if (this.act === "steht") this.trick = { name, since: 0 }; }
  get busy() { return this.act === "geht" || this.wakes !== null || this.hop !== null || this.trick !== null; }
  get sits() { return SITS.has(this.act); }
  /** Wo sein Mund ist, und wie hoch er gerade ragt: für die Sprechblase und die Kamera. */
  get mouth(): V3 { const [x, y, z] = this.here; return this.act === "schlaeft" ? [x - 0.5, y + 0.3, z + 0.2] : [x + 0.2 * Math.sin(this.body.now.yaw), y + (this.sits ? TALL.seated : TALL.mouth), z + 0.2 * Math.cos(this.body.now.yaw)]; }
  /** Was er gerade in der Hand hat, liegt nicht mehr an seinem Platz. */
  has(act: Act) { return this.grown > 0 && this.carried?.act === act; }
  /** So breit muss das Bild sein, damit er ganz darauf ist, und wo dann die Mitte ist. */
  get span() { return this.act === "schlaeft" ? { wide: 2.15, aside: -0.1 } : { wide: this.act === "zeitung" ? 1.6 : 1.5, aside: 0 }; }
  get high() { return this.act === "schlaeft" ? 0.9 : this.sits ? TALL.sits : TALL.stands; }

  private moment() {
    const { trick, act, time, gaze } = this;
    return { mood: act === "schlaeft" ? ("schlaeft" as const) : ("bereit" as const), trick: act === "steht" ? (trick?.name ?? null) : null, since: trick?.since ?? this.since, lasts: trick ? TRICK_MS[trick.name] / 1000 : act === "schlaeft" ? YAWNS : 1, time, facing: -1 as const, gaze };
  }

  step(dt: number, { hidden = false, hurry = false } = {}) {
    // Ist er nicht im Bild, kürzt er ab und kommt gleich von nebenan herein, durch die offene Seite.
    if (hidden && !this.hop && this.act === "geht") { const x = ROOMS[this.room] / 100, side = Math.sign(this.at[0] - x) || 1, edge = 3.6; if (Math.abs(this.at[0] - x) > edge + 0.2) { this.at = [x + side * edge, 0, 0.25]; this.way = null; this.speed = RUN * 0.8; } }
    this.time += dt; this.since += dt; if (this.act === "zeitung") this.paper.read(dt, this.listens || this.since < 2); else if (this.papers) this.paper.finish(dt);
    if (this.trick) { this.trick.since += dt; if (this.trick.since > TRICK_MS[this.trick.name] / 1000) this.trick = null; }
    { const goal = this.listens || this.speaks ? (this.act === "zeitung" && !this.listens ? 0.35 : 1) : 0; this.up += (goal - this.up) * (1 - Math.exp(-dt * 6)); this.still += ((this.listens ? 1 : 0) - this.still) * (1 - Math.exp(-dt * 6)); }
    this.cheer = Math.max(0, this.cheer - dt / 1.5); this.rush = Math.max(0, this.rush - dt / 1.2);
    if (this.wakes && (hidden || (this.since > 0.75 && Math.abs(this.body.now.lie) < 0.12 && !(this.papers && this.grown > 0)))) { const { room, name } = this.wakes; this.wakes = null; this.act = "sitzt"; this.go(room, name); }
    this.toUs = this.listens || this.speaks ? 1.6 : Math.max(0, this.toUs - dt);
    const { at, spot } = this, turns = this.act === "steht" || this.act === "pause" || this.act === "zeigt";
    // Am Fenster steht er mit dem Rücken zu uns. Redet er, dreht er sich um.
    let way = 0, rest = this.act === "schaut" && this.toUs > 0 ? 0.75 : this.listens && turns ? 0.12 * Math.sign(spot.yaw) : spot.yaw;
    // Auf dem Sofa rückt er sich zurecht.
    if (this.act !== "geht" && !this.hop && spot.from && !this.wakes) for (const axis of [0, 2] as const) at[axis] += (this.place(this.room, spot.at)[axis] - at[axis]) * (1 - Math.exp(-dt * 3));
    if (this.hop) {
      const { hop } = this; hop.t = Math.min(1, hop.t + dt / hop.lasts);
      const t = flying(hop.t), e = t, high = Math.max(hop.from[1], hop.to[1]) + 0.13, rise = t < 0.5 ? hop.from[1] + (high - hop.from[1]) * (1 - (1 - 2 * t) ** 2) : hop.to[1] + (high - hop.to[1]) * (1 - (2 * t - 1) ** 2);
      this.at = [hop.from[0] + (hop.to[0] - hop.from[0]) * e, rise, hop.from[2] + (hop.to[2] - hop.from[2]) * e];
      if (hop.down) rest = Math.atan2(hop.to[0] - hop.from[0], hop.to[2] - hop.from[2]);
      if (hop.t >= 1) { this.at = [...hop.to]; this.hop = null; if (!hop.down) { this.act = spot.act; this.since = 0; } this.speed = 0; }
    } else if (this.act === "geht" && (!this.way || this.gone < this.way.long)) {
      if (!this.way) { this.way = wayTo(at, this.goal); this.gone = 0; }
      const { way: line } = this, left = line.long - this.gone, first = along(line, 0.12).heading;
      // Erst umdrehen, dann losgehen.
      if (this.gone === 0 && this.turning < 0.8 && Math.abs(Math.atan2(Math.sin(this.body.now.yaw - first), Math.cos(this.body.now.yaw - first))) > 0.95) { this.turning += dt; this.speed = 0; this.heading = first; this.pose(dt, 0, first); return; }
      // In Kurven nimmt er Tempo heraus, vor dem Ziel läuft er aus.
      const here = along(line, this.gone), ahead = along(line, this.gone + 0.35), bend = Math.abs(Math.atan2(Math.sin(ahead.heading - here.heading), Math.cos(ahead.heading - here.heading)));
      const top = (hurry ? RUN : WALK) * (1 - 0.45 * Math.min(1, bend / 0.9));
      this.speed = paceTo(this.speed / SIZE, top / SIZE, left / SIZE, dt) * SIZE;
      const far = Math.min(left, this.speed * dt); this.gone += far; way = far / SIZE;
      const next = along(line, this.gone); at[0] = next.x; at[2] = next.z; { const open = along(line, this.gone + 0.12).heading - this.heading, off = Math.atan2(Math.sin(open), Math.cos(open)), most = TURNS * (hurry ? 2 : 1) * dt; this.heading += clamp(off, -most, most); }
      at[1] += (0 - at[1]) * (1 - Math.exp(-dt * 14));
      if (line.long - this.gone < 0.004) { this.gone = line.long; this.turning = 0; if (!spot.from) { this.act = spot.act; this.since = 0; } }
    } else if (this.act === "geht") {
      // Auf einen Stuhl hüpft er rückwärts: erst umdrehen. Auf einen Tritt steigt er vorwärts.
      this.speed = 0; this.turning += dt;
      const off = Math.abs(Math.atan2(Math.sin(this.body.now.yaw - rest), Math.cos(this.body.now.yaw - rest)));
      if (!spot.from) { this.act = spot.act; this.since = 0; return; }
      if (off < 0.5 || this.turning > 1) this.hop = { from: [...at], to: this.place(this.room, spot.at), t: 0, lasts: 1, down: false, seat: SITS.has(spot.act) };
    }
    this.pose(dt, way, rest);
  }
  private pose(dt: number, way: number, rest: number) {
    // Was er hält, wächst in die Hand, sobald sie oben ist, und geht wieder, wenn er es ablegt.
    // Hatte er eben noch etwas anderes in der Hand, geht das erst weg.
    const swaps = this.carried !== null && this.carried.act !== this.act, holds = !swaps && this.act !== "geht" && !this.hop && Math.abs(this.body.now.lie) < 0.15 && this.since > (this.act === "zeitung" ? 0.3 : this.act === "malt" || this.act === "giesst" ? 0.35 : 0.22);
    this.grown = clamp(this.grown + (holds ? dt : -dt) / (!this.papers ? 0.16 : holds ? 0.65 : 0.95), 0, 1); if (swaps && this.grown === 0) this.carried = null; this.chat += ((this.speaks ? 1 : 0) - this.chat) * (1 - Math.exp(-dt * 7));
    this.aim = null;
    this.last = this.body.update(this.moment(), dt, way, { heading: this.heading, rest, what: this.hop ? "hüpft" : `${this.act}${this.listens && this.act === "malt" ? " hört" : ""}`, shape: (look, walking) => this.shape(look, walking) });
  }

  /** Was er hier gerade tut, verändert die Haltung. */
  private shape(look: Look, walking: boolean) {
    const { pose } = look, { time, act, since, gaze } = this;
    if (this.hop) {
      // Erst in die Knie und Schwung holen, dann springen, dann nachfedern. Auf einem Sitz kommt er schon sitzend an.
      const { t, down, seat } = this.hop, fly = flying(t), air = Math.sin(Math.PI * fly), gather = ease(t, 0, 0.2) * (1 - ease(t, 0.25, 0.36)), lands = fly < 1 ? 0 : Math.exp(-(t - LANDS) * 11) * Math.cos((t - LANDS) * 17);
      Object.assign(pose, { hip: -9 * gather - 7 * lands, hipZ: -5 * gather, lean: 0.34 * gather + 0.12 * air + 0.12 * lands, nod: -0.16 * gather, lfy: 9 * air, rfy: 7 * air, lfz: 9 * air, rfz: 5 * air, lfp: -0.25 * air, rfp: -0.2 * air });
      const sits = !seat ? 0 : down ? 1 - ease(fly, 0.05, 0.6) : ease(fly, 0.3, 0.9);
      if (sits > 0) { const stands = { ...pose }; sitting(look, time); pose.lean += down ? 0.42 * gather : 0.1 * air; pose.hip -= down ? 0 : 4 * lands; Object.assign(pose, mixPose(stands, pose, sits)); }
      // Die Arme holen hinten aus und gehen im Sprung nach vorn; beim Aufstehen drückt er sich vom Polster ab.
      for (const side of [-1, 1] as const) bring(pose, side, [41 + 7 * air, (down && seat ? 30 : 50) * gather + (54 + 20 * air) * (1 - gather), -16 * gather + 20 * air + 6], 1 - 0.8 * ease(t, LANDS, 1), { elbow: 0.25 });
      pose.tailUp = 1; look.free = true; return;
    }
    if (walking || act === "geht") return;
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
      case "spielt": playing(look, time, { lane: Math.tanh(1.6 * (wave(time, 2.9) + 0.7 * wave(time, 1.7))) * (this.listens ? 0.15 : 1), cheer: hump(this.cheer), gaze: seen }); break;
      case "liest": reading(look, time, { what: "buch", up: this.up, gaze: seen }); break;
      case "zeitung": reading(look, this.paper.time, { what: "zeitung", up: Math.max(this.up, this.paper.dips), gaze: seen }); this.paper.turnsPage(look); this.paper.carries(look, this.grown, this.laid); pose.breath = 0.016 * wave(time, 3.6); if (!this.listens) look.face = "arbeitet"; break;
      case "trinkt": sitting(look, time); this.sips(look); break;
      case "sitzt": sitting(look, time); pose.twist = 0.1 * gaze.x; pose.turn = 0.35 * gaze.x; if (this.papers && this.grown > 0) this.paper.carries(look, this.grown, this.laid); break;
      default: this.stands(look); return void (talks && (look.face = "redet"));
    }
    pose.hip += dip;
    // Wer redet, redet mit dem ganzen Oberkörper.
    if (this.chat > 0.01 && act !== "tippt") { pose.nod += this.chat * 0.055 * wave(time, 0.87); pose.tilt += this.chat * 0.06 * wave(time, 2.3); pose.turn += this.chat * 0.07 * wave(time, 1.9); if (act === "sitzt") bring(pose, wave(time, 7.3) > 0 ? 1 : -1, [40 + 6 * wave(time, 1.3), 70 + 9 * wave(time, 0.95), 32], 0.9 * this.chat * Math.abs(wave(time, 7.3)) ** 0.4, { elbow: 0.4, palm: 0.5 }); }
    if (talks && !(act === "spielt" && this.cheer > 0.3)) look.face = act === "zeitung" && !this.listens ? "vorlesen" : "redet";
  }

  /** Ein Schluck, alle paar Sekunden: Die Tasse geht bis an den Mund, und der Kopf kommt ihr entgegen. */
  private sips(look: Look) {
    // So hoch ist sein Mund, gemessen am geraden Rumpf: Damit rechnet `bring`, im Sitzen wie im Stehen.
    const { pose } = look, mouth = 109, slot = Math.floor(this.time / 11), sip = hump2((this.time - slot * 11 - 1 - 6.5 * chance(slot * 3 + 1)) / 2.8) * (1 - this.chat);
    bring(pose, 1, [24 - 15 * sip, mouth - 48 + 42 * sip, 34 + 21 * sip], 1, { elbow: 0.5 + 0.3 * sip });
    pose.nod = 0.04 - 0.16 * sip; pose.turn = 0.1 * sip; look.right = grip("haelt"); look.face = sip > 0.5 ? "freut" : "bereit"; this.tipped = sip;
  }
  private tipped = 0;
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
    if (act === "giesst") watering(look, time, { at: this.thing([PLANT[0] - 11, 50, PLANT[2] + 8]), pour: this.pours, side: -1 });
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
    if (act === "automat") {
      // Links der Hebel, rechts die Knöpfe. Er steht mit dem Rücken zu uns, deshalb ist seine andere Seite am Hebel.
      const lane = Math.tanh(1.8 * (wave(time, 1.9) + 0.6 * wave(time, 1.1))), hit = Math.max(0, wave(time, 0.31)), slot = Math.floor(time / 0.62) % 3;
      reaching(look, 1, this.thing([LEVER[0] - 5 * lane, LEVER[1] + 2, LEVER[2]]), on); reaching(look, -1, this.thing([KNOBS[0] + 11 * (slot - 1), KNOBS[1] + 6 - 4 * hit, KNOBS[2]]), on);
      Object.assign(pose, { sway: 0.05 * lane, hipX: 3 * lane, turn: 0.05 * lane, nod: 0.02 }); look.right = grip("faust"); look.left = grip("tippt");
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
    const [x, y, z] = point(handsOf(this.last, spineOf(this.last.pose))[0], HOLD), [hx, hy, hz] = this.handle;
    return this.since > 0.3 && Math.hypot(this.at[0] + x * SIZE - (hx + ROOMS[this.room]) / 100, this.at[1] + y * SIZE - hy / 100, this.at[2] + z * SIZE - hz / 100) < 0.04;
  }
  /** Giesst er gerade, oder setzt er kurz ab? */
  private get pours() { const t = this.since % 8.6; return ease(t, 0.9, 1.7) * (1 - ease(t, 4.6, 5.3)); }
  /** Die Stelle auf der Leinwand, `before` vor dem Stoff. */
  private canvas(u: number, v: number, before: number): V3 { const [x, y, z] = onPicture(u, v, before); return this.mine([x + ROOMS[this.room] / 100, y, z]); }

  /** Alles, was die Zeichnung braucht: er selbst, was er in den Händen hält, die Schrift auf der Zeitung und das Wasser aus der Kanne. */
  show(news: News, specks: Speck[]) {
    const look = this.last!, moment = this.moment(), { act, time } = this, props: Prop[] = [], sheets: Sheet[] = [], swaps = this.carried !== null && this.carried.act !== act, ready = act !== "geht" && !this.hop && !swaps;
    const spine = spineOf(look.pose), hands = handsOf(look, spine), [left, right] = hands, l = point(left, HOLD), r = point(right, HOLD), chest: M4 = Object.assign(spine.chest.slice() as unknown as M4, { 12: 0, 13: 0, 14: 0 });
    const hold = (name: string, [x, y, z]: V3, nod: number, yaw = 0, roll = 0) => { props.push({ name, model: chain(move(x, y, z), chest, turn(nod, yaw, roll)) }); };
    // Der Controller liegt genau zwischen den Händen; beim Jubeln bleibt er in der rechten.
    if (act === "spielt" && ready) props.push({ name: "controller", model: padFrame(left, right, hump(this.cheer)) });
    if (ready && this.grown > 0) {
      if (act === "trinkt" || act === "pause") hold("becher", r, -0.95 * this.tipped);
      if (act === "trainiert") { hold("hantel", l, 0, 0.2); hold("hantel", r, 0, -0.2); }
      if (act === "kocht" && this.aim) {
        // Der Löffel ist nach unten gebaut: Er zeigt auf die Stelle im Topf und reicht genau dorthin.
        const [x, y, z] = direction(turn(0, this.spot.yaw, 0), this.aim), d: V3 = [x - r[0], y - r[1], z - r[2]];
        props.push({ name: "kelle", model: chain(move(...r), turn(-Math.atan2(d[1], Math.hypot(d[0], d[2])), Math.atan2(d[0], d[2]), 0), turn(-Math.PI / 2, 0, 0), stretch(1, clamp(Math.hypot(...d) / 42, 0.7, 1.4), 1)) });
      }
      if (act === "liest") { const leaf = leafOf(look, time, "buch", hands); props.push(...propsOf(look, time, act, hands)); if (leaf) props.push({ name: "buchblatt", model: leaf }); }
      if (act === "malt" || act === "giesst") props.push(...propsOf(look, time, act, hands));
      if (act === "giesst" && this.pours > FLOWS && this.grown === 1) {
        // Tropfen für Tropfen von der Tülle in die Erde
        const can = props.find(({ name }) => name === "kanne"); if (can) { const [x, y, z] = point(can.model, SPOUT), [ax, ay, az] = this.at, from: V3 = [ax + x * SIZE, ay + y * SIZE, az + z * SIZE], deep = Math.max(0.02, from[1] - 0.47), s = this.spot.yaw; for (let n = 0; n < 12; n += 1) { const t = (time * 2.6 + n / 12) % 1, far = 0.05 * t; specks.push({ x: from[0] + Math.sin(s) * far + 0.004 * wave(n, 2.7), y: from[1] - deep * t * t, z: from[2] + Math.cos(s) * far, size: 0.015, spin: 0, tip: 1.5, type: 4, shade: 0, tone: WATER }); } }
      }
    }
    if (ready) this.carried = { act: act as Act, props: [...props] }; else if (this.grown > 0 && this.carried) props.push(...this.carried.props);
    if (this.papers && this.grown > 0) {
      // Er nimmt sie vom Polster, schlägt sie auf und legt sie zusammengeklappt wieder dorthin. Liegt sie, zeichnet sie das Zimmer (`RESTS`).
      const { model, leaves, fresh, picture, version } = this.paper.show(news, look, hands, time, { open: this.grown, rest: this.laid, lays: act !== "zeitung" }), whole = chain(move(...this.at), stretch(SIZE), model);
      if (this.grown === 1) props.push({ name: "zeitungblatt", model });
      for (const layer of [{ leaves, fade: 1 }, ...(fresh ? [fresh] : [])]) sheets.push({ at: [whole[12], whole[13], whole[14]], model: whole, ...layer, yaw: 0, tip: 0, wide: PAGE.wide, high: PAGE.high, bend: 0, blow: 0, phase: 0, pop: 0, picture, version });
    }
    const k = ease(this.grown), sized = k >= 1 ? props : props.map(({ name, model }) => ({ name, model: chain(model, stretch(k, k, k)) }));
    return { at: this.at as unknown as V3, size: SIZE, scene: { ...look, time, since: moment.since, lasts: moment.lasts }, props: k > 0.02 ? sized : [], sheets, half: act === "schlaeft" ? 190 : 128 };
  }
}
/** So lange gähnt er, bevor er einschläft. */
const YAWNS = 1.6;
const WATER = [0.36, 0.7, 0.95] as const;
/** Vom Absprung bis zur Landung, beim Hüpfen. */
const LANDS = 0.66, flying = (t: number) => clamp((t - 0.25) / (LANDS - 0.25), 0, 1);
/** Auf und wieder ab, während `left` von 1 auf 0 fällt. */
const hump = (left: number) => (left <= 0 ? 0 : Math.min(ease(1 - left, 0, 0.14), ease(left, 0, 0.3)));
/** Hin und zurück: `t` läuft von 0 bis 1, dazwischen bleibt er kurz oben. */
const hump2 = (t: number) => (t <= 0 || t >= 1 ? 0 : Math.min(ease(t, 0, 0.35), 1 - ease(t, 0.65, 1)));
