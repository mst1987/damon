import { describe, expect, it } from "vitest";

import { TRICK_MS, type Trick } from "@/components/nummern";
import { around, Motion } from "@/figur3d/bewegung";
import { STRIDE, type Mesh } from "@/figur3d/formen";
import { airtime, ankleOf, armTo, besideHead, GRIPS, HANGS, headFrame, headGap, hipOf, leapAt, legTo, lookAt, REST, sleeveLine, SNUG, tailLine, type Look, type Pose } from "@/figur3d/haltung";
import { BONES, buildParts, JOINTS, POCKET, RISE, SHOE, SLEEVE, torsoFront, torsoHalf } from "@/figur3d/koerper";
import { createHand } from "@/figur3d/hand";
import { spineOf, trunkOf } from "@/figur3d/rumpf";
import { chain, cross, dot, ease, length, move, point, sub, turn, undo, type V3 } from "@/figur3d/mathe";
import type { Mood } from "@/lib/plan";
import { CALM, corner, jolts, LEAPS, live, moment, standing, wish } from "@/test/figur";

const MOODS: Mood[] = ["bereit", "arbeitet", "erinnert", "fertig", "schlaeft"];
const TRICKS = Object.keys(TRICK_MS) as Trick[];

/** Jede Stimmung, jede Nummer zu jeder Zeit, und der Gang. */
function everyPose(): { name: string; pose: Pose }[] {
  const found: { name: string; pose: Pose }[] = [];
  for (const facing of [-1, 1] as const) {
    for (const mood of MOODS) {
      for (let time = 0; time < 2; time += 0.17) found.push({ name: `${mood} ${facing}`, pose: lookAt(moment({ mood, time, facing, gaze: { x: Math.sin(time * 5), y: Math.cos(time * 7) } })).pose });
      for (const trick of TRICKS) {
        const lasts = TRICK_MS[trick] / 1000;
        for (let since = 0; since <= lasts; since += lasts / 24) found.push({ name: `${mood} ${trick} ${(since / lasts).toFixed(2)} ${facing}`, pose: lookAt(moment({ mood, trick, since, lasts, time: 4 + since, facing })).pose });
      }
    }
    for (let step = 0; step < 1; step += 0.06) for (const walk of [-1, 1] as const) found.push({ name: `geht ${walk} ${facing}`, pose: lookAt(moment({ walk, step, facing })).pose });
  }
  return found;
}

const PARTS = buildParts();

describe("Damons Körper", () => {
  const hooded = buildParts({ hood: true }), parts = [...Object.entries(PARTS), ...(["head", "torso", "headphones"] as const).map((name) => [`${name} mit Kapuze`, hooded[name]] as const)];

  it.each(parts)("%s ist rundum geschlossen und zeigt die richtige Seite nach aussen", (_, mesh) => {
    expect(mesh.data.every(Number.isFinite)).toBe(true);
    expect(Math.max(...mesh.index)).toBeLessThan(mesh.data.length / STRIDE);
    // Sind alle Dreiecke aussen richtig herum, ist der Rauminhalt positiv.
    let volume = 0;
    for (let at = 0; at < mesh.index.length; at += 3) {
      const [a, b, c] = [0, 1, 2].map((step) => corner(mesh, mesh.index[at + step]));
      volume += dot(a, cross(b, c)) / 6;
    }
    expect(volume).toBeGreaterThan(0);
  });

  it("hat Richtungen der Länge eins, für das Licht und für die Kontur", () => {
    for (const [name, { data }] of parts) {
      let off = 0;
      for (let at = 0; at < data.length; at += STRIDE) for (const from of [at + 3, at + 6]) off = Math.max(off, Math.abs(Math.hypot(data[from], data[from + 1], data[from + 2]) - 1));
      expect(off, name).toBeLessThan(0.005);
    }
  });

  it("trägt die Kapuze nur auf Wunsch: Sie liegt um das ganze Gehäuse, die Hörner schauen heraus", () => {
    const reach = (mesh: Mesh) => [0, 1, 2].map((axis) => Math.max(...Array.from({ length: mesh.data.length / STRIDE }, (_, index) => corner(mesh, index)[axis]))), [plain, hood] = [reach(PARTS.head), reach(hooded.head)];
    expect(hood[1]).toBeGreaterThan(plain[1] + 8); expect(hood[0]).toBeGreaterThan(plain[0] + 5);
    // Vorn steht sie nicht über den Rahmen: Der Schirm bleibt frei.
    expect(hood[2]).toBeLessThan(plain[2] + 0.5);
  });
});

