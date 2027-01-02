import { describe, expect, it } from "vitest";

import { STRIDE, type Mesh } from "@/figur3d/formen";
import { createHand, HOLD } from "@/figur3d/hand";
import { ankleOf, armTo, skullFrame, type Look } from "@/figur3d/haltung";
import { buildParts, JOINTS, SCREEN, torsoHalf } from "@/figur3d/koerper";
import { between, direction, dot, ease, length, multiply, point, sub, times, turn, undo, type V3 } from "@/figur3d/mathe";
import { armOf, handsOf, spineOf, trunkOf } from "@/figur3d/rumpf";
import { BRUSH, DESK_KEYS, leafing, lying, painting, PILLOW, propsOf, reaching, reading, sitting, SPOUT, steppedBack, typing, watering } from "@/figur3d/taetigkeit";
import { mousing, padding, type Play } from "@/figur3d/zocken";
import { CALM, corner, jolts, standing, wish } from "@/test/figur";

// Hier wird viel vorgespielt. Auf einem beschäftigten Rechner dauert das, deshalb das eigene Zeitlimit.
describe("In der Wohnung", { timeout: 60_000 }, () => {
  const DOING: Record<string, (look: Look, time: number) => void> = {
    sitzen: (look, time) => sitting(look, time),
    tippen: (look, time) => typing(look, time, { quick: ease(time, 2, 3), up: ease(time, 4, 4.4) - ease(time, 5, 5.4), gaze: { x: 0.7, y: -0.4 } }),
    "am Rechner spielen": (look, time) => void mousing(look, time, play(time), { screen: [6, 105, 154], keys: [30, 30, 42], mouse: [-29, 25, 42] }, { share: ease(time, 4.9, 5.4), side: 1 }),
    "am Fernseher spielen": (look, time) => padding(look, time, play(time), { screen: [0, 30, 128] }, { share: ease(time, 4.9, 5.4), side: -1 }),
    greifen: (look, time) => reaching(look, 1, [36, 90, 52], ease(time, 0.2, 0.9) - ease(time, 2, 2.7)),
    liegen: (look, time) => lying(look, time),
    "das Buch": (look, time) => reading(look, time + 10.5, { what: "buch", up: time > 4.2 ? 1 : 0, gaze: { x: 0.6, y: 0.2 } }),
    "die Zeitung": (look, time) => reading(look, time + 10.5, { what: "zeitung", up: time > 4.5 ? 1 : 0, gaze: { x: -0.6, y: 0.2 } }),
    malen: (look, time) => painting(look, time + 13, brush(time)),
    giessen: (look, time) => watering(look, time, { at: [25, 58, 91], pour: ease(time, 0.9, 1.7) - ease(time, 4.2, 4.9) }),
  };
  /** Kurven, Klicks, dann wird es knapp, er jubelt, und am Ende geht doch noch etwas schief. */
  const play = (time: number): Play => { const cheer = ease(time, 2.4, 2.9) - ease(time, 3.3, 3.9); return { lane: Math.sin(time * 2.4), tight: ease(time, 1, 1.8) - ease(time, 2.2, 2.6), mouse: { x: Math.sin(time * 3), y: Math.cos(time * 2.3) }, click: Math.max(0, Math.sin(time * 9)) ** 4, keys: [0.5 + 0.5 * Math.sin(time * 4), 0, 0, 0.5 - 0.5 * Math.sin(time * 4)], cheer, slump: ease(time, 4, 4.5) - ease(time, 5.2, 5.8), flinch: 0, busy: 1 - cheer }; };
  /** Ein Strich über die Leinwand, Farbe holen, noch ein Strich, zuhören. */
  const brush = (time: number) => { const down = ease(time, 0.9, 1.1) - ease(time, 2, 2.2) + ease(time, 3.2, 3.4), way = time / 6; return { at: [58 - 12 * way - 7 * (1 - down), 78 + 76 * way, 22 + 55 * way] as V3, on: down, dips: ease(time, 2.2, 2.5) - ease(time, 2.9, 3.2), rests: ease(time, 5, 5.3) }; };
  /** Was er dort tut: sechs Sekunden lang, und wie er danach wieder aufhört. */
  const dwelt = new Map<string, { at: number; look: Look }[]>();
  function dwell(name: string, see: (look: Look, at: number) => void, from = 0, to = Infinity) {
    let frames = dwelt.get(name);
    if (!frames) {
      const body = standing();
      frames = Array.from({ length: 450 }, (_, frame) => { const at = (frame + 1) / 60, look = body.update(wish({ time: 1 + at, since: at }), 1 / 60, 0, { heading: 0, rest: 0, shape: (now) => { if (at <= 6) DOING[name](now, at); } }); return { at, look: { ...look, pose: { ...look.pose } } }; });
      dwelt.set(name, frames);
    }
    for (const { at, look } of frames) if (at >= from && at <= to) see(look, at);
  }

  it.each(Object.keys(DOING))("%s beginnt und endet ohne Ruck", (name) => {
    const { wrong, see } = jolts(name, CALM);
    dwell(name, see);
    expect(wrong).toEqual([]);
  });

  it("trifft beim Tippen die Tasten: nie darin, oft darauf, und die Handgelenke bleiben ruhig", () => {
    const hands = [createHand(-1), createHand(1)], lows: number[][] = [[], []], wrists: number[][] = [[], []];
    dwell("tippen", (look) => {
      const spine = trunkOf(look.pose);
      for (const [one, side] of ([-1, 1] as const).entries()) {
        const { hand, sleeve } = armOf(look, side, spine), { hold, data } = hands[one];
        hold(look.grips![one]);
        let low = Infinity;
        for (let each = 0; each < data.length; each += STRIDE) if (data[each + 1] > 11.2 && Math.abs(data[each]) < 10) low = Math.min(low, point(hand, [data[each], data[each + 1], data[each + 2]])[1]);
        lows[one].push(low); wrists[one].push(sleeve[sleeve.length - 1][1]);
      }
    }, 1, 4);
    for (const one of [0, 1]) {
      expect(Math.min(...lows[one])).toBeGreaterThan(DESK_KEYS.y - 1);
      // Ein Anschlag ist, wenn die Fingerspitze auf der Taste ankommt und wieder geht.
      const hits = lows[one].filter((low, at, all) => low < DESK_KEYS.y + 0.5 && low <= all[at - 1] && low < all[at + 1]).length;
      expect(hits).toBeGreaterThan(5);
      expect(Math.max(...wrists[one]) - Math.min(...wrists[one])).toBeLessThan(2);
    }
  });

  it("liegt auf dem Polster und mit dem Kopf auf dem Kissen", () => {
    const parts = buildParts();
    for (const head of [-1, 1] as const) {
      const body = standing();
      let look: Look | null = null;
      for (let frame = 1; frame < 80; frame += 1) look = body.update(wish({ time: 1 + frame / 20 }), 1 / 20, 0, { heading: 0, rest: 0, shape: (now) => lying(now, frame / 20, { head }) });
      const spine = spineOf(look!.pose), box = (mesh: Mesh, place: (at: V3) => V3) => { const all = Array.from({ length: mesh.data.length / STRIDE }, (_, index) => place(corner(mesh, index))); return [0, 1].map((axis) => [Math.min(...all.map((at) => at[axis])), Math.max(...all.map((at) => at[axis]))]); };
      const skull = multiply(spine.chest, skullFrame(look!.pose)), [across, high] = box(parts.head, (at) => point(skull, at)), [, torso] = box(parts.torso, spine.at);
      // Der Kopf drückt das Kissen ein, aber er liegt nicht im Polster; der Pulli auch nicht.
      expect(high[0]).toBeGreaterThan(PILLOW.high * 0.3); expect(high[0]).toBeLessThan(PILLOW.high);
      expect(torso[0]).toBeGreaterThan(-4); expect(torso[1]).toBeLessThan(90);
      expect(Math.sign((across[0] + across[1]) / 2)).toBe(head); expect(Math.max(...across.map(Math.abs))).toBeLessThan(114);
      for (const side of [-1, 1] as const) { const [x, y] = point(spine.whole, ankleOf(look!.pose, side)); expect(y, `Fuss ${side}`).toBeGreaterThan(4); expect(Math.abs(x)).toBeLessThan(86); }
    }
  });

  it("hält Buch und Zeitung an den Rändern und blättert alle 8 bis 14 Sekunden um", () => {
    for (const [name, what, out] of [["das Buch", "buch", 24.5], ["die Zeitung", "zeitung", 45]] as const) {
      const turns: number[] = [];
      for (let time = 0; time < 300; time += 0.05) if (leafing(time, what).turn > 0 && leafing(time - 0.05, what).turn === 0) turns.push(time);
      for (const [index, time] of turns.slice(1).entries()) { expect(time - turns[index]).toBeGreaterThan(7.9); expect(time - turns[index]).toBeLessThan(14.1); }
      dwell(name, (look, at) => {
        const [{ model }] = propsOf(look, at + 10.5, what === "buch" ? "liest" : "zeitung"), [left, right] = handsOf(look).map((hand) => undo(model, point(hand, HOLD)));
        expect(Math.hypot(left[0] + out, left[2]), `${name} links ${at.toFixed(2)}`).toBeLessThan(5);
        if (leafing(at + 10.5, what).turn === 0 && leafing(at + 10.2, what).turn === 0) expect(Math.hypot(right[0] - out, right[2]), `${name} rechts ${at.toFixed(2)}`).toBeLessThan(5);
      }, 1, 5.5);
    }
  });

  it("malt mit der Spitze genau dort, wo sie hingehört, und nie vor dem Gesicht", () => {
    // Drei Arten, wie er davor stehen kann, und dazu die Staffelei, wie sie in seiner Wohnung steht: links und rechts am Bild, und wie es gedreht ist.
    const ROOM = [[68, 9], [49.5, 88], [-0.97, -0.23]];
    for (const [yaw, [[left, near], [right, far], turned]] of [[0.6, [[58, 12], [46, 88], null]], [0.8, [[58, 12], [46, 88], null]], [1.1, [[58, 12], [46, 88], null]], [1, ROOM]] as [number, [number[], number[], number[] | null]][]) for (const [u, v] of [[0, 0], [1, 0], [0.5, 0.5], [0, 1], [1, 1]]) {
      const at: V3 = [left + (right - left) * u, 163 - 96 * v, near + (far - near) * u], body = standing(), name = `${at.map(Math.round).join("/")} bei ${yaw}`;
      let look: Look | null = null;
      for (let frame = 1; frame < 50; frame += 1) look = body.update(wish({ time: 1 + frame / 20 }), 1 / 20, 0, { heading: 0, rest: yaw, shape: (now) => painting(now, frame / 20, { at, on: 1 }) });
      const spine = spineOf(look!.pose), [brush, palette] = propsOf(look!, 2.5, "malt"), tip = point(brush.model, [0, 0, BRUSH]), skull = multiply(spine.chest, skullFrame(look!.pose));
      expect(length(sub(tip, direction(turn(0, look!.pose.yaw, 0), at))), name).toBeLessThan(0.01);
      // Die Länge des Pinsels bleibt fast dieselbe, und der Arm behält einen Knick.
      const long = length(direction(brush.model, [0, 0, 1])), bent = armTo([JOINTS.shoulder[0], JOINTS.shoulder[1], JOINTS.shoulder[2]], [look!.pose.rx, look!.pose.ry, look!.pose.rz], 1, look!.elbows![1]), upper = sub(JOINTS.shoulder as V3, bent.joint), lower = sub(bent.end, bent.joint);
      expect(long, name).toBeGreaterThan(0.85); expect(long, name).toBeLessThan(1.2);
      expect((Math.acos(dot(upper, lower) / length(upper) / length(lower)) * 180) / Math.PI, `Ellbogen ${name}`).toBeLessThan(151);
      expect([brush.name, palette.name]).toEqual(["pinsel", "palette"]);
      // Mit dem Kopf bleibt er dem Bild so fern, dass man es sieht.
      if (turned) { const away = direction(turn(0, -look!.pose.yaw, 0), sub(point(skull, [0, 135, -8]), direction(turn(0, look!.pose.yaw, 0), at))); expect(away[0] * turned[0] + away[2] * turned[1], `Abstand ${name}`).toBeGreaterThan(58); }
      // Von uns aus gesehen liegt nichts davon über dem Schirm: Vom Pinsel geradeaus nach hinten trifft man ihn nicht.
      for (let share = -0.5; share <= 0.9; share += 0.1) {
        const from = between(point(brush.model, [0, 0, 0]), tip, share), a = undo(skull, from), b = undo(skull, [from[0], from[1], from[2] - 1]), way = sub(b, a), far = (SCREEN.z - a[2]) / way[2], x = a[0] + way[0] * far, y = a[1] + way[1] * far;
        expect(far > 0 && Math.abs(x) < SCREEN.half[0] && Math.abs(y - SCREEN.y) < SCREEN.half[1], `${name}, Stelle ${share.toFixed(1)}`).toBe(false);
      }
    }
    const pauses: number[] = [];
    for (let time = 0; time < 400; time += 0.05) if (steppedBack(time) > 0 && steppedBack(time - 0.05) === 0) pauses.push(time);
    for (const [index, time] of pauses.slice(1).entries()) { expect(time - pauses[index]).toBeGreaterThan(19.9); expect(time - pauses[index]).toBeLessThan(40.1); }
  });

  /** Zählt, wie oft er einen Fuss hebt. */
  const stepsOf = (body: ReturnType<typeof standing>) => { let steps = 0; const was = [false, false]; return () => { for (const [one, { swing }] of body.feet.entries()) { const up = Boolean(swing && swing.t > 0); if (up && !was[one]) steps += 1; was[one] = up; } return steps; }; };

  it("hält die Hand ruhig, wenn er beim Malen einen Schritt zur Seite macht, und greift nie in den Pulli", () => {
    const body = standing(), { wrong, see } = jolts("malen mit Schritt", CALM); let steps = 0, stood = true;
    for (let frame = 0; frame < 900; frame += 1) {
      // Die Stelle wandert weit nach aussen, hinauf und hinunter: Dafür muss er nachrücken.
      const time = 20 + frame / 60, across = ease(frame, 240, 300) - ease(frame, 560, 620), at: V3 = [52 + 34 * across, 96 + 34 * Math.sin(frame / 90), 30 + 24 * across], look = body.update(wish({ time, since: frame / 60 }), 1 / 60, 0, { heading: 0, rest: 0, what: "malt", shape: (now) => painting(now, time, { at, on: 1, side: 1 }) });
      if (frame > 60) see(look);
      const now = body.feet.every(({ swing }) => !swing); if (!now && stood) steps += 1; stood = now;
      const { sleeve } = armOf(look, 1, trunkOf(look.pose)), [x, y, z] = trunkOf(look.pose).back(sleeve[sleeve.length - 1]), [wide, deep] = torsoHalf(y); if (frame > 60) expect((Math.abs(x) / wide) ** 2.4 + (Math.abs(z) / deep) ** 2.4).toBeGreaterThan(1);
    }
    expect(steps).toBeGreaterThan(0); expect(wrong).toEqual([]);
  });
  it("malt mit festen Füssen: über die ganze Leinwand höchstens zwei Schritte in der Minute", () => {
    const body = standing(), steps = stepsOf(body), marks: number[] = [], chance = (n: number) => 0.05 + 0.9 * (Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1);
    // Alle drei Sekunden ein Strich von irgendwo nach irgendwo, dazwischen holt er Farbe.
    for (let frame = 1, painted = 0; frame <= 125 * 60; frame += 1) {
      const time = frame / 60; if (steppedBack(time) === 0) painted += 1 / 60;
      const slot = Math.floor(painted / 3), since = painted % 3, way = ease(since, 0.9, 3), u = between([chance(slot), chance(slot + 0.3), 0], [chance(slot + 1), chance(slot + 1.3), 0], way), down = ease(since, 0, 0.2) * (1 - ease(since, 0.7, 0.9));
      body.update(wish({ time, since: time }), 1 / 60, 0, { heading: 0, rest: 1, what: "malt", shape: (now) => painting(now, time, { at: [68 - 18.5 * u[0] - 7 * (1 - down), 163 - 96 * u[1], 9 + 79 * u[0]], on: down, dips: slot % 3 ? 0 : Math.sin(Math.PI * ease(since, 0.9, 2.9)) ** 2 }) });
      while (marks.length < steps()) marks.push(time);
    }
    for (let from = 3; from < 65; from += 1) expect(marks.filter((time) => time >= from && time < from + 60).length, `${from} bis ${from + 60} s`).toBeLessThanOrEqual(2);
  });

  it("dreht sich auf der Stelle mit zwei bis vier Schritten, und erst schaut er, dann kommt der Kopf, die Brust, das Becken", () => {
    for (const [to, fewest, most] of [[0.8, 2, 2], [1.57, 2, 3], [3, 3, 4]]) {
      const body = standing(), steps = stepsOf(body), began: (number | null)[] = [null, null, null, null], first: number[] = [];
      for (let frame = 0; frame < 180; frame += 1) {
        const { pose } = body.update(wish({ time: 3 + frame / 60 }), 1 / 60, 0, { heading: 0, rest: to, what: "steht" }), now = [pose.eyeX / 20, pose.yaw + pose.turn, pose.yaw + pose.twist + pose.twistTop, pose.yaw];
        now.forEach((angle, part) => { first[part] ??= angle; if (Math.abs(angle - first[part]) > 0.06) began[part] ??= frame; });
        steps();
      }
      expect(steps(), `${to}`).toBeGreaterThanOrEqual(fewest); expect(steps(), `${to}`).toBeLessThanOrEqual(most);
      expect([...began].sort((a, b) => a! - b!), `${to}`).toEqual(began);
    }
  });

  it("greift aus der Brust heraus: Sie geht voraus, die Hand kommt nach und geht in einem Bogen", () => {
    const body = standing(), hands: V3[] = [], chest: number[] = [];
    for (let frame = 0; frame < 110; frame += 1) {
      const look = body.update(wish({ time: 3 + frame / 60 }), 1 / 60, 0, { heading: 0, rest: 0, what: frame < 10 ? "steht" : "greift", shape: (now) => { if (frame >= 10) reaching(now, 1, [42, 118, 40], 1); } }), { sleeve } = armOf(look, 1, spineOf(look.pose));
      hands.push(sleeve[sleeve.length - 1]); chest.push(look.pose.twist + look.pose.twistTop);
    }
    const way = sub(hands[109], hands[9]), full = length(way), gone = hands.map((at) => dot(sub(at, hands[9]), way) / full / full), at = (list: number[], share: number) => list.findIndex((value, frame) => frame > 9 && Math.abs(value - list[9]) > share * Math.abs(list[109] - list[9]));
    expect(at(chest, 0.1)).toBeLessThan(at(gone, 0.1));
    expect(Math.min(...gone.slice(10)) * full).toBeLessThan(-0.5);
    expect(Math.max(...hands.map((one, frame) => length(sub(sub(one, hands[9]), times(way, gone[frame])))))).toBeGreaterThan(3);
    // Und er ist nach einer halben Sekunde fast dort.
    expect(at(gone, 0.9)).toBeLessThan(46);
  });

  it("verlagert im Stehen alle paar Sekunden das Gewicht, nie im Takt, und die Füsse bleiben dabei stehen", () => {
    const body = standing(), steps = stepsOf(body), changes: number[] = []; let leg = 0;
    for (let frame = 1; frame <= 90 * 60; frame += 1) {
      const { pose } = body.update(wish({ time: frame / 60, since: frame / 60 }), 1 / 60), now = pose.hipX > 2.5 ? 1 : pose.hipX < -2.5 ? -1 : leg;
      if (now !== leg) { leg = now; changes.push(frame / 60); }
      steps();
    }
    const pauses = changes.slice(1).map((time, index) => time - changes[index]);
    expect(changes.length).toBeGreaterThan(9); expect(Math.min(...pauses)).toBeGreaterThan(2); expect(Math.max(...pauses) - Math.min(...pauses)).toBeGreaterThan(2);
    expect(steps()).toBeLessThanOrEqual(2);
  });

  it("kippt die Kanne erst, wenn die Tülle über der Erde ist", () => {
    const at: V3 = [25, 58, 91];
    let tipped = 0;
    dwell("giessen", (look, time) => {
      const [{ name, model }] = propsOf(look, time, "giesst"), [x, y, z] = sub(point(model, SPOUT), direction(turn(0, look.pose.yaw, 0), at)), steep = -direction(model, [0, 0, 1])[1];
      expect(name).toBe("kanne");
      if (steep > 0.1) { tipped += 1; expect(Math.hypot(x, z), time.toFixed(2)).toBeLessThan(6); expect(y).toBeGreaterThan(2); expect(y).toBeLessThan(14); }
    }, 0.6, 5);
    expect(tipped).toBeGreaterThan(120);
  });

  it("bekommt zu fassen, wonach es greift", () => {
    for (const [side, at] of [[1, [60, 80, 30]], [1, [28, 84, 50]], [-1, [-42, 62, 42]]] as [1 | -1, V3][]) {
      const body = standing();
      let look: Look | null = null;
      for (let frame = 1; frame < 50; frame += 1) look = body.update(wish({ time: 1 + frame / 20 }), 1 / 20, 0, { heading: 0, rest: 0, shape: (now) => reaching(now, side, at, Math.min(1, frame / 16)) });
      expect(length(sub(point(armOf(look!, side, trunkOf(look!.pose)).hand, HOLD), at)), at.join()).toBeLessThan(4);
    }
  });
});
