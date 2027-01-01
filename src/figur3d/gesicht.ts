import { GLASS_DARK, GLOW, HOT } from "@/components/kopf";
import { clamp, ease } from "@/figur3d/mathe";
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

function eye(pen: Pen, x: number, open: number) {
  around(pen, x, 88, 1, Math.max(0.1, open), () => {
    egg(pen, x, 82, 14, 18.5, GLOW); egg(pen, x, 83.5, 10.2, 14.5, HOT);
    pen.save(); pen.beginPath(); pen.ellipse(x, 83.5, 10.2, 14.5, 0, 0, Math.PI * 2); pen.clip(); fill(pen, `M${x - 12} 66H${x + 12}V82.5Q${x} 78.5 ${x - 12} 82.5Z`, "#b92c12"); pen.restore();
    egg(pen, x, 83, 5, 8, GLASS_DARK); egg(pen, x - 4, 75.5, 4.6, 5.6, "#fff"); egg(pen, x + 4.6, 90.6, 2.5, 2.5, "#fff");
  });
}
const blush = (pen: Pen, x: number) => line(pen, `M${x} 106l3.4 -6M${x + 6} 106l3.4 -6M${x + 12} 106l3.4 -6`, 2.6, HOT);

const SWIRL = `M0 0${Array.from({ length: 34 }, (_, step) => `L${(Math.cos(step * 0.48) * step * 0.44).toFixed(1)} ${(Math.sin(step * 0.48) * step * 0.44).toFixed(1)}`).join("")}`;
/** Wie offen das Auge ist: alle paar Sekunden kurz zu, manchmal doppelt, und immer wenn er den Kopf schnell dreht. */
const blink = ({ time, lid }: Pick<Time, "time" | "lid">) => { const t = (time % 3.8) / 3.8; return 1 - 0.88 * Math.max(lid, ease(t, 0.455, 0.48) - ease(t, 0.5, 0.525), ease(t, 0.925, 0.945) - ease(t, 0.945, 0.965)); };

