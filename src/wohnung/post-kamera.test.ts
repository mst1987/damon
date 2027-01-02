import { describe, expect, it } from "vitest";

import { POST, SHELF_SIGNS } from "@/wohnung/moebel-post";
import { roomToTalk, seenFrom } from "@/wohnung/post-kamera";

const PHONES = [[390, 844], [360, 667], [412, 915]], DESKS = [[1920, 1000], [1440, 900], [1366, 680]], REST = { plant: 0, open: 0 }, OPEN = { plant: 0, open: 1 };
const frame = ([wide, high]: number[]) => ({ wide: wide > high, aspect: wide / high });

describe("der Platz am Posttisch", () => {
  const [x, y, z] = POST.spots.platz!.at, head = [x, y + 2, z] as const, chin = [x, y + 0.95, z] as const;
  it("zeigt ihn an den Fächern, über dem, was unten liegt", () => {
    for (const size of [...PHONES, ...DESKS]) {
      const top = seenFrom(frame(size), REST, [...head]), low = seenFrom(frame(size), REST, size[1] > 800 ? [x, y, z] : [...chin]), phone = size[0] < size[1];
      expect(top.x, size.join()).toBeGreaterThan(phone ? 0.2 : 0.35); expect(top.x, size.join()).toBeLessThan(phone ? 0.35 : 0.5);
      // Der Ständer ist am Telefon ein Drittel hoch, am PC 212 Pixel.
      expect(low.y * size[1], size.join()).toBeLessThan(phone ? size[1] * 0.67 : size[1] - 212);
    }
  });
  it("lässt sein Gesicht neben und über einem offenen Brief frei", () => {
    for (const size of PHONES) expect(seenFrom(frame(size), OPEN, [...chin]).y, size.join()).toBeLessThan(0.36);
    // Am PC liegt das Blatt rechts.
    for (const size of DESKS) { const sheet = size[0] * 0.967 - Math.min(size[0] * 0.536, 900); expect(seenFrom(frame(size), OPEN, [x + 0.55, y + 1.4, z]).x * size[0], size.join()).toBeLessThan(sheet); }
  });
  it("findet ihn auch bei der Pflanze", () => {
    const [px, , pz] = POST.spots.pflanze!.at;
    for (const size of [...PHONES, ...DESKS]) { const face = seenFrom(frame(size), { plant: 1, open: 0 }, [px, 1.4, pz]); expect(face.x, size.join()).toBeGreaterThan(0.15); expect(face.x, size.join()).toBeLessThan(0.85); expect(face.y, size.join()).toBeLessThan(0.66); }
  });
  it("zeigt die Namen der Fächer, er steht vor keinem, und seine Blase auch nicht", () => {
    for (const size of [...PHONES, ...DESKS]) for (const state of [REST, OPEN]) for (const { text, at: [l, h, d], wide, high } of SHELF_SIGNS) {
      if (text === "Neu") continue;
      const why = `${text} ${size.join()}`, low = seenFrom(frame(size), state, [l / 100, h / 100, d / 100]), horns = seenFrom(frame(size), state, [...head]);
      expect(low.y, why).toBeLessThan(horns.y);
      expect(roomToTalk(frame(size), state).y, why).toBeLessThanOrEqual(seenFrom(frame(size), state, [l / 100, (h + high) / 100, d / 100]).y + 0.004);
      if (size[0] > size[1]) { expect(seenFrom(frame(size), state, [(l - wide / 2) / 100, h / 100, d / 100]).x, why).toBeGreaterThan(0); expect(seenFrom(frame(size), state, [(l + wide / 2) / 100, h / 100, d / 100]).x, why).toBeLessThan(1); }
    }
  });
});
