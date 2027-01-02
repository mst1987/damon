import { GLOW, HOT } from "@/components/kopf";
import { ease } from "@/figur3d/mathe";
import type { Face } from "@/figur3d/haltung";

/**
 * Das Gesicht auf dem Schirm, gezeichnet auf eine Folie, die über dem Glas
 * liegt. Die Linien sind dieselben wie in `damon.tsx`, im Raster der Zeichnung.
 */

/** Der Ausschnitt der Zeichnung, den die Folie zeigt. */
export const FILM = { x: 50, y: 44, width: 110, height: 84, scale: 3.4 };
type Pen = CanvasRenderingContext2D;
type Time = { time: number; /** Sekunden in der Nummer. */ since: number; lasts: number; /** Wie weit das Lid zu ist, von 0 bis 1. */ lid: number };

const paths = new Map<string, Path2D>();
const path = (d: string) => paths.get(d) ?? paths.set(d, new Path2D(d)).get(d)!;
const fill = (pen: Pen, d: string, color: string) => { pen.fillStyle = color; pen.fill(path(d)); };
const line = (pen: Pen, d: string, width: number, color: string = GLOW) => { pen.strokeStyle = color; pen.lineWidth = width; pen.stroke(path(d)); };
const egg = (pen: Pen, x: number, y: number, rx: number, ry: number, color: string) => { pen.fillStyle = color; pen.beginPath(); pen.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); pen.fill(); };
/** Zeichnet etwas gestaucht oder gedreht um einen Punkt. */
function around(pen: Pen, x: number, y: number, sx: number, sy: number, draw: () => void, angle = 0) {
  pen.save();
  pen.translate(x, y); pen.rotate(angle); pen.scale(sx, sy); pen.translate(-x, -y);
  draw();
  pen.restore();
}
const box = (pen: Pen, x: number, y: number, w: number, h: number, r: number, color: string) => { pen.fillStyle = color; pen.beginPath(); pen.roundRect(x, y, w, h, r); pen.fill(); };

const RED_MOUTH = "#a8260f", TONGUE = "#ff9d87";

/**
 * Seine Augen: links das `>`, rechts der Cursor. Es sind immer dieselben, was auch
 * geschieht; nur das Lid geht zu. Wie ihm zumute ist, sagen Braue und Mund:
 * `lift` hebt die Braue, `tilt` senkt sie zur Mitte hin.
 */
function eyes(pen: Pen, open: number, lift = 0, tilt = 0) {
  line(pen, "M80.5 73L96 85L80.5 97", 8.4);
  around(pen, 128, 97, 1, open, () => {
    box(pen, 119.5, 67, 17, 30, 4, HOT);
    fill(pen, "M119.5 71Q119.5 67 123.5 67H132.5Q136.5 67 136.5 71V75.5Q128 72.5 119.5 75.5Z", "#c22f13");
    box(pen, 122, 70, 6, 9.2, 2.6, "#fff"); box(pen, 130.6, 89.4, 3.4, 3.9, 1.5, "#fff");
  });
  around(pen, 128, 59, 1, 1, () => line(pen, `M117 ${61 - lift}Q128 ${55 - lift} 139.5 ${60.5 - lift}`, 4.2), -tilt);
}
/** Offener Mund mit Zunge: `wide` und `open` strecken ihn. */
function mouth(pen: Pen, wide: number, open: number) {
  around(pen, 106, 104, wide, open, () => {
    fill(pen, MOUTH, RED_MOUTH); pen.save(); pen.clip(path(MOUTH)); egg(pen, 106, 119, 10, 6, TONGUE); pen.restore();
    line(pen, MOUTH, 2.4);
  });
}
const MOUTH = "M94 103.5H118C120.5 103.5 121 105 120.5 107.5C118.5 116 113 120 106 120S93.5 116 91.5 107.5C91 105 91.5 103.5 94 103.5Z", SMILE = "M95.5 107Q106 114.5 117 106.5";
const blush = (pen: Pen, x: number) => line(pen, `M${x} 106l3.4 -6M${x + 6} 106l3.4 -6M${x + 12} 106l3.4 -6`, 2.6, HOT);

