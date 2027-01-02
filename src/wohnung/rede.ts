import { beatSign, signOf, type Sign } from "@/wohnung/antwortzeichen";
import { rimmed } from "@/wohnung/bilder";
import { picture as foodPicture } from "@/wohnung/essensplan-bilder";
import { brush, drift, type P2 } from "@/wohnung/pinsel";
import { leads, meaningOf, shadeOf } from "@/wohnung/sinn";
import type { Slip } from "@/wohnung/vertrag";
import { pages, readingTime, type Answer, type Story } from "@/wohnung/worte";

/**
 * Damons Sprechblase: mit dem Pinsel gezogen, der Zipfel zeigt auf seinen Mund
 * und wandert mit, wenn er geht. Die Worte kommen eins nach dem anderen. Was
 * zu lang ist, kommt in mehreren Blasen; ein Tipp auf die Blase blättert
 * weiter. Antworten liegen unten als Zettel, oder, wenn es nur ein Nachsatz
 * ist („Rückgängig“), gleich in der Blase. Dann bleibt sie stehen, auch wenn
 * er weitergeht: Einen Knopf, der läuft, trifft niemand.
 *
 * Jede Antwort trägt ihr Zeichen und ihre Farbe (`sinn.ts`, `antwortzeichen.ts`),
 * und die Blase zeigt das Bild der Sache, um die es geht. Wie das aussieht, steht
 * noch zur Wahl: a Zettel mit Reiter, b ein Blatt mit Feldern, c Pinselzüge.
 */
export type Look = "a" | "b" | "c";
const LOOK: Look = "a";
/** Im Entwicklungsmodus wählbar: `/?blase=b`, es bleibt dann gemerkt (`damon.blase`). */
function lookOf(): Look {
  if (process.env.NODE_ENV === "production") return LOOK;
  const wish = new URLSearchParams(location.search).get("blase"); if (wish) localStorage.setItem("damon.blase", wish);
  const kept = localStorage.getItem("damon.blase"); return kept === "a" || kept === "b" || kept === "c" ? kept : LOOK;
}
export type Mouth = { x: number; y: number; /** Oberkante des Kopfs und halbe Kopfbreite, in Pixeln. */ top: number; half: number; /** Wo er steht: Darunter ist auch Platz. */ feet?: number };
export type Room = { width: number; height: number; /** Hier fängt frei an, was oben steht. */ top: number; /** Fest oben in der Mitte, etwa vor einer Tafel. */ fixed: boolean; /** Davor soll sie nicht stehen, etwa vor dem Fernseher mit dem Spiel oder dem Tagesplan an der Wand. */ free?: { l: number; r: number; t: number; b: number } | null };
/** Auf welcher Seite des Kopfs Platz ist, und wo sie dort steht. Er wechselt die Seite nicht ohne Not; `null` heisst, nur darüber ist Platz. */
export function besideOf(mouth: Mouth, [w, h]: P2, { width, free }: Pick<Room, "width" | "free">, side: number): { side: number; x: number; y: number } | null {
  const y = mouth.y - h * 0.72, left = mouth.x - mouth.half - GAP * 2 - w, right = mouth.x + mouth.half + GAP * 2, hides = (x: number) => !!free && x < free.r && x + w > free.l && y < free.b && y + h > free.t;
  const fits = (to: number) => (to > 0 ? right + w < width - 14 && !hides(right) : left > 14 && !hides(left)), to = [side, -side].find(fits);
  return to === undefined ? null : { side: to, x: to > 0 ? right : left, y };
}
const GAP = 16;
/** Steht sie über seinem Kopf vor etwas, das frei bleiben soll, rückt sie unter seine Füsse, sonst ganz darüber. Ist nirgends Platz, bleibt sie, wo sie ist (`null`). */
export function awayOf(mouth: Mouth, [w, h]: P2, [x, y]: P2, { height, top, free }: Pick<Room, "height" | "top" | "free">): number | null {
  if (!free || mouth.feet === undefined || !(x < free.r && x + w > free.l && y < free.b && y + h > free.t)) return null;
  const under = mouth.feet + GAP * 1.6, over = free.t - h - GAP * 0.5; return under + h <= height - GAP * 0.5 && under > free.b ? under : over >= top ? over : null;
}
type Wish = { answers?: readonly Answer[]; /** So lange bleibt es stehen, in Sekunden; 0 heisst: bis jemand antwortet. */ seconds?: number; /** Antworten gleich in der Blase. */ inside?: boolean; /** Eine Meldung: Dann ist der Text nur der Satz unter ihrer Überschrift. */ story?: Story; /** Tippt man auf die Blase, geht es hier weiter. */ onTap?: () => void };
export type Speech = {
  say: (text: string, wish?: Wish) => void;
  /** Er überlegt noch. */ think: () => void;
  /** Der Text wächst, während er spricht. */ grow: (text: string) => void;
  hush: () => void;
  /** Redet er noch, oder steht nur noch da, was er gesagt hat? */ readonly speaking: boolean; readonly open: boolean; readonly waits: boolean;
  /** Zählt jede neue Rede mit. So merkt ein später Satz, dass er zu spät kommt. */ readonly count: number;
  place: (mouth: Mouth | null, room: Room, dt: number) => void;
  /** So hoch stehen die Antworten unten. */ readonly height: number;
  /** Wo die Blase gerade ist, in Pixeln. */ readonly box: { l: number; r: number; t: number; b: number } | null;
};

