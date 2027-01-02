import { describe, expect, it } from "vitest";
import { around, Motion } from "@/figur3d/bewegung";
import { paceTo, STROLL } from "@/figur3d/gang";
import { ankleOf, handFrame, hipOf, legTo, sleeveLine, type Look } from "@/figur3d/haltung";
import { SLEEVE, torsoHalf } from "@/figur3d/koerper";
import { dot, length, point, sub } from "@/figur3d/mathe";
import { lying, sitting } from "@/figur3d/taetigkeit";
import { CALM, jolts, standing, wish } from "@/test/figur";

const SIDES = [-1, 1] as const, FRAME = 1 / 120, FILM = 1 / 60;
/** Hüfte und Knie eines Beins, der Arm derselben Seite, wie hoch das Becken ist, und ob der Fuss steht. Winkel in Grad. */
function angles({ pose }: Look, body: Motion, side: -1 | 1) {
  const hip = hipOf(pose, side), { joint, end } = legTo(hip, ankleOf(pose, side), side), thigh = sub(joint, hip), shin = sub(end, joint), deg = 180 / Math.PI;
  return { hip: Math.atan2(thigh[2], -thigh[1]) * deg, knee: Math.acos(Math.min(1, dot(thigh, shin) / length(thigh) / length(shin))) * deg, arm: side < 0 ? pose.lz : pose.rz, high: pose.hip, across: pose.hipX * side, stands: body.feet[side < 0 ? 0 : 1].swing === null };
}
type Angles = ReturnType<typeof angles>;
/** Er geht im Raum geradeaus. Zurück kommt ein ganzer Zyklus, ab dem Aufsetzen des Fusses, in hundert Schritten. */
function cycle(speed: number, side: -1 | 1) {
  const body = standing(), seen: Angles[] = [], starts: number[] = [];
  for (let frame = 0; frame < 480; frame += 1) {
    const now = angles(body.update(wish({ time: frame * FRAME }), FRAME, speed * FRAME, { heading: 1.2, rest: 1.2 }), body, side);
    if (frame > 200 && now.stands && !seen[frame - 1].stands) starts.push(frame);
    seen.push(now);
  }
  const [from, to] = starts;
  return { seconds: (to - from) * FRAME, at: Array.from({ length: 100 }, (_, share) => seen[Math.round(from + (share / 100) * (to - from))]) };
}
/** Wo eine Kurve im Kreis ihre Gipfel hat. Ein Gipfel zählt, wenn es auf beiden Seiten um `least` hinuntergeht. */
function peaks(values: number[], least: number) {
  const found: number[] = [], count = values.length;
  values.forEach((value, place) => {
    const falls = (way: number) => { for (let step = 1; step < count; step += 1) { const next = values[(place + way * step + count) % count]; if (next > value || (next === value && way < 0)) return false; if (next <= value - least) return true; } return false; };
    if (falls(1) && falls(-1)) found.push(place);
  });
  return found;
}