/** Wie offen das Auge ist: alle paar Sekunden kurz zu, manchmal doppelt, und immer wenn er den Kopf schnell dreht. */
const blink = ({ time, lid }: Pick<Time, "time" | "lid">) => { const t = (time % 3.8) / 3.8; return 1 - 0.88 * Math.max(lid, ease(t, 0.455, 0.48) - ease(t, 0.5, 0.525), ease(t, 0.925, 0.945) - ease(t, 0.945, 0.965)); };

const FACES: Record<Face, (pen: Pen, moment: Time) => void> = {
  bereit(pen, moment) { eyes(pen, blink(moment)); line(pen, SMILE, 4.4); },
  redet(pen, moment) {
    const { since } = moment;
    eyes(pen, blink(moment), 1.5);
    // Der Mund geht auf und zu, nie zweimal gleich weit.
    const open = 0.35 + 0.65 * Math.abs(Math.sin(since * 10.5) * Math.cos(since * 3.7));
    mouth(pen, 0.88 + 0.12 * open, open);
  },
  /** Wie `redet`, nur ohne Lächeln: Nicht jede Nachricht ist eine gute. */
  vorlesen(pen, moment) {
    const open = 0.2 + 0.8 * Math.abs(Math.sin(moment.since * 9.5) * Math.cos(moment.since * 3.3)), wide = 8.5 - 1.6 * open, high = 1.6 + 5.4 * open;
    eyes(pen, blink(moment), -1);
    egg(pen, 106, 109.5, wide + 1.6, high + 1.6, "#fff3e2"); egg(pen, 106, 109.5, wide, high, RED_MOUTH);
  },
  arbeitet(pen, moment) { eyes(pen, blink(moment), -2.5, 0.16); line(pen, "M99 109H113", 4.2); },
  erinnert(pen, moment) { eyes(pen, blink(moment), 3); mouth(pen, 1, 0.72 + 0.28 * Math.sin(moment.time * 9)); },
  fertig(pen, moment) { eyes(pen, blink(moment), 3); mouth(pen, 1.25, 1); blush(pen, 57); blush(pen, 137); },
  schlaeft(pen, { time }) {
    line(pen, LIDS, 4.8, "#e3b9c4");
    egg(pen, 105, 107, 5.5, 3.6 + Math.sin((time / 4.4) * Math.PI * 2) * 1.2, "#8f2a1a");
  },
  // Im Halbschlaf geht nur der Cursor auf.
  blinzelt(pen) {
    line(pen, "M78 85Q87 93 96 85", 4.8, "#e3b9c4");
    pen.save(); pen.beginPath(); pen.rect(112, 50, 40, 60); pen.clip(); eyes(pen, 0.5, -1); pen.restore();
    line(pen, "M99 108H111", 4.4);
  },
  gaehnen(pen, moment) {
    const t = moment.since / moment.lasts, wide = Math.min(ease(t, 0, 0.26), 1 - ease(t, 0.72, 0.98));
    eyes(pen, Math.min(blink(moment), 1 - 0.88 * ease(wide, 0.2, 0.8)), 3 * wide);
    around(pen, 108, 109, 0.3 + 0.62 * wide, 0.16 + 0.84 * wide, () => {
      egg(pen, 108, 109, 12, 11, RED_MOUTH); pen.save(); pen.beginPath(); pen.ellipse(108, 109, 12, 11, 0, 0, Math.PI * 2); pen.clip(); egg(pen, 108, 119, 9.5, 5.4, TONGUE); pen.restore();
      pen.strokeStyle = GLOW; pen.lineWidth = 2.4; pen.beginPath(); pen.ellipse(108, 109, 12, 11, 0, 0, Math.PI * 2); pen.stroke();
    });
  },
  kaugummi(pen, moment) {
    const t = moment.since / moment.lasts, chew = Math.sin(moment.time * 8.7), wide = t < 0.3 ? [0.86 + 0.14 * chew, 0.9 - 0.35 * chew] : [0.8, 1];
    eyes(pen, blink(moment), 3 * ease(t, 0.3, 0.8));
    around(pen, 106, 110, wide[0], wide[1], () => { egg(pen, 106, 110, 8, 4.6, RED_MOUTH); pen.strokeStyle = GLOW; pen.lineWidth = 2.6; pen.beginPath(); pen.ellipse(106, 110, 8, 4.6, 0, 0, Math.PI * 2); pen.stroke(); });
  },
  staunt(pen, moment) { eyes(pen, blink(moment), 4.5); egg(pen, 106, 111, 6.8, 7.4, GLOW); egg(pen, 106, 111, 4.4, 5, RED_MOUTH); },
  freut(pen, moment) { eyes(pen, blink(moment), 2); line(pen, "M93 104Q106 117 119 104", 4.8); blush(pen, 57); blush(pen, 137); },
  niesen(pen, moment) {
    // Mit dem Nieser reisst das Bild, und wie bei jedem gehen dabei die Augen zu.
    const t = moment.since / moment.lasts, jolt = t > 0.6 && t < 0.77 ? [-9, 7, -4, 5][Math.floor((t - 0.6) / 0.043) % 4] : 0;
    pen.save(); pen.transform(1, 0, jolt * -0.03, 1, jolt + jolt * 2.5, 0);
    eyes(pen, Math.min(blink(moment), 1 - 0.88 * ease(t, 0.3, 0.5) * (1 - ease(t, 0.72, 0.8))), -1.5, 0.14); line(pen, "M92 109Q99 102.5 106 109T120 109", 4.4);
    pen.restore();
  },
  schwindlig(pen, moment) { eyes(pen, blink(moment), 1 + 2 * Math.sin(moment.time * 5), 0.14 * Math.sin(moment.time * 5)); line(pen, "M89 110Q94.7 104 100.3 110T111.6 110T123 110", 4.4); },
  // Im Ruhezustand fällt ihm langsam das Lid zu.
  schoner(pen, moment) { const t = moment.since / moment.lasts; eyes(pen, Math.min(blink(moment), 1 - 0.88 * ease(t, 0.06, 0.3)), -2 * ease(t, 0.06, 0.3)); line(pen, "M99 108H112", 4.4); },
};
const LIDS = "M78 85Q87 93 96 85M119 85Q128 93 137 85";