describe("Damons Hand", () => {
  it.each(Object.entries(GRIPS))("ist im Griff %s links und rechts geschlossen und nach aussen gewendet", (_, grip) => {
    for (const side of [-1, 1] as const) {
      const hand = createHand(side);
      hand.hold(grip);
      expect(hand.data.every(Number.isFinite)).toBe(true);
      let volume = 0;
      for (let at = 0; at < hand.index.length; at += 3) { const [a, b, c] = [0, 1, 2].map((step) => corner(hand, hand.index[at + step])); volume += dot(a, cross(b, c)) / 6; }
      // Auch zur Faust geballt bleibt es dieselbe Hand.
      expect(volume).toBeGreaterThan(600); expect(volume).toBeLessThan(1600);
    }
  });
});

describe("Haltungen", () => {
  const poses = everyPose();

  it("sind immer Zahlen", () => {
    expect(poses.flatMap(({ name, pose }) => Object.entries(pose).filter(([, value]) => !Number.isFinite(value)).map(([key]) => `${name}: ${key}`))).toEqual([]);
  });

  it("lassen keine Hand im Kopf stecken", () => {
    const wrong: string[] = [];
    for (const { name, pose } of poses) {
      const head = headFrame(pose);
      for (const side of [-1, 1] as const) {
        const wanted: V3 = side < 0 ? [pose.lx, pose.ly, pose.lz] : [pose.rx, pose.ry, pose.rz];
        const shoulder: V3 = [JOINTS.shoulder[0] * side, JOINTS.shoulder[1], JOINTS.shoulder[2]];
        const { end } = armTo(shoulder, besideHead(wanted, head), side, side < 0 ? pose.lElbow : pose.rElbow);
        if (headGap(end, head) <= 1) wrong.push(`${name}, Hand ${side}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("bleiben mit den Sohlen auf dem Boden oder darüber", () => {
    expect(poses.filter(({ pose }) => Math.min(pose.lfy, pose.rfy) < 0).map(({ name }) => name)).toEqual([]);
  });

  it("gibt es auch im Spiegel", () => {
    const [left, right] = ([-1, 1] as const).map((facing) => lookAt(moment({ mood: "erinnert", facing })));
    expect(right.pose.rx).toBeCloseTo(-left.pose.lx);
    expect(right.pose.yaw).toBeCloseTo(-left.pose.yaw);
    expect(right.pose.tailSide).toBe(-1);
    expect([right.left, right.right]).toEqual([left.right, left.left]);
  });

  it("schauen dorthin, wo getippt wurde, egal auf welcher Seite er steht", () => {
    for (const facing of [-1, 1] as const) {
      const still = lookAt(moment({ facing })).pose, looking = lookAt(moment({ facing, gaze: { x: 1, y: 0 } })).pose;
      expect(looking.turn).toBeGreaterThan(still.turn);
      expect(looking.eyeX).toBeGreaterThan(still.eyeX);
    }
  });

  it("wenden ihn beim Gehen dorthin, wo er hingeht", () => {
    for (const facing of [-1, 1] as const) {
      expect(lookAt(moment({ walk: 1, facing })).pose.yaw).toBeGreaterThan(1);
      expect(lookAt(moment({ walk: -1, facing })).pose.yaw).toBeLessThan(-1);
    }
  });
});

describe("Gelenke", () => {
  it("bringen die Hand ans Ziel, ohne die Knochen zu dehnen", () => {
    const shoulder: V3 = [-27, 75, -1];
    for (const hand of [[-15, 49, 20], [-67, 93, 14], [-300, 200, 90]] as V3[]) {
      const { joint, end } = armTo(shoulder, hand, -1);
      // Ausgestreckt und gehoben ist er ganz so lang wie seine Knochen, locker hängend ein wenig kürzer, und beide Teile gleich viel.
      const loose = length(sub(joint, shoulder)) / BONES.upperArm, hangs = hand[1] < 70;
      expect(loose).toBeGreaterThan(hangs ? HANGS - 0.001 : 0.999); expect(loose).toBeLessThan(hangs ? 0.97 : 1.001);
      expect(length(sub(end, joint)) / loose).toBeCloseTo(BONES.lowerArm, 1);
    }
    const near = armTo(shoulder, [-40, 60, 25], -1).end;
    expect(length(sub(near, [-40, 60, 25]))).toBeLessThan(0.01);
  });

  it("beugen die Knie nach vorn", () => {
    expect(legTo([-15, 44, 0], [-17, 18, 0], -1).joint[2]).toBeGreaterThan(3);
  });

  it("führen den Schweif auf die Seite, auf der er liegen soll", () => {
    const tip = (tailSide: number) => tailLine(JOINTS.tail, { ...REST, tailSide }, 12).at(-1)!;
    expect(tip(1)[0]).toBeGreaterThan(50);
    expect(tip(-1)[0]).toBeLessThan(-50);
  });

  it("finden aus jeder Drehung zurück", () => {
    const head = chain(move(3, -4, 5), turn(0.4, -1.2, 0.3)), at: V3 = [7, 8, 9];
    undo(head, point(head, at)).forEach((value, axis) => expect(value).toBeCloseTo(at[axis], 4));
  });
});

describe("Rumpf", () => {
  const pose: Pose = { ...REST, yaw: 0, lean: 0.4, sway: 0.2, twist: 0.3 };
  it("biegt sich: Der Saum bleibt am Becken, die Brust geht ganz mit", () => {
    const { at, chest } = trunkOf(pose);
    expect(length(sub(at([0, 27, 25]), [0, 27 + RISE, 25]))).toBeLessThan(4);
    expect(length(sub(at([0, 75, 0]), [0, 75 + RISE, 0]))).toBeGreaterThan(8);
    expect(chest[9]).toBeCloseTo(-Math.sin(0.4), 2);
  });
  it("findet von jedem Ort zurück, und eine Hand bleibt dabei eine Hand", () => {
    const { at, back, hold } = trunkOf(pose);
    for (const place of [[20, 65, 30], [-40, 80, 10], [30, 105, 40], [0, 45, 27]] as V3[]) expect(length(sub(back(at(place)), place))).toBeLessThan(0.1);
    const hand = hold(chain(move(30, 50, 30), turn(0.4, 0.2, 0.1)));
    for (const axis of [0, 4, 8]) expect(Math.hypot(hand[axis], hand[axis + 1], hand[axis + 2])).toBeCloseTo(1, 4);
  });
});

describe("Springen", () => {
  it("folgt der Schwerkraft: kein Absprung ohne Knie, und oben wird er langsam", () => {
    const down = 0.24, height = 40, fly = airtime(height), at = (t: number) => leapAt(down + t * fly, height, down).y;
    expect(leapAt(down * 0.6, height, down).knees).toBeGreaterThan(0.9);
    expect(at(0)).toBeCloseTo(0);
    expect(at(0.5)).toBeCloseTo(height);
    expect(at(1)).toBeCloseTo(0);
    // Überall im Flug dieselbe Beschleunigung.
    const falls = [0.2, 0.5, 0.8].map((t) => at(t + 0.1) + at(t - 0.1) - 2 * at(t));
    for (const fall of falls) expect(fall).toBeCloseTo(falls[0], 5);
    expect(leapAt(down + fly + 0.085, height, down).knees).toBeGreaterThan(0.9);
  });
});

// Hier wird viel vorgespielt. Auf einem beschäftigten Rechner dauert das, deshalb das eigene Zeitlimit.
describe("Bewegung", { timeout: 60_000 }, () => {
  const planted = ({ feet }: Pick<Motion, "feet">) => feet.map(({ x, z, yaw, swing }) => (swing && swing.t > 0 ? null : { x, z, yaw }));
  /** Ein Bild daraus: `at` zählt ab dem Anfang der Nummer. */
  type Frame = { at: number; look: Look; now: Pose; feet: Motion["feet"] };
  const films = new Map<Trick | Mood, Frame[]>(), BEFORE = 0.5, AFTER = 1.6, LATER = 9;
  const lastsOf = (name: Trick | Mood) => (name in TRICK_MS ? TRICK_MS[name as Trick] / 1000 : 3.3);
  /** Jede Nummer und jede Stimmung, einmal vorgespielt und für alle Prüfungen aufgehoben: kurz davor, dabei, und wie er danach zur Ruhe kommt. */
  function film(name: Trick | Mood): Frame[] {
    const known = films.get(name);
    if (known) return known;
    const body = standing(), frames: Frame[] = [], trick = TRICKS.find((each) => each === name) ?? null, mood = MOODS.find((each) => each === name) ?? "bereit";
    const keep = (from: number) => (look: Look, at: number) => { frames.push({ at: from + at, look: { ...look, pose: { ...look.pose } }, now: { ...body.now }, feet: structuredClone(body.feet) }); };
    live(body, BEFORE, { time: 1 }, keep(-BEFORE));
    live(body, lastsOf(name), { trick, mood, time: 1.5 }, keep(0));
    live(body, AFTER, { time: LATER }, keep(lastsOf(name)));
    films.set(name, frames);
    return frames;
  }
  const during = (name: Trick | Mood) => film(name).filter(({ at }) => at > 0 && at <= lastsOf(name) + 1e-6);

  it("tritt beim Umdrehen um: Was steht, rutscht nicht, und nur ein Fuss ist in der Luft", () => {
    const frames = film("dom").filter(({ at }) => at > 0), end = frames.at(-1)!;
    let before = planted(frames[0]), steps = 0, turned = 0;
    frames.slice(1).forEach((frame) => {
      const now = planted(frame), { pose } = frame.look;
      expect(now.filter((foot) => foot === null).length).toBeLessThan(2);
      now.forEach((foot, side) => {
        const last = before[side];
        if (foot && last) expect(Math.hypot(foot.x - last.x, foot.z - last.z) + Math.abs(foot.yaw - last.yaw)).toBeLessThan(1e-9);
        if (!foot && last) steps += 1;
      });
      before = now;
      turned = Math.max(turned, Math.abs(around(pose.yaw - REST.yaw)));
    });
    expect(turned).toBeGreaterThan(2.7);
    // Hin und zurück, jedes Mal mit ein paar Schritten.
    expect(steps).toBeGreaterThanOrEqual(6);
    expect(steps).toBeLessThanOrEqual(12);
    // Am Ende steht er wieder, wie er stand.
    expect(around(end.now.yaw - REST.yaw)).toBeCloseTo(0, 1);
    for (const { x, yaw, side } of end.feet) {
      expect(Math.abs(x - 17.5 * side)).toBeLessThan(7);
      expect(Math.abs(around(yaw - REST.yaw - 0.16 * side))).toBeLessThan(0.4);
    }
  });

  it("dreht den Kopf vor dem Körper, aber nie weiter als ans Ziel", () => {
    const start = film("dom").filter(({ at }) => at <= 0).at(-1)!.now.yaw;
    for (const { at, look: { pose } } of during("dom").filter(({ at }) => at < 1.6)) {
      const head = pose.yaw + pose.turn - start, trunk = pose.yaw - start;
      if (at > 0.3 && at < 0.8) expect(head - trunk).toBeGreaterThan(0.25);
      expect(head).toBeLessThan(3.2);
    }
  });

  it("geht, ohne zu gleiten: Der stehende Fuss bleibt liegen, während die Bühne weiterzieht", () => {
    for (const speed of [90, 220, -220]) {
      const body = standing();
      live(body, 0.6, {}, undefined, speed);
      let before = planted(body), steps = 0;
      live(body, 1.5, { time: 1 }, ({ pose }) => {
        const now = planted(body);
        expect(Math.sign(pose.yaw)).toBe(Math.sign(speed));
        now.forEach((foot, side) => {
          const last = before[side];
          if (foot && last) { expect(foot.x - last.x).toBeCloseTo(-speed / 60, 6); expect(foot.z).toBe(last.z); }
          if (!foot && last) steps += 1;
        });
        before = now;
      }, speed);
      expect(steps).toBeGreaterThan(2);
    }
  });

  it("hält jeden stehenden Fuss am Boden: Kein Bein ist zu kurz, auch nicht beim Torkeln", () => {
    const wrong: string[] = [];
    for (const trick of ["dom", "schwindlig", "niesen", "klopfen", "draengeln", "gaehnen"] as const) for (const { at, look: { pose }, feet } of during(trick)) for (const foot of feet) {
      if (foot.swing) continue;
      const ankle = ankleOf(pose, foot.side), { end } = legTo(hipOf(pose, foot.side), ankle, foot.side);
      if (length(sub(end, ankle)) >= 0.8) wrong.push(`${trick} ${at.toFixed(2)}`);
    }
    expect(wrong).toEqual([]);
  });

  it("rollt auf der Sohle ab, statt in den Boden zu sinken, und das Knie schnappt nie", () => {
    const soles = [PARTS.shoeL, PARTS.shoeR].map((shoe) => Array.from({ length: shoe.data.length / STRIDE }, (_, index) => corner(shoe, index)).filter(([, y], index) => y < -12 && index % 5 === 0));
    const wrong: string[] = [];
    // Im Schwung geht das Knie weit auf und zu. Wer läuft, zieht das Bein noch schneller durch.
    const step = (name: string, most = 690) => {
      const before: (V3 | null)[] = [null, null];
      return ({ pose }: Look, time: number) => {
        const { whole } = spineOf(pose);
        for (const [one, side] of ([-1, 1] as const).entries()) {
          const { joint, end } = legTo(hipOf(pose, side), ankleOf(pose, side), side, pose.seat), shoe = chain(whole, move(...end), turn(side < 0 ? pose.lfp : pose.rfp, side < 0 ? pose.lfw : pose.rfw, 0)), knee = point(whole, joint), last = before[one];
          let low = Infinity;
          for (const [x, y, z] of soles[one]) low = Math.min(low, shoe[1] * x + shoe[5] * y + shoe[9] * z + shoe[13]);
          if (low <= -0.6) wrong.push(`${name}, Sohle bei ${time.toFixed(2)} s: ${low.toFixed(1)}`);
          if (last && length(sub(knee, last)) * 60 >= most) wrong.push(`${name}, Knie bei ${time.toFixed(2)} s`);
          before[one] = knee;
        }
      };
    };
    const knees = (name: string, seconds: number, tell: (body: Motion, time: number) => Look, most?: number) => { const body = standing(), see = step(name, most); for (let time = 0; time < seconds; time += 1 / 60) see(tell(body, time), time); };
    /** So fährt ihn die Wohnung an und ab: nicht auf einen Schlag. */
    const driven = () => { let speed = 0; return (goal: number) => (speed += (goal - speed) * (1 - Math.exp(-7 / 60))) / 60; };
    for (const [speed, most] of [[90], [170], [250, 1000]]) { const way = driven(); knees(`geht ${speed}`, 2.5, (body, time) => body.update(wish({ time }), 1 / 60, way(time < 2 ? speed : 0)), most); }
    knees("kehrt um", 4, (body, time) => body.update(wish({ time }), 1 / 60, (150 * Math.sin(time * 2.1)) / 60));
    const way = driven();
    knees("geht im Raum umher", 6, (body, time) => { const heading = time % 2 < 1.6 ? Math.floor(time / 2) * 2.3 : 0; return body.update(wish({ time }), 1 / 60, way(time % 2 < 1.2 ? 150 : 0), { heading, rest: -heading * 0.5 }); });
    const dance = step("tanzen");
    for (const { at, look } of during("tanzen")) dance(look, at);
    expect(wrong).toEqual([]);
  });

  it("dreht sich beim Tanzen auf dem Ballen, ohne dass der wandert", () => {
    const balls: V3[] = [];
    for (const { look: { pose, spin } } of during("tanzen")) { if (spin) { const [x, , z] = point(spineOf(pose).whole, [pose.lfx + SHOE.ball * Math.sin(pose.lfw), 0, pose.lfz + SHOE.ball * Math.cos(pose.lfw)]); balls.push([x, 0, z]); } }
    expect(balls.length).toBeGreaterThan(40);
    for (const at of balls) expect(length(sub(at, balls[0]))).toBeLessThan(0.5);
  });

  it("schaut im Raum genau dorthin, wohin er soll", () => {
    for (const facing of [-1, 1] as const) for (const rest of [0, 0.8, -1.3]) {
      const body = standing();
      let look: Look | null = null;
      for (let frame = 1; frame < 90; frame += 1) look = body.update(wish({ time: frame / 30, facing }), 1 / 30, 0, { heading: 0, rest });
      expect(look!.pose.yaw).toBeCloseTo(rest, 1);
    }
  });

  it("landet nach dem Salto auf den Füssen", () => {
    let high = 0, upside = false;
    for (const { look: { pose } } of during("salto")) { high = Math.max(high, pose.y); upside ||= Math.cos(pose.pitch) < -0.9; }
    const { now } = film("salto").find(({ at }) => at >= 2)!;
    expect(high).toBeGreaterThan(75);
    expect(upside).toBe(true);
    expect(now.y).toBeCloseTo(0, 1);
    expect(around(now.pitch)).toBeCloseTo(0, 1);
  });

  it("kommt nach jeder Nummer zur Ruhe", () => {
    const goal = lookAt(moment({ time: LATER + AFTER })).pose;
    for (const trick of TRICKS) {
      const { now } = film(trick).at(-1)!;
      for (const key of ["y", "hip", "lx", "ly", "lz", "rx", "ry", "nod", "tilt", "lean", "phones", "yoyo"] as const) expect(Math.abs(now[key] - goal[key]), `${trick}: ${key}`).toBeLessThan(1.6);
    }
  });

  it("lässt die Arme aussen am Bauch vorbei, auch auf dem Weg in die Tasche und heraus", () => {
    const wrong: string[] = [];
    for (const trick of ["bereit", ...TRICKS] as const) {
      for (const { at, look: { pose, elbows, tucked } } of film(trick)) {
        for (const [one, side] of ([-1, 1] as const).entries()) {
          const arm = sleeveLine(pose, side, elbows![one], tucked![one]);
          // Das erste Stück ist die Schulter, dort ist er angewachsen.
          arm.forEach(([x, y, z], step) => {
            if (step < 5) return;
            const [wide, deep] = torsoHalf(y), r = SLEEVE.radius[step];
            // An der Seite drückt er sich ein Stück in den weichen Stoff.
            if (((Math.abs(x) / (wide + 1.6 + r * SNUG)) ** 2.4 + (Math.abs(z) / (deep + r)) ** 2.4) ** (1 / 2.4) < (tucked![one] > 0.6 ? 0.95 : 0.99)) wrong.push(`${trick} ${at.toFixed(2)} Ärmel ${side}, Stück ${step}`);
          });
          // Vor der Tasche vorbei geht es nur mit Abstand, hinein nur von der Seite.
          const [x, y, z] = arm[arm.length - 1];
          if (Math.abs(x) < 22 && y > POCKET.low && y < POCKET.low + POCKET.high && z < torsoFront(x, y) + POCKET.deep) wrong.push(`${trick} ${at.toFixed(2)} Hand ${side}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("formt die Hand ohne Sprung um: Keine Ecke macht zwischen zwei Bildern mehr als ein kleines Stück", () => {
    const hand = createHand(-1);
    let before: Float32Array | null = null;
    for (const { look: { grips } } of film("redet")) {
      hand.hold(grips![0]);
      if (before) for (let at = 0; at < before.length; at += STRIDE) if (Math.hypot(hand.data[at] - before[at], hand.data[at + 1] - before[at + 1], hand.data[at + 2] - before[at + 2]) > 3) throw new Error(`Ecke ${at / STRIDE}`);
      before = hand.data.slice();
    }
  });

  it.each([...TRICKS, ...MOODS])("%s beginnt und endet ohne Ruck, in jedem Gelenk", (name) => {
    const { wrong, see } = jolts(name, ["hopst", "salto", "schoner", "fertig"].includes(name) ? LEAPS : CALM);
    for (const { look } of film(name)) see(look);
    expect(wrong).toEqual([]);
  });

  it("geht los und bleibt stehen ohne Ruck", () => {
    const body = standing(), { wrong, see } = jolts("geht", { ...CALM, Fuss: 9 });
    let way = 0;
    for (let frame = 1; frame < 260; frame += 1) { const at = frame / 60; way = 130 * Math.min(ease(at, 0.3, 0.8), 1 - ease(at, 2.4, 2.9)); see(body.update(wish({ time: 1 + at, since: at }), 1 / 60, way / 60)); }
    expect(wrong).toEqual([]);
  });

  it("übersteht eine lange Pause", () => {
    const body = standing(), { pose } = body.update(wish({ trick: "tanzen", since: 1, lasts: 3, time: 90 }), 30);
    for (const [key, value] of Object.entries(pose)) expect(Math.abs(value), key).toBeLessThan(400);
  });
});
