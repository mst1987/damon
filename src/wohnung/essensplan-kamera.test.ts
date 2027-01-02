import { describe, expect, it } from "vitest";
import type { V3 } from "@/figur3d/mathe";
import { planCamera, STRIP } from "@/wohnung/essensplan-kamera";
import type { Camera } from "@/wohnung/welt";

const WIDE = { wide: true, aspect: 1.92 }, TALL = { wide: false, aspect: 390 / 844 }, him: V3 = [1.2, 0, -1], head = 2.02;
/** Wo ein Punkt im Bild steht, von links und von oben gezählt. */
function seen({ eye, yaw, pitch, fov }: Camera, [x, y, z]: V3, aspect: number) {
  const tan = Math.tan(fov / 2), dx = x - eye[0], dz = z - eye[2], far = dx * Math.sin(yaw) - dz * Math.cos(yaw), side = dx * Math.cos(yaw) + dz * Math.sin(yaw), angle = Math.atan((y - eye[1]) / far) - pitch, depth = Math.hypot(far, y - eye[1]) * Math.cos(angle);
  return { x: 0.5 + side / (2 * depth * tan * aspect), y: 0.5 - Math.tan(angle) / (2 * tan) };
}

describe("Die Kamera über dem Essensplan", () => {
  for (const [name, frame, strip] of [["am breiten Bildschirm", WIDE, STRIP.wide], ["am Telefon", TALL, STRIP.tall]] as const) it(`zeigt seinen Kopf über der Platte, ${name}`, () => {
    const camera = planCamera({ him, head }, frame, false), top = seen(camera, [him[0], head, him[2]], frame.aspect), chin = seen(camera, [him[0], head * 0.5, him[2]], frame.aspect);
    expect(top.x).toBeCloseTo(0.5, 2); expect(top.y).toBeGreaterThan(0.02); expect(chin.y).toBeGreaterThan(strip); expect(chin.y).toBeLessThan(strip + 0.03);
  });
  it("stellt ihn ganz neben den offenen Kühlschrank", () => {
    const camera = planCamera({ him, head }, WIDE, true), top = seen(camera, [him[0], head, him[2]], WIDE.aspect), foot = seen(camera, him, WIDE.aspect);
    expect(top.x).toBeLessThan(0.2); expect(top.x).toBeGreaterThan(0.09); expect(top.y).toBeGreaterThan(0.15); expect(foot.y).toBeLessThan(0.95); expect(Math.abs(camera.eye[0] - him[0])).toBeLessThan(1);
  });
});