const FACES: Record<Face, (pen: Pen, moment: Time) => void> = {
  bereit(pen, moment) {
    line(pen, "M78 71L96 85L78 99", 9.5);
    cursor(pen, blink(moment));
    line(pen, "M96 107Q106 114.5 118.5 106", 4.4); fill(pen, "M109.5 111L113 118L117 107.5Z", "#fff");
  },
  redet(pen, moment) {
    const { since } = moment;
    line(pen, "M78 71L96 85L78 99", 9.5);
    cursor(pen, blink(moment));
    // Der Mund geht auf und zu, nie zweimal gleich weit.
    const open = 0.35 + 0.65 * Math.abs(Math.sin(since * 10.5) * Math.cos(since * 3.7));
    around(pen, 106.5, 105, 0.88 + 0.12 * open, open, () => {
      fill(pen, "M94 103.5H119C121.5 103.5 122 105 121.5 107.5C119.5 116.5 114 121 106.5 121S93.5 116.5 91.5 107.5C91 105 91.5 103.5 94 103.5Z", RED_MOUTH);
      fill(pen, "M97 117Q106.5 109 116 117Q112 121 106.5 121T97 117Z", TONGUE); fill(pen, "M111 104.5H117.5L114.4 111Z", "#fff");
      line(pen, "M94 103.5H119C121.5 103.5 122 105 121.5 107.5C119.5 116.5 114 121 106.5 121S93.5 116.5 91.5 107.5C91 105 91.5 103.5 94 103.5Z", 2.4);
    });
  },
  arbeitet(pen, { time }) {
    line(pen, "M66 65L96 71M144 65L114 71", 4.8);
    pen.save();
    pen.beginPath(); pen.roundRect(66, 76, 33, 24, 6); pen.roundRect(111, 76, 33, 24, 6); pen.clip();
    box(pen, 60, 74, 90, 28, 0, GLOW);
    const up = Math.floor((time / 1.5 * 8) % 8) * 3;
    for (let row = 0; row < 9; row += 1) line(pen, `M71 ${80 + row * 6 - up}h${[14, 21, 9, 18][row % 4]}M116 ${80 + row * 6 - up}h${[20, 10, 17, 13][row % 4]}`, 2.6, row % 3 ? "#e8b493" : HOT);
    const flash = 96 * ease((time % 2.4) / 2.4, 0.3, 0.62);
    fill(pen, `M${60 + flash} 104L${78 + flash} 72H${88 + flash}L${70 + flash} 104Z`, "#fff");
    pen.restore();
    line(pen, "M72 76H93Q99 76 99 82V94Q99 100 93 100H72Q66 100 66 94V82Q66 76 72 76ZM117 76H138Q144 76 144 82V94Q144 100 138 100H117Q111 100 111 94V82Q111 76 117 76ZM99 85Q105 81.5 111 85", 3, "#fff");
    line(pen, "M97 111Q101 107.5 105 111T113 111", 3.8);
  },
  erinnert(pen, { time, lid }) {
    const open = blink({ time: time + 1.3, lid }), call = 0.72 + 0.28 * Math.sin(time * 9);
    eye(pen, 81, open); eye(pen, 129, open);
    line(pen, "M66 60Q78 52 92 57M144 60Q132 52 118 57", 4.8);
    around(pen, 105, 103.5, 1, call, () => {
      fill(pen, "M94.5 103.5H115.5C117.5 103.5 118 105 117.5 107C115.5 116 111.5 120.5 105 120.5S94.5 116 92.5 107C92 105 92.5 103.5 94.5 103.5Z", RED_MOUTH);
      fill(pen, "M97.5 116.5Q105 109.5 112.5 116.5Q109.5 120.5 105 120.5T97.5 116.5Z", TONGUE); fill(pen, "M110 103.5H116.5L113.4 110Z", "#fff");
    });
  },
  fertig(pen) {
    line(pen, "M69 68L88 80L69 92M141 68L122 80L141 92", 8.4);
    fill(pen, "M88 96.5H122C124.5 96.5 125 98 124.5 100.5C122 113.5 115.5 120 105 120S88 113.5 85.5 100.5C85 98 85.5 96.5 88 96.5Z", RED_MOUTH);
    fill(pen, "M92.5 114Q105 103.5 117.5 114Q112.5 120 105 120T92.5 114Z", TONGUE); fill(pen, "M90 96.5H98L94 104.5ZM112 96.5H120L116 104.5Z", "#fff");
    blush(pen, 62); blush(pen, 133);
  },
  schlaeft(pen, { time }) {
    line(pen, "M68 84Q80 95 92 84M118 84Q130 95 142 84", 5, "#e3b9c4");
    line(pen, "M72.5 90L69.5 94.5M80 92.5V97.5M137.5 90L140.5 94.5M130 92.5V97.5", 3, "#e3b9c4");
    egg(pen, 105, 107, 5.5, 3.6 + Math.sin((time / 4.4) * Math.PI * 2) * 1.2, "#8f2a1a");
  },
  blinzelt(pen) {
    line(pen, "M118 84Q130 95 142 84", 5, "#e3b9c4");
    egg(pen, 80, 86, 9, 11, GLOW); egg(pen, 80, 87, 4.6, 4.6, GLASS_DARK);
    line(pen, "M99 107H111", 4.4);
  },
  gaehnen(pen, { since, lasts }) {
    const t = since / lasts, wide = Math.min(ease(t, 0, 0.26), 1 - ease(t, 0.72, 0.98));
    line(pen, "M69 80Q81 89 94 82M141 80Q129 89 116 82", 5);
    around(pen, 105, 104, 0.3 + 0.75 * wide, 0.16 + 0.9 * wide, () => {
      egg(pen, 105, 104, 18, 16, RED_MOUTH);
      fill(pen, "M92 113Q105 103 118 113Q113 120 105 120T92 113Z", TONGUE); fill(pen, "M96 90H104L100 98Z", "#fff");
    });
    const tear = clamp((t - 0.45) / 0.45, 0, 1);
    if (tear > 0 && tear < 1) { pen.globalAlpha = Math.min(1, 5 * (1 - tear)); around(pen, 66, 90 + 20 * tear, 1, 1, () => fill(pen, `M66 ${82 + 20 * tear}C69 ${87 + 20 * tear} 70.5 ${89 + 20 * tear} 70.5 ${91.4 + 20 * tear}A4.5 4.5 0 0 1 61.5 ${91.4 + 20 * tear}C61.5 ${89 + 20 * tear} 63 ${87 + 20 * tear} 66 ${82 + 20 * tear}Z`, "#c9ecff")); pen.globalAlpha = 1; }
  },
  kaugummi(pen, { since, lasts, time }) {
    const t = since / lasts, chew = Math.sin(time * 8.7);
    const wow = t > 0.84 ? 1.1 : 0.82 + 0.1 * ease(t, 0.3, 0.8);
    eye(pen, 81, wow); eye(pen, 129, wow);
    const wide = t < 0.3 ? [0.86 + 0.14 * chew, 0.9 - 0.35 * chew] : [0.8, 1];
    around(pen, 105, 111, wide[0], wide[1], () => { egg(pen, 105, 111, 8, 4.6, RED_MOUTH); pen.strokeStyle = GLOW; pen.lineWidth = 2.6; pen.beginPath(); pen.ellipse(105, 111, 8, 4.6, 0, 0, Math.PI * 2); pen.stroke(); });
  },
  staunt(pen) {
    eye(pen, 81, 1.06); eye(pen, 129, 1.06);
    line(pen, "M68 58.5Q80 50.5 93 55.5M142 58.5Q130 50.5 117 55.5", 4.6);
    egg(pen, 105, 112, 7.2, 7.8, GLOW); egg(pen, 105, 112, 4.8, 5.4, RED_MOUTH);
  },
  eifrig(pen, moment) {
    // Die Brauen zusammen, die Zunge im Mundwinkel.
    line(pen, "M76 72L94 86L76 100", 9.5);
    cursor(pen, 0.9 * blink(moment), false);
    line(pen, "M66 60L92 68M146 60L118 67", 4.8);
    line(pen, "M94 109Q104 112.5 115 108.5", 4.2); fill(pen, "M108 111.5C113 110.5 117.5 108.5 119.5 110.5C121.5 113 119 117 115 117C111.5 117 109 114.5 108 111.5Z", TONGUE);
  },
  freut(pen) {
    line(pen, "M69 86Q81 70 93 86M117 86Q129 70 141 86", 7.4); line(pen, "M93 102Q105 113 117 102", 4.8);
    blush(pen, 59); blush(pen, 136);
  },
  niesen(pen, { since, lasts }) {
    // Mit dem Nieser reisst das Bild.
    const t = since / lasts, jolt = t > 0.6 && t < 0.77 ? [-9, 7, -4, 5][Math.floor((t - 0.6) / 0.043) % 4] : 0;
    pen.save(); pen.transform(1, 0, jolt * -0.03, 1, jolt + jolt * 2.5, 0);
    line(pen, "M69 71L88 82L69 93M141 71L122 82L141 93", 7.8); line(pen, "M91 108Q98 101.5 105 108T119 108", 4.6);
    pen.restore();
  },
  schwindlig(pen, { time }) {
    for (const x of [80, 130]) { pen.save(); pen.translate(x, 83); pen.rotate(time * 5); line(pen, SWIRL, 3.4); pen.restore(); }
    line(pen, "M88 110Q93.7 104 99.3 110T110.6 110T122 110", 4.4);
  },
  schoner(pen, { since }) {
    box(pen, 46, 40, 120, 92, 0, "#150619");
    const back = (value: number) => { const t = value % 2; return t < 1 ? t : 2 - t; };
    const [x, y] = [66 * back(since / 2.3), 43 * back(since / 1.45)], color = ["#ff6a45", "#ffd24d", "#8fe0b0", "#a9c8ff"][Math.floor(since / 1.45) % 4];
    pen.save(); pen.translate(x, y); line(pen, "M60 58L69 65.5L60 73", 5, color); box(pen, 75, 57, 10, 17, 2.4, color); pen.restore();
  },
};

/** Der Cursor aus dem Logo ist Damons offenes Auge. */
function cursor(pen: Pen, open: number, brow = true) {
  around(pen, 129, 99, 1, open, () => {
    box(pen, 119, 64, 20, 36, 4.5, HOT);
    fill(pen, "M119 68.5Q119 64 123.5 64H134.5Q139 64 139 68.5V74Q129 70.5 119 74Z", "#c22f13");
    box(pen, 122, 67.5, 7, 11, 3, "#fff"); box(pen, 132, 91, 4, 4.6, 1.8, "#fff");
  });
  if (brow) line(pen, "M116.5 58.5Q129 51.5 142.5 58", 4.6);
}

/** Diese Gesichter bewegen sich ständig, die anderen zwinkern nur. */
const LIVELY = new Set<Face>(["redet", "arbeitet", "erinnert", "schlaeft", "gaehnen", "kaugummi", "niesen", "schwindlig", "schoner"]);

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
      if (face !== "schoner") pen.translate(eyeX, eyeY);
      FACES[face](pen, moment);
      return true;
    },
  };
}
