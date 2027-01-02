import { bendOf, shadeOf } from "@/wohnung/zeitungsseiten";
import { canvasOf, sharpness } from "@/wohnung/seitenbild";

/**
 * Ein Blatt der grossen Zeitung, das umgeschlagen wird. Es besteht aus schmalen
 * Streifen, jeder hängt am vorigen: So biegt es sich, statt wie ein Brett zu
 * klappen. Bewegt werden nur `transform` und `opacity`.
 */
export type Turning = { /** 0: liegt, wo es lag; 1: liegt drüben. */ set: (t: number) => void; remove: () => void };
type Shape = {
  /** Um welche Achse: quer wie ein Buch, oder längs, wie man die untere Hälfte herunterklappt. */
  axis: "quer" | "laengs";
  /** Die Seite, auf der es liegt, bevor es sich bewegt: Der Falz ist links davon (`quer`) oder darüber (`laengs`). */
  left: number; top: number; width: number; height: number; count: number;
  /** Bilder in der Grösse des Blatts (`seitenbild.ts`). */
  front: HTMLCanvasElement; back: HTMLCanvasElement;
};

const div = (name: string, parent?: HTMLElement) => { const one = document.createElement("div"); one.className = name; parent?.append(one); return one; };

/**
 * Jeder Streifen zeigt seinen Ausschnitt von `front` und `back`. Bei `laengs` liegt
 * das Blatt zuerst nach oben geklappt: Dann schaut die Rückseite her, und es fällt
 * nach unten auf.
 */
export function createLeaf(parent: HTMLElement, { axis, left, top, width, height, count, front, back }: Shape): Turning {
  const quer = axis === "quer", long = quer ? width : height, sharp = sharpness(), root = div("gz-blatt", parent), strips: { one: HTMLElement; shades: HTMLElement[] }[] = [];
  // Geschnitten wird auf ganzen Bildpunkten, sonst wird die Schrift weich.
  const edge = (n: number) => Math.round((long * n * sharp) / count) / sharp;
  // Nur zum Ansehen: Die echte Seite liegt darunter.
  root.inert = true; root.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px`;
  let under = root;
  for (let n = 0; n < count; n += 1) {
    // Ein Punkt mehr, damit zwischen den Streifen nichts durchscheint.
    const one = div("gz-streifen", under), from = edge(n), wide = edge(n + 1) - from + (n < count - 1 ? 1 : 0), hangs = n ? from - edge(n - 1) : 0, shades: HTMLElement[] = [];
    one.style.cssText = quer ? `left:${hangs}px;top:0;width:${wide}px;height:${height}px;transform-origin:0 50%` : `top:${hangs}px;left:0;height:${wide}px;width:${width}px;transform-origin:50% 0`;
    for (const [side, page] of [["vorn", front], ["hinten", back]] as const) {
      const face = div(`gz-${side}`, one), shift = side === "vorn" ? from : long - from - wide, [part, c] = quer ? canvasOf(wide, height, sharp) : canvasOf(width, wide, sharp);
      c.drawImage(page, quer ? -Math.round(shift * sharp) : 0, quer ? 0 : -Math.round(shift * sharp)); face.append(part); shades.push(div("gz-dunkler", face));
      if (side === "hinten") face.style.transform = quer ? "rotateY(180deg)" : "rotateX(180deg)";
    }
    strips.push({ one, shades }); under = one;
  }
  return {
    set(t) {
      const angles = bendOf(t, count); let before = 0;
      strips.forEach(({ one, shades }, n) => {
        const turn = angles[n] - before; before = angles[n];
        one.style.transform = quer ? `rotateY(${(-turn).toFixed(3)}deg)` : `rotateX(${turn.toFixed(3)}deg)`;
        const dark = shadeOf(angles[n]).toFixed(3); for (const shade of shades) shade.style.opacity = dark;
      });
    },
    remove() { root.remove(); },
  };
}