/** Diese Gesichter bewegen sich ständig, die anderen zwinkern nur. */
const LIVELY = new Set<Face>(["redet", "vorlesen", "erinnert", "schlaeft", "gaehnen", "kaugummi", "niesen", "schwindlig", "schoner"]);

/** Die Folie. `draw` sagt, ob sich darauf etwas geändert hat; nur dann muss sie neu auf die Scheibe. */
export function createFilm(): { canvas: HTMLCanvasElement; draw: (face: Face, moment: Time, eyeX: number, eyeY: number) => boolean } {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(FILM.width * FILM.scale);
  canvas.height = Math.round(FILM.height * FILM.scale);
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.lineCap = pen.lineJoin = "round";
  let shown = "";
  return {
    canvas,
    draw(face, moment, eyeX, eyeY) {
      const next = `${face} ${eyeX.toFixed(1)} ${eyeY.toFixed(1)} ${LIVELY.has(face) ? Math.floor(moment.time * 30) : blink(moment).toFixed(2)}`;
      if (next === shown) return false;
      shown = next;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, canvas.width, canvas.height);
      pen.setTransform(FILM.scale, 0, 0, FILM.scale, -FILM.x * FILM.scale, -FILM.y * FILM.scale);
      pen.translate(eyeX, eyeY);
      FACES[face](pen, moment);
      return true;
    },
  };
}