type Host = { onAnswer: (answer: Answer) => void; calm: () => boolean; /** Worum es bei diesen Antworten geht. */ topic?: (answers: readonly Answer[]) => Slip | "idea" | null; /** Malt das Bild eines Zettels. */ motif?: (slip: Slip) => HTMLCanvasElement };

const SVG = "http://www.w3.org/2000/svg", INK = "#14131c";
const WORD_MS = 62;
const line = (points: readonly P2[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;

/** Der Umriss: ein weiches Viereck, von Hand gezogen, unten rechts satter. */
function body(w: number, h: number, grow: number, seed: number, heavy = 0, edgy = 4.6): P2[] {
  return Array.from({ length: 72 }, (_, n): P2 => {
    const a = (n / 72) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), soft = 2 / edgy, o = (drift(n * 0.16, seed) - 0.5) * 3 + heavy * Math.max(0, 0.62 * c + 0.78 * s);
    return [w / 2 + Math.sign(c) * Math.abs(c) ** soft * (w / 2 + grow) + c * o, h / 2 + Math.sign(s) * Math.abs(s) ** soft * (h / 2 + grow) + s * o];
  });
}
/** Der Zipfel: unten breit, zur Spitze hin gebogen. Er läuft in derselben Richtung herum wie der Umriss, sonst wäre da, wo beide sich überdecken, ein Loch. */
function tail([x, y]: P2, [tx, ty]: P2, half: number, long: number): string {
  const d = Math.hypot(tx - x, ty - y) || 1, [u, v] = [(tx - x) / d, (ty - y) / d], [p, q] = [-v, u], bow = 0.16 * d * Math.sign(u || 1), side = -half, [ex, ey] = [tx + u * long, ty + v * long], mx = x + (tx - x) * 0.5 + p * bow, my = y + (ty - y) * 0.5 + q * bow;
  return `M${x + p * side - u * 14} ${y + q * side - v * 14}L${x + p * side} ${y + q * side}Q${mx + p * side * 0.5} ${my + q * side * 0.5} ${ex} ${ey}Q${mx - p * side * 0.5} ${my - q * side * 0.5} ${x - p * side} ${y - q * side}L${x - p * side - u * 14} ${y - q * side - v * 14}Z`;
}

const make = <T extends keyof HTMLElementTagNameMap>(tag: T, name: string, parent?: HTMLElement) => { const one = document.createElement(tag); one.className = name; parent?.append(one); return one; };

/** Ein Zeichen: eine Fläche, darüber die Tusche. */
function drawing({ fill, ink, number }: Sign, rim = false) {
  const one = document.createElementNS(SVG, "svg"), path = (name: string, d: string) => { const it = document.createElementNS(SVG, "path"); it.setAttribute("class", name); it.setAttribute("d", d); one.append(it); };
  one.setAttribute("viewBox", "0 0 24 24"); one.setAttribute("aria-hidden", "true"); if (rim) path("wo-rand", ink); if (fill) path("wo-flaeche", fill); path("wo-strich", ink);
  if (number) { const text = document.createElementNS(SVG, "text"); text.setAttribute("x", "12"); text.setAttribute("y", "17.5"); text.textContent = number; one.append(text); }
  return one;
}
/** Ein Pinselzug in dieser Farbe, darunter derselbe in Tusche: So bekommt er eine Kontur. */
function paintStroke(sheet: HTMLCanvasElement, color: string, seed: number) {
  const k = Math.min(3, devicePixelRatio || 1) * 1.25, w = sheet.clientWidth, h = sheet.clientHeight, c = sheet.getContext("2d")!;
  sheet.width = w * k; sheet.height = h * k; c.setTransform(k, 0, 0, k, 0, 0);
  const wide = h - 15, y = h / 2 - 1, line = (from: number, to: number, dy: number): P2[] => [[from, y + 1.5 + dy], [(from + to) * 0.5, y - 1 + dy], [to, y + 1 + dy]];
  // Unter der Schrift ist er nass, erst dahinter reisst er auf.
  brush(c, line(4, w - 24, 1.8), { width: wide + 6, color: INK, seed, dry: 0.97 }); brush(c, line(6, w - 22, 0), { width: wide, color, seed: seed + 1, dry: 1 }); brush(c, line(w * 0.3, w - 3, 0), { width: wide, color, seed: seed + 1, dry: 0.86 });
}

export function createSpeech(host: HTMLElement, { onAnswer, calm, topic, motif }: Host): Speech {
  host.dataset.blase = lookOf();
  const bubble = make("div", "wo-blase", host), picture = document.createElementNS(SVG, "svg"), ink = document.createElementNS(SVG, "path"), paper = document.createElementNS(SVG, "path"), band = document.createElementNS(SVG, "path"), matter = document.createElement("span");
  picture.setAttribute("aria-hidden", "true"); ink.setAttribute("class", "wo-tusche"); paper.setAttribute("class", "wo-papier"); band.setAttribute("class", "wo-band"); picture.append(ink, paper, band); bubble.append(picture, matter); matter.className = "wo-motiv"; matter.setAttribute("aria-hidden", "true");
  const source = make("p", "wo-quelle", bubble), words = make("p", "wo-worte", bubble), rest = make("p", "wo-dazu", bubble), inner = make("div", "wo-nachsatz", bubble), below = make("div", "wo-antworten", host), aloud = make("p", "nur-vorlesen", host);
  for (const part of [source, words, rest]) part.setAttribute("aria-hidden", "true"); aloud.setAttribute("role", "status");
  let count = 0, open = false, shown: string[] = [], list: string[] = [], page = 0, wish: Wish = {}, doneAt = 0, timer: ReturnType<typeof setTimeout> | undefined, growing = false;
  let size = { w: 0, h: 0 }, spot: { x: number; y: number } | null = null, side = 1, drawn = "", height = 0;

  function button(answer: Answer, n: number, all: readonly Answer[]) {
    const tag = make("button", "wo-zettel wo-antwort"), meaning = meaningOf(answer, all); tag.type = "button"; tag.style.setProperty("--n", String(n)); tag.dataset.ton = shadeOf(meaning); if (n === 0 && leads(all)) tag.dataset.haupt = "";
    const shown = "picture" in answer ? answer.picture : undefined; if (shown) tag.dataset.bild = shown.kind; make("span", "wo-bild", tag).append(shown ? foodPicture(shown) : drawing(signOf(meaning))); make("span", "wo-wort", tag).textContent = answer.label;
    tag.addEventListener("click", () => { const { parentElement: row } = tag; if (!row || row.classList.contains("wo-gewaehlt")) return; row.classList.add("wo-gewaehlt"); tag.classList.add("gewaehlt"); strokes(row); const mine = count;
      // Ein Verweis geht in einem neuen Fenster auf, die Blase bleibt: Dann kann man wieder wählen.
      const again = () => { if (mine !== count) return; row.classList.remove("wo-gewaehlt"); tag.classList.remove("gewaehlt"); strokes(row); };
      setTimeout(() => { if (mine !== count) return; onAnswer(answer); if ("href" in answer) setTimeout(again, 500); }, calm() ? 0 : 220);
    });
    return tag;
  }
  /** Was von der Grösse der Knöpfe abhängt: die Pinselzüge, und wie viele Felder in eine Reihe passen. */
  function strokes(row: HTMLElement) {
    const tags = [...row.children] as HTMLElement[], { blase } = host.dataset;
    if (blase === "c") tags.forEach((tag, n) => { const sheet = tag.querySelector("canvas") ?? make("canvas", "wo-zug", tag); paintStroke(sheet, tag.classList.contains("gewaehlt") ? INK : getComputedStyle(tag).getPropertyValue("--farbe"), n * 3 + 2); });
    row.style.setProperty("--zahl", String(tags.length));
    // Passt alles in eine Reihe, steht das Zeichen über dem Wort, sonst davor: So bleibt es bei zwei flachen Reihen.
    if (blase === "b") for (const columns of [tags.length > 4 && !host.classList.contains("wo-quer") ? 3 : tags.length, 2, 1]) {
      row.style.setProperty("--spalten", String(columns)); row.classList.toggle("wo-flach", tags.length < 3 || columns < tags.length);
      if (!tags.some((tag) => { const word = tag.lastElementChild as HTMLElement; return word.offsetWidth > tag.clientWidth - 6 || word.scrollWidth > word.clientWidth + 1; })) break;
    }
  }
  /** Was in der Blase ausser den Worten steht: das Bild der Sache, bei einer Meldung ihr Fach, ihre Quelle und der Satz dazu. */
  function shows(text = "") {
    const { story } = wish, about = story ? null : (topic?.(wish.answers ?? []) ?? null), rim = host.dataset.blase === "a", sheet = about && about !== "idea" && motif ? motif(about) : null;
    matter.replaceChildren(...(sheet ? [rim ? rimmed(sheet, 9) : sheet] : story ? [drawing(beatSign(story.sign), rim)] : about === "idea" ? [drawing(signOf({ sense: "idea" }), rim)] : []));
    bubble.classList.toggle("wo-meldung", !!story); source.textContent = story?.from ?? ""; rest.textContent = story ? text : ""; rest.hidden = false;
    bubble.classList.toggle("wo-sache", !!about || !!story); bubble.style.setProperty("--sache", about && about !== "idea" ? about.tone : story ? "#8fd0f5" : "#ffd23f");
    if ((about || story) && host.dataset.blase === "c") { const dab = make("canvas", "wo-zug"); dab.width = 180; dab.height = 132; brush(dab.getContext("2d")!, [[10, 82], [90, 70], [172, 76]], { width: 88, color: bubble.style.getPropertyValue("--sache"), seed: 6, dry: 0.84 }); matter.prepend(dab); }
  }
  /** Der Satz zur Meldung: am Telefon zwei Zeilen, sonst drei. Was nicht hineinpasst, endet an einem Wort. */
  function shorten() {
    const most = host.classList.contains("wo-quer") ? 66 : 44;
    for (let said = rest.textContent ?? ""; said.includes(" ") && rest.offsetHeight > most;) { said = said.replace(/[\s,;:–-]*\S+(\s…)?$/, ""); rest.textContent = `${said} …`; }
  }
  function answers() {
    const all = wish.answers ?? [], last = page >= list.length - 1 && !growing;
    (wish.inside ? inner : below).replaceChildren(...(last ? all.map(button) : [])); (wish.inside ? below : inner).replaceChildren();
    for (const row of [inner, below]) { row.classList.remove("wo-gewaehlt"); strokes(row); }
    height = below.childElementCount ? below.offsetHeight : 0;
  }
  function write(text: string) {
    const next = text.split(/\s+/).filter(Boolean); let same = 0;
    while (same < shown.length && same < next.length && shown[same] === next[same]) same += 1;
    while (words.childElementCount > same) words.lastElementChild!.remove();
    next.slice(same).forEach((word, n) => { const one = make("span", "", words); one.textContent = `${word} `; one.style.animationDelay = `${calm() ? 0 : n * WORD_MS}ms`; });
    shown = next; doneAt = performance.now() + (calm() ? 0 : (next.length - same) * WORD_MS + 250);
    measure();
  }
  function measure() { bubble.style.width = ""; const { offsetWidth, offsetHeight } = bubble; size = { w: offsetWidth, h: offsetHeight }; drawn = ""; }
  function turn(to: number) {
    clearTimeout(timer); page = to; bubble.classList.toggle("geht-weiter", page < list.length - 1 || !!wish.onTap);
    write(list[page]); answers(); shorten(); measure();
    if (growing) return;
    if (page < list.length - 1) timer = setTimeout(() => turn(page + 1), readingTime(list[page]) * 1000);
    else if (wish.seconds) timer = setTimeout(hush, wish.seconds * 1000);
  }
  function start() { clearTimeout(timer); count += 1; if (!open) { spot = null; words.replaceChildren(); shown = []; } open = true; bubble.classList.add("da"); bubble.classList.remove("denkt"); }
  function hush() { clearTimeout(timer); count += 1; open = growing = false; wish = {}; bubble.classList.remove("da", "geht-weiter", "denkt"); inner.replaceChildren(); below.replaceChildren(); height = 0; aloud.textContent = ""; }
  bubble.addEventListener("click", (event) => { if ((event.target as HTMLElement).closest("button")) return; if (page < list.length - 1) turn(page + 1); else if (wish.onTap) wish.onTap(); else if (!growing && !(wish.answers?.length)) hush(); });

  return {
    say(text, next = {}) { start(); growing = false; wish = next; shows(text); const { story } = next; list = story ? [story.head] : pages(text); aloud.textContent = story ? `${story.from}: ${story.head}. ${text}` : text; turn(0); },
    think() { start(); growing = true; wish = {}; shows(); list = ["…"]; aloud.textContent = ""; bubble.classList.add("denkt"); turn(0); },
    grow(text) { if (!open) start(); growing = true; bubble.classList.remove("denkt"); list = pages(text); const last = list.length - 1; if (last !== page) { page = last; words.replaceChildren(); shown = []; } write(list[last]); answers(); },
    hush,
    get speaking() { return open && !bubble.classList.contains("denkt") && performance.now() < doneAt; }, get open() { return open; }, get waits() { return open && below.childElementCount > 0; }, get count() { return count; }, get height() { return height; },
    get box() { return open && spot ? { l: spot.x, r: spot.x + size.w, t: spot.y, b: spot.y + size.h } : null; },
    place(mouth, room, dt) {
      if (!open) return;
      if (size.w === 0) measure();
      const { w, h } = size, gap = GAP; let x: number, y: number, low = 20, tip: P2 | null = null;
      const covers = spot && mouth && mouth.x + mouth.half > spot.x && mouth.x - mouth.half < spot.x + w && mouth.y + mouth.half > spot.y && mouth.top < spot.y + h;
      if (spot && mouth && !room.fixed && !covers && inner.childElementCount) {
        ({ x, y } = spot); low = GAP * 0.5; const above = mouth.top > y + h, under = mouth.feet !== undefined && y > mouth.feet, beside = mouth.x > x + w / 2 ? -1 : 1, [tx, ty]: P2 = above ? [mouth.x, mouth.top - 5] : under ? [mouth.x, mouth.feet! + 5] : [mouth.x + beside * (mouth.half + 5), mouth.y];
        // Ist er schon weit weg, zeigt der Zipfel nur noch in seine Richtung.
        const near: P2 = [Math.min(Math.max(tx, x + 30), x + w - 30), Math.min(Math.max(ty, y + 24), y + h)], far = Math.hypot(tx - near[0], ty - near[1]), share = Math.min(1, (room.free && above && y + h <= room.free.t ? GAP * 0.9 : 64) / (far || 1));
        tip = [near[0] + (tx - near[0]) * share, near[1] + (ty - near[1]) * share];
      } else if (room.fixed || !mouth) {
        x = (room.width - w) / 2; y = room.top;
        if (mouth && mouth.x > -40 && mouth.x < room.width + 40 && mouth.y > y + h) tip = [mouth.x, Math.min(mouth.top - 6, y + h + 40)];
      } else {
        // Neben dem Kopf, wenn dort Platz ist, sonst darüber.
        const beside = besideOf(mouth, [w, h], room, side);
        if (beside) { ({ side, x, y } = beside); tip = [mouth.x + side * (mouth.half + 5), mouth.y]; }
        else {
          x = mouth.x - w * 0.44; y = mouth.top - h - gap * 1.9;
          // Reicht es bis vor sein Gesicht, bleibt bei einer Meldung die Überschrift allein.
          if (y < room.top && rest.textContent && !rest.hidden) { rest.hidden = true; measure(); return; }
          tip = [mouth.x + Math.min(10, mouth.half * 0.3), mouth.top - 5];
          const away = awayOf(mouth, [w, h], [Math.min(Math.max(x, 14), Math.max(14, room.width - w - 14)), Math.max(y, room.top)], room); if (away !== null) { y = away; low = GAP * 0.5; tip = y > mouth.y ? [mouth.x, mouth.feet! + 5] : [mouth.x, y + h + GAP * 0.9]; } }
      }
      x = Math.min(Math.max(x, 14), Math.max(14, room.width - w - 14)); y = Math.min(Math.max(y, room.top), Math.max(room.top, room.height - h - low));
      const soft = spot && !calm() ? 1 - Math.exp(-dt * 16) : 1; spot = spot ? { x: spot.x + (x - spot.x) * soft, y: spot.y + (y - spot.y) * soft } : { x, y };
      bubble.style.transform = `translate(${spot.x.toFixed(1)}px,${spot.y.toFixed(1)}px)`;
      // Der Zipfel setzt am Rand an, der dem Mund am nächsten ist.
      const to: P2 | null = tip && [Math.round((tip[0] - spot.x) / 2) * 2, Math.round((tip[1] - spot.y) / 2) * 2], key = `${w} ${h} ${to}`;
      if (key === drawn) return; drawn = key;
      const outside = to && (to[0] < -6 || to[0] > w + 6 || to[1] < -6 || to[1] > h + 6), root: P2 | null = outside ? (to[1] > h ? [Math.min(Math.max(to[0], 30), w - 30), h - 1] : to[1] < -6 && to[0] > 0 && to[0] < w ? [Math.min(Math.max(to[0], 30), w - 30), 1] : to[0] > w ? [w - 1, Math.min(Math.max(to[1], 24), h - 20)] : [1, Math.min(Math.max(to[1], 24), h - 20)]) : null;
      picture.setAttribute("width", String(w)); picture.setAttribute("height", String(h));
      const edgy = host.dataset.blase === "b" ? 9 : 4.6;
      band.setAttribute("d", edgy > 5 && matter.childElementCount ? line(body(w, h, -0.4, 7, 0, edgy).map(([x, y]): P2 => [Math.min(x, 50 + y * 0.03), y])) : "");
      ink.setAttribute("d", line(body(w, h, 3.2, 3, 2.6, edgy)) + (root ? tail(root, to!, 12.5, 7) : "")); paper.setAttribute("d", line(body(w, h, -0.4, 7, 0, edgy)) + (root ? tail(root, to!, 8, -5) : ""));
    },
  };
}