describe("Gang", () => {
  it.each([95, STROLL, 170])("teilt den Zyklus bei Tempo %i wie ein Mensch in Stand und Schwung", (speed) => {
    const left = cycle(speed, -1), right = cycle(speed, 1), stands = left.at.filter((at) => at.stands).length;
    expect(stands).toBeGreaterThan(54);
    expect(stands).toBeLessThan(65);
    expect(left.seconds).toBeCloseTo(right.seconds, 1);
    expect(left.seconds).toBeGreaterThan(0.6);
  });

  it("beugt jedes Knie zweimal je Zyklus: beim Auffangen ein wenig, im Schwung weit", () => {
    for (const side of SIDES) {
      const knee = cycle(STROLL, side).at.map((at) => at.knee), [first, second, ...more] = peaks(knee, 4);
      expect(more).toEqual([]);
      expect(first).toBeGreaterThan(6);
      expect(first).toBeLessThan(24);
      expect(second).toBeGreaterThan(62);
      expect(second).toBeLessThan(80);
      // Aufgesetzt wird mit fast gestrecktem Bein, und zwischen den beiden steht es wieder fast gestreckt.
      expect(Math.min(...knee.slice(94), ...knee.slice(0, 3))).toBeLessThan(12);
      expect(Math.min(...knee.slice(22, 42))).toBeLessThan(12);
    }
  });

  it("nimmt das Bein aus der Hüfte weit nach vorn und hinter sich", () => {
    const hip = cycle(STROLL, -1).at.map((at) => at.hip);
    expect(hip[0]).toBeGreaterThan(25);
    expect(Math.min(...hip.slice(45, 65))).toBeLessThan(-8);
    expect(Math.max(...hip.slice(78, 95))).toBeGreaterThan(30);
  });

  it("hebt das Becken zweimal je Zyklus, über dem stehenden Bein, und trägt es dorthin hinüber", () => {
    const { at } = cycle(STROLL, -1), tops = peaks(at.map(({ high }) => high), 1), lows = peaks(at.map(({ high }) => -high), 1);
    expect(tops).toHaveLength(2);
    expect(lows).toHaveLength(2);
    expect(tops[0]).toBeGreaterThan(24);
    expect(tops[0]).toBeLessThan(42);
    expect(lows[0]).toBeLessThan(15);
    expect(at[28].across).toBeGreaterThan(2);
    expect(at[78].across).toBeLessThan(-2);
  });

  it("schwingt die Arme gegen die Beine", () => {
    for (const side of SIDES) {
      const { at } = cycle(STROLL, side), middle = (key: "arm" | "hip") => at.reduce((sum, one) => sum + one[key], 0) / at.length, arm = middle("arm"), hip = middle("hip");
      const both = at.reduce((sum, one) => sum + (one.arm - arm) * (one.hip - hip), 0), alone = (key: "arm" | "hip", mean: number) => Math.sqrt(at.reduce((sum, one) => sum + (one[key] - mean) ** 2, 0));
      expect(both / alone("arm", arm) / alone("hip", hip)).toBeLessThan(-0.75);
      expect(Math.max(...at.map((one) => one.arm)) - Math.min(...at.map((one) => one.arm))).toBeGreaterThan(22);
    }
  });

  it.each([0, 95, STROLL, 170, 384])("lässt die Arme bei Tempo %i am Körper hängen, statt sie abzuspreizen", (speed) => {
    const body = standing(), widest = torsoHalf(38)[0] + SLEEVE.radius[6] / 2 + 1, bends: number[] = [];
    for (let frame = 0; frame < 360; frame += 1) {
      const { pose, elbows, tucked } = body.update(wish({ time: frame * FRAME }), FRAME, speed * FRAME, { heading: 0, rest: 0 });
      if (frame < 150) continue;
      for (const [one, side] of SIDES.entries()) {
        const line = sleeveLine(pose, side, elbows![one], tucked![one]), finger = point(handFrame(pose, side, line, elbows![one], tucked![one]), [0, 17, 2]), name = `${frame}, ${side}`;
        // Von vorn gesehen: Weder Ärmel noch Hand stehen weiter ab als eine halbe Armdicke neben der breitesten Stelle des Pullis, und aussen schaut der Ärmel doch hervor.
        for (const [x] of [...line, finger]) expect(Math.abs(x), name).toBeLessThan(widest + (speed > 300 ? 0.6 : 0));
        expect(Math.abs(line[6][0]) + SLEEVE.radius[6], name).toBeGreaterThan(torsoHalf(line[6][1])[0] + 8);
        // Vom Schulterstück bis zum Ellbogen fällt er fast gerade, und die Finger hängen nicht an den Knien.
        expect(finger[1], name).toBeGreaterThan(14);
        const [from, joint, to] = [line[0], line[6], line[line.length - 1]], upper = sub(joint, from), lower = sub(to, joint);
        bends.push((Math.acos(dot(upper, lower) / length(upper) / length(lower)) * 180) / Math.PI);
      }
    }
    expect(Math.min(...bends)).toBeGreaterThan(speed > 300 ? 55 : 24);
    expect(Math.max(...bends)).toBeLessThan(speed > 300 ? 105 : 64);
  });

  it("geht aus einer Drehung heraus mit dem hinteren Fuss los, ohne dabei in die Knie zu sacken", () => {
    for (const to of [-1.3, -0.9, 0.5, 0.9, 1.3, 1.7, 2.1]) {
      const body = standing(); let speed = 0, gone = 0, low = 0;
      // Wie in der Wohnung: erst wenn weniger als 0,95 fehlt, geht er los.
      for (let frame = 0; frame < 120; frame += 1) {
        const left = to - body.now.yaw; let way = 0;
        if (gone > 0 || Math.abs(left) < 0.95) { speed = paceTo(speed, STROLL, 400 - gone, 1 / 60); way = speed / 60; gone += way; }
        low = Math.min(low, body.update(wish({ time: 2 + frame / 60 }), 1 / 60, way, { heading: to, rest: to, what: "geht" }).pose.hip);
      }
      expect(low, `${to}`).toBeGreaterThan(-7);
    }
  });

  it("rutscht auch in Kurven nicht, und lehnt sich hinein", () => {
    const body = standing();
    let x = 0, z = 0, before: ({ x: number; z: number } | null)[] = [null, null], leans = 0;
    for (let frame = 0; frame < 600; frame += 1) {
      const heading = frame < 120 ? 0 : (frame - 120) * 0.016, way = STROLL / 60;
      x += way * Math.sin(heading); z += way * Math.cos(heading);
      const { pose } = body.update(wish({ time: frame / 60 }), 1 / 60, way, { heading, rest: 0 });
      const now = body.feet.map((foot) => (foot.swing ? null : { x: foot.x + x, z: foot.z + z }));
      now.forEach((foot, side) => { const last = before[side]; if (foot && last) expect(Math.hypot(foot.x - last.x, foot.z - last.z)).toBeLessThan(1e-6); });
      before = now;
      if (frame > 240) leans += pose.sway / 360;
    }
    // Es geht im Kreis zu seiner Linken, von uns aus nach rechts.
    expect(leans).toBeLessThan(-0.03);
  });

  it.each([60, 140, 300])("kommt auf %i Einheiten weich in Gang und mit höchstens drei kurzen Schritten zum Stehen", (way) => {
    const body = standing(), { wrong, see } = jolts(`geht ${way}`, { ...CALM, Fuss: 8 });
    let speed = 0, left = way, stopped = 0, steps = 0, stood = [true, true];
    for (let frame = 0; frame < 420; frame += 1) {
      speed = left < 0.5 ? 0 : paceTo(speed, STROLL, left, 1 / 60);
      left -= speed / 60;
      see(body.update(wish({ time: frame / 60 }), 1 / 60, speed / 60, { heading: 0.7, rest: 0.7 }));
      const now = body.feet.map(({ swing }) => !swing || swing.t < 0);
      if (speed === 0) { stopped += 1; now.forEach((stands, side) => { if (!stands && stood[side]) steps += 1; }); }
      stood = now;
    }
    expect(wrong).toEqual([]);
    expect(left).toBeLessThan(0.5);
    expect(stopped).toBeGreaterThan(60);
    expect(steps).toBeLessThanOrEqual(3);
    expect(Math.abs(around(body.now.yaw - 0.7 - 0.32 * -1))).toBeLessThan(0.4);
  });

  it("rutscht auch in der Kurve nicht: Was steht, bleibt am Boden, wohin er auch schaut", () => {
    const body = standing(), at = { x: 0, z: 0 }, before = body.feet.map(() => ({ x: 0, z: 0, stood: false })); let slid = 0;
    for (let frame = 0; frame < 360; frame += 1) {
      // Er geht im Kreis und schaut dabei ein Stück voraus.
      const turned = frame * FRAME * 1.1, by = { x: Math.sin(turned) * STROLL * FRAME, z: Math.cos(turned) * STROLL * FRAME };
      body.update(wish({ time: frame * FRAME }), FRAME, STROLL * FRAME, { heading: turned + 0.3, rest: 0, by }); at.x += by.x; at.z += by.z;
      body.feet.forEach(({ x, z, swing }, one) => { const last = before[one]; if (last.stood && !swing) slid = Math.max(slid, Math.hypot(x + at.x - last.x, z + at.z - last.z)); before[one] = { x: x + at.x, z: z + at.z, stood: !swing }; });
    }
    expect(slid).toBeLessThan(0.05);
  });

  it("schaut beim Losgehen nicht noch einmal zurück", () => {
    const body = standing(), heading = 1.6, looks: number[] = [];
    // Erst dreht er sich um, dann fährt die Bühne los, und am Ziel will er wieder anders stehen.
    for (let frame = 0; frame < 200; frame += 1) { const goes = frame > 70, { pose } = body.update(wish({ time: frame * FRAME }), FRAME, goes ? Math.min(STROLL, (frame - 70) * 4) * FRAME : 0, { heading, rest: goes ? -0.1 : heading }); looks.push(pose.yaw + pose.turn); }
    let most = looks[60]; for (const look of looks.slice(60, 120)) { most = Math.max(most, look); expect(look).toBeGreaterThan(most - 0.1); }
  });

  it("lässt die Hand nicht fallen, wenn er mitten aus einer Nummer losgeht", () => {
    const body = standing(), { wrong, see } = jolts("winken, dann gehen", CALM);
    for (let frame = 0, left = 0; frame < 210; frame += 1) {
      const at = frame * FILM, waves = at < 1.2, goes = at > 1.45; left = goes ? Math.min(STROLL, left + 4) : 0;
      see(body.update(wish({ time: at, trick: waves ? "winken" : null, since: waves ? at : at - 1.2, lasts: 2.4 }), FILM, left * FILM, { heading: 1.2, rest: waves ? 0 : 1.2, what: waves ? "winkt" : "geht hin" }));
    }
    expect(wrong).toEqual([]);
  });

  it("lässt sich nicht fallen, wenn er sich zum Schlafen auf den Boden setzt, und legt sich in Ruhe hin", () => {
    for (const lies of [false, true]) {
      const body = standing(), { wrong, see } = jolts(lies ? "legt sich" : "setzt sich auf den Boden", CALM); let fastest = 0, took = 0, before = 0;
      if (lies) for (let frame = 0; frame < 90; frame += 1) body.update(wish({ time: frame * FILM }), FILM, 0, { heading: 0, rest: 0, what: "sitzt", shape: (look) => sitting(look, frame * FILM) });
      before = lies ? body.now.lie : body.now.hip;
      for (let frame = 0; frame < 150; frame += 1) {
        const time = 1.5 + frame * FILM;
        see(body.update(wish({ time, mood: "schlaeft", since: frame * FILM }), FILM, 0, { heading: 0, rest: 0, what: lies ? "liegt" : "steht", ...(lies ? { shape: (look: Look) => lying(look, time) } : {}) }));
        const now = lies ? body.now.lie : body.now.hip; fastest = Math.max(fastest, Math.abs(now - before) / FILM); before = now;
        if (Math.abs(now) < (lies ? 0.9 : 36)) took = frame * FILM;
      }
      expect(wrong).toEqual([]); expect(took).toBeGreaterThan(0.55); expect(took).toBeLessThan(1.6); expect(fastest).toBeLessThan(lies ? 2 : 90);
    }
  });

  it("lässt die Arme auch nach hinten schwingen, hinten fast gerade und vorn angewinkelt", () => {
    for (const side of SIDES) {
      const { at } = cycle(STROLL, side), arms = at.map((one) => one.arm);
      expect(Math.min(...arms)).toBeLessThan(-8); expect(Math.max(...arms)).toBeGreaterThan(20); expect(Math.max(...arms)).toBeLessThan(34);
    }
  });

  it("faltet beim Rennen kein Bein zusammen", () => {
    for (const side of SIDES) { const knees = cycle(400, side).at.map((one) => one.knee); expect(Math.max(...knees)).toBeLessThan(135); }
  });
});
