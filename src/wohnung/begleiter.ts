import { TRICK_MS, type Trick } from "@/components/nummern";
import { Motion } from "@/figur3d/bewegung";
import { paceTo } from "@/figur3d/gang";
import { bring, type Look } from "@/figur3d/haltung";
import { clamp, ease, type V3 } from "@/figur3d/mathe";
import { BACK, beamAt, GONE } from "@/wohnung/beamen";
import { SIZE, TALL } from "@/wohnung/bewohner";
import type { Frame } from "@/wohnung/welt";

/**
 * Damon beim Einkaufen: Er geht voraus, dreht sich am Halt um, schaut, wo wir
 * bleiben, und zeigt auf das, was noch fehlt. Er geht mit derselben Gangart wie
 * in der Wohnung (`bewegung.ts`). Ist es sehr weit, beamt er.
 */
/** Gemütlich und eilig, in Einheiten der Welt je Sekunde. Gemütlich bleibt er gerade noch im Gehen. */
export const PACE = { walk: 1.62, run: 3.3 };
/** Weiter als das läuft er nicht, das dauerte zu lange. */
const FAR = 7;
const around = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export class Companion {
  at: V3 = [0, 0, 0]; speaks = false; gaze = { x: 0, y: 0 };
  /** Worauf er zeigt: links oder rechts von uns aus. 0 heisst, er zeigt nicht. */
  points: -1 | 0 | 1 = 0;
  private body = new Motion(); private time = 0; private since = 0; private to: V3 = [0, 0, 0]; private walks = false; private speed = 0; private turning = 0; private heading = 0; private top = PACE.walk;
  private trick: { name: Trick; since: number } | null = null; private leap: { t: number; to: V3; there: boolean } | null = null; private look: Look | null = null; private side: -1 | 1 = 1; private arm = 0; private chat = 0;

  put(at: V3) { this.at = [...at]; this.to = [...at]; this.walks = false; this.speed = 0; this.leap = null; this.body.settle({ ...this.moment(), walk: 0, step: 0, pace: 0 }); for (let n = 0; n < 90; n += 1) this.step(1 / 60); }
  go(to: V3, hurry: boolean) {
    const far = Math.hypot(to[0] - this.at[0], to[2] - this.at[2]); this.top = hurry ? PACE.run : PACE.walk;
    if (this.leap && !this.leap.there) { this.leap.to = [...to]; return; }
    if (far > FAR) { this.leap = { t: 0, to: [...to], there: false }; this.walks = false; return; }
    if (far < 0.02) return;
    this.to = [...to]; this.trick = null; if (!this.walks) { this.walks = true; this.turning = 0; }
  }
  play(name: Trick) { if (!this.walks && !this.leap) this.trick = { name, since: 0 }; }
  get moves() { return this.walks || this.leap !== null; }
  /** Wie lange er schon steht. */
  get rests() { return this.walks ? 0 : this.since; }
  get mouth(): V3 { const { yaw } = this.body.now; return [this.at[0] + 0.2 * Math.sin(yaw), this.at[1] + TALL.mouth, this.at[2] + 0.2 * Math.cos(yaw)]; }
  get high() { return TALL.stands; }

  private moment() { const { trick, time, gaze } = this; return { mood: "bereit" as const, trick: trick?.name ?? null, since: trick?.since ?? this.since, lasts: trick ? TRICK_MS[trick.name] / 1000 : 1, time, facing: -1 as const, gaze }; }
  step(dt: number) {
    this.time += dt; this.since += dt;
    if (this.trick) { this.trick.since += dt; if (this.trick.since > TRICK_MS[this.trick.name] / 1000) this.trick = null; }
    if (this.leap) { const { leap } = this; leap.t += dt; if (!leap.there && leap.t >= GONE) { const t = leap.t; this.put(leap.to); this.since = 0; this.leap = { t, to: leap.to, there: true }; } else if (leap.t >= BACK) this.leap = null; }
    let way = 0;
    if (this.walks) {
      const dx = this.to[0] - this.at[0], dz = this.to[2] - this.at[2], left = Math.hypot(dx, dz), goal = left > 0.05 ? Math.atan2(dx, dz) : this.heading;
      // Erst umdrehen, dann losgehen.
      if (this.speed === 0 && this.turning < 0.8 && Math.abs(around(this.body.now.yaw - goal)) > 0.95) { this.turning += dt; this.heading = goal; }
      else {
        if (this.speed === 0) this.heading = goal;
        // Soll er plötzlich in die andere Richtung, bremst er erst.
        const back = Math.abs(around(goal - this.heading)) > 1.6;
        this.speed = back ? Math.max(0, this.speed - 7 * dt) : paceTo(this.speed / SIZE, this.top / SIZE, left / SIZE, dt) * SIZE;
        if (back && this.speed === 0) this.turning = 0;
        const far = back ? this.speed * dt : Math.min(left, this.speed * dt); way = far / SIZE;
        if (!back) this.heading += clamp(around(goal - this.heading), -4 * dt, 4 * dt);
        const s = back ? Math.sin(this.heading) : left > 0 ? dx / left : 0, c = back ? Math.cos(this.heading) : left > 0 ? dz / left : 0; this.at = [this.at[0] + s * far, this.at[1], this.at[2] + c * far];
        if (!back && left - far < 0.004) { this.at = [...this.to]; this.walks = false; this.speed = 0; this.since = 0; }
      }
    }
    if (this.points) this.side = this.points;
    this.arm = clamp(this.arm + (this.points && !this.walks && !this.trick && this.since > 0.35 ? dt / 0.4 : -dt / 0.3), 0, 1); this.chat += ((this.speaks ? 1 : 0) - this.chat) * (1 - Math.exp(-dt * 7));
    this.look = this.body.update(this.moment(), dt, way, { heading: this.heading, rest: 0.12 * this.side * ease(this.arm), what: this.arm > 0.02 ? `zeigt ${this.side}` : "steht", shape: (look, walking) => this.shape(look, walking) });
  }
  private shape(look: Look, walking: boolean) {
    const { pose } = look, { side } = this, on = ease(this.arm);
    if (walking || this.trick) return;
    if (on > 0) { bring(pose, side, [64, 92 + 3 * Math.sin(this.time * 2.1), 20], on, { elbow: 0.15 }); look[side < 0 ? "left" : "right"] = on > 0.4 ? "zeigt" : "ruht"; pose.turn += 0.3 * side * on; }
    if (this.chat > 0.01) { pose.nod += this.chat * 0.05 * Math.sin(this.time * 7.2); pose.tilt += this.chat * 0.05 * Math.sin(this.time * 2.7); }
    if (this.speaks) look.face = "redet";
  }
  show(): NonNullable<Frame["figure"]> {
    const { time, since, lasts } = this.moment();
    return { at: this.at, size: SIZE, scene: { ...this.look!, time, since, lasts }, props: [], half: this.arm > 0 || this.trick ? 132 : 104, beam: this.leap ? beamAt(this.leap.t) : null };
  }
}
