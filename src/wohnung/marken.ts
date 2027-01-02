import { clamp, type V3 } from "@/figur3d/mathe";
import { BEYOND, thingsIn, type Thing } from "@/wohnung/dinge";
import { drawSign, HIGH, WIDE, type SignName } from "@/wohnung/markenzeichen";
import type { P2 } from "@/wohnung/pinsel";
import type { SpotName } from "@/wohnung/tagesablauf";
import type { RoomName } from "@/wohnung/vertrag";
import type { BoardName } from "@/wohnung/worte";

/**
 * Die Zeichen an den Dingen: Was man antippen kann, trägt ein kleines Bild von
 * dem, was dann geschieht. Mit Pfeil geht etwas für dich auf, ohne Pfeil tut
 * Damon es selbst, oder es ist ein Schalter. Sie zeigen sich, wenn man ins
 * Zimmer kommt, danach bleiben nur die mit Pfeil klein stehen; die anderen
 * kommen, wenn die Maus in der Nähe ist oder man ins Leere tippt.
 *
 * Ein Zeichen hängt an seinem Ding aus `THINGS` und wandert mit, wenn sich das
 * Bild bewegt. Ist Damons Gesicht, ein Zettel oder eine Antwort im Weg, weicht
 * es aus; geht das nicht, ist es so lange weg. Getroffen werden sie über die
 * Leinwand (`at`), damit man auch von einem Zeichen aus wischen kann. Die Knöpfe
 * selbst sind für Tastatur und Vorlesen da.
 */
export type Mark = { sign: SignName; /** Was geschieht. */ word: string; /** Mit Pfeil. */ opens: boolean; /** Wo am Ding: -1 links bis 1 rechts, 0 unten bis 1 oben. */ at: P2 };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const arrow = (sign: SignName, word: string, at: P2): Mark => ({ sign, word, opens: true, at }), plain = (sign: SignName, word: string, at: P2): Mark => ({ sign, word, opens: false, at });
const AT_BOARD: Record<BoardName, Mark> = {
  liste: arrow("liste", "Einkaufsliste", [1, 0.05]), fach: arrow("kuehlschrank", "Kühlschrank", [0.2, 0.27]), monatK: arrow("kalender", "Kalender", [0.95, 1]),
  woche: arrow("woche", "Deine Arbeit", [1.05, -0.17]), /* Unter dem Schirm: Darauf steht links die Zahl und rechts das Feld. */ schirm: arrow("flamme", "Deine Serie", [-0.75, -0.26]),
};
const AT_SPOT: Partial<Record<SpotName, Mark>> = {
  tisch: plain("tasse", "Kaffee trinken", [0, 0.55]), herd: plain("topf", "Kochen", [0.35, 1.7]), sessel: plain("buch", "Lesen", [0, 0.31]), zeitung: arrow("zeitung", "Zeitung lesen", [-0.15, 0.45]), fenster: plain("fenster", "Rausschauen", [-0.33, 0.53]),
  kaffee: plain("tasse", "Kaffee trinken", [0, -0.43]), regal: plain("regal", "Mal was Neues", [0.62, 0.16]), matte: plain("hantel", "Trainieren", [0, 0.23]), /* Vor der Bank, nicht vor dem Bild. */ sack: plain("pad", "Konsole spielen", [0, -0.08]), fernseher: plain("pad", "Fußball spielen", [-0.1, 0.95]), platz: plain("monitor", "Am PC spielen", [0, 0.9]),
};
/** Ein Gespräch: Im Büro geht es ums Programmieren. */
const TALKS: Partial<Record<RoomName, Mark>> = { arbeit: arrow("code", "Programmieren", [0.62, 0.42]) };
const LAMP = plain("birne", "Licht", [0, 0.55]), PLANT = plain("kanne", "Gießen", [0.1, 0.66]), EASEL = plain("pinsel", "Malen", [0, 0.18]), SHOP = arrow("wagen", "Einkaufen gehen", [0, 1.3]), DOORWAY = arrow("wagen", "Zum Laden", [0, 0.75]), POST = arrow("fach", "Alle Fächer", [0.72, 0.62]), WORK = arrow("code", "Zum Schirm", [-0.98, 0.1]), MEALS = arrow("essensplan", "Essensplan", [0.92, 1.2]), MATCHES = arrow("ball", "Bundesliga", [0.7, 0.2]);

export function markOf(room: string, { deed, room: beyond }: Thing): Mark | null {
  // Durch die Haustür geht es auch zum Laden. Ihr Zeichen hängt dort, wo sie ist.
  if (beyond) return "shop" in deed ? DOORWAY : null;
  if ("board" in deed) return AT_BOARD[deed.board]; if ("spot" in deed) return AT_SPOT[deed.spot] ?? null; if ("talk" in deed) return TALKS[room as RoomName] ?? null;
  return "lamp" in deed ? LAMP : "plant" in deed ? PLANT : "shop" in deed ? SHOP : "post" in deed ? POST : "work" in deed ? WORK : "meals" in deed ? MEALS : "football" in deed ? MATCHES : EASEL;
}
/** Die Zeichen eines Zimmers, die mit Pfeil zuerst: Sie bekommen den besten Platz. Führen zwei Dinge zu derselben Sache, trägt das spätere das Zeichen für beide. */
export function marksIn(room: string): readonly { thing: Thing; mark: Mark }[] {
  const found = new Map<Mark, Thing>(); for (const thing of thingsIn(room)) { const mark = markOf(room, thing); if (mark) found.set(mark, thing); }
  return [...found].map(([mark, thing]) => ({ thing, mark })).sort((a, b) => Number(b.mark.opens) - Number(a.mark.opens));
}
/** Der Punkt am Ding, auf dem das Zeichen sitzt. */
export const pointOn = ({ l, r, b, t, z }: Thing, { at: [u, v] }: Mark): V3 => [mix(l, r, (u + 1) / 2), mix(b, t, v), z];
/** Ist Damon gerade genau dabei? Dann braucht es kein Zeichen dafür, ausser es geht auch für dich etwas auf. */
export const isDoing = ({ deed }: Thing, spot: SpotName) => spot === ("spot" in deed ? deed.spot : "plant" in deed ? "pflanze" : "easel" in deed ? "staffelei" : null);

/** `leise`: klein, aber zu finden. `zeigt`: gross, in Bewegung und mit Wort. */
export type Look = "weg" | "leise" | "da" | "zeigt";
/** So lange zeigen sich alle, wenn man hereinkommt, in Sekunden. */
export const SHOWN = 5.5;
type Moment = { /** Ist dort Platz? */ free: boolean; pointed: boolean; doing: boolean; /** Seit so vielen Sekunden zeigen sie sich. */ since: number; /** So weit ist die Maus weg, in Pixeln. */ mouse: number };
export function lookOf({ opens }: Mark, { free, pointed, doing, since, mouse }: Moment): Look {
  if (!free) return "weg";
  if (pointed) return "zeigt";
  if (doing && !opens) return "weg";
  return since < SHOWN || mouse < 150 ? "da" : opens ? "leise" : "weg";
}

export type Box = { l: number; r: number; t: number; b: number; /** Liegt nur kurz davor, wie die Blase: Dann weicht nichts aus, es ist so lange weg. */ brief?: boolean };
const clear = ([x, y]: P2, [w, h]: P2, blocks: readonly Box[], more = 0) => !blocks.some(({ l, r, t, b }) => x + w + more > l && x - w - more < r && y + h + more > t && y - h - more < b);
const far = ([a, b]: P2, [x, y]: P2) => Math.hypot(x - a, y - b);
const GAP = 6;
/**
 * Wie weit ein Zeichen von seinem Platz wegrückt, damit nichts verdeckt ist:
 * gar nicht, oder auf dem kürzesten Weg neben das, was im Weg steht. `null`
 * heisst, es ist kein Platz. Wo es schon steht (`kept`), bleibt es, solange
 * dort frei ist und es nicht viel näher ginge: Sonst zittert es.
 */
export function evade(home: P2, half: P2, all: readonly Box[], { l, r, t, b }: Box, kept: P2 | null = null): P2 | null {
  const blocks = all.filter(({ brief }) => !brief), [w, h] = half, reach = 2.4 * w + 40, fit = ([x, y]: P2): P2 => [clamp(x, l + w, r - w), clamp(y, t + h, b - h)], start = fit(home);
  const beside = blocks.filter((block) => !clear(start, half, [block])).flatMap((block): P2[] => [[block.l - w - GAP, start[1]], [block.r + w + GAP, start[1]], [start[0], block.t - h - GAP], [start[0], block.b + h + GAP]]);
  const best = [start, ...beside].filter((at) => far(at, fit(at)) < 0.5 && far(at, home) <= reach && clear(at, half, blocks, GAP - 1)).sort((a, b) => far(a, home) - far(b, home))[0];
  const stays = kept && fit([home[0] + kept[0], home[1] + kept[1]]), good = stays && far(stays, home) <= reach && clear(stays, half, blocks) && (!best || far(stays, home) < far(best, home) + 14) ? stays : best;
  return good && clear(good, half, all) ? [good[0] - home[0], good[1] - home[1]] : null;
}
const inside = ({ l, r, t, b }: Box, { x, y }: { x: number; y: number }) => x > l && x < r && y > t && y < b;
/** Das Wort steht unter dem Zeichen, rückt zur Seite oder nach oben, und bleibt weg, wenn es etwas verdeckt. */
export function wordAt([x, y]: P2, [, h]: P2, [w, tall]: P2, blocks: readonly Box[], { l, r }: Box): { shift: number; above: boolean } | null {
  const fit = (at: number) => clamp(at, l + w, r - w);
  for (const above of [false, true]) {
    const level = above ? y - h - tall / 2 : y + h + tall / 2, free = (at: number) => clear([at, level], [w, tall / 2], blocks);
    const best = [x, ...blocks.flatMap((block) => [block.l - w - 1, block.r + w + 1])].map(fit).filter((at) => Math.abs(at - x) <= w && free(at)).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0];
    if (best !== undefined) return { shift: best - x, above };
  }
  return null;
}

type Host = {
  /** Vom Zimmer aufs Bild, in Pixeln. Ohne Angabe ist es das, in dem wir sind. */ project: (at: V3, room?: string) => { x: number; y: number; depth: number };
  /** Was nicht verdeckt werden darf. */ blocks: () => readonly Box[];
  /** Geht das gerade? Sonst fehlt das Zeichen, das Ding bleibt. */ offers: (thing: Thing) => boolean;
  spot: () => SpotName; burns: () => boolean; calm: () => boolean;
  /** Mit der Tastatur gedrückt. */ press: (thing: Thing) => void;
};
export type Marks = {
  /** Ein anderes Zimmer: andere Zeichen. */ enter: (room: RoomName) => void;
  /** Alle zeigen sich noch einmal. */ wake: () => void;
  /** Welches Ding gehört zu dem Zeichen unter diesem Punkt? */ at: (x: number, y: number) => Thing | null;
  /** Die Maus zeigt auf dieses Ding. */ point: (thing: Thing | null) => void;
  /** Angetippt: Das Zeichen macht seine Bewegung, dann geschieht es. */ tap: (thing: Thing, act: () => void) => void;
  place: (dt: number, view: { /** Sieht man sie gerade? */ open: boolean; wide: boolean; frame: Box; mouse: P2 | null }) => void;
  stop: () => void;
};
/** Mit Pfeil gehen die Zeichen dem, was aufgeht, ein kleines Stück voraus: so viele Millisekunden. */
const LEAD = 100, TAPPED = 620, STIR = 1500;
/** Ab und zu rührt sich eines, immer nur eines, und nach dem dritten ist Ruhe. */
const STIRS = [1.4, 10, 22];
type One = { thing: Thing; mark: Mark; tag: HTMLButtonElement; word: HTMLElement; /** Halbe Breite des Wortes. */ long: number; /** Wohin es ausweicht, und wo es auf dem Weg dorthin ist. */ to: P2 | null; off: P2; at: P2; look: Look; tapped: boolean };

/** `before` liegt darüber: Feld, Blase und Antworten gehen immer vor. */
export function createMarks(before: HTMLElement, { project, blocks, offers, spot, burns, calm, press }: Host): Marks {
  const layer = document.createElement("div"); layer.className = "wo-marken"; before.before(layer);
  let room: RoomName = "heute", list: One[] = [], pointed: Mark | null = null, focused: One | null = null, back: One | null = null, since = 0, checked = 1, stirred = 0, turn = 0, unit = 1, grown = 1, shut = false, due: { mark: Mark; act: () => void; timer: ReturnType<typeof setTimeout> } | null = null;
  const half = ({ mark }: One): P2 => [((mark.opens ? WIDE.arrow : WIDE.plain) / 2) * unit * grown, (HIGH / 2) * unit * grown];
  /** Geschieht jetzt, auch wenn die Bewegung noch läuft. */
  function fires() { if (!due) return; clearTimeout(due.timer); const { act } = due; due = null; act(); }
  function build({ thing, mark }: { thing: Thing; mark: Mark }): One {
    const tag = document.createElement("button"), body = document.createElement("span"), word = document.createElement("span"); tag.type = "button"; tag.className = `wo-marke weg${mark.opens ? " wo-auf-geht" : ""}`; tag.setAttribute("aria-label", mark.word === thing.word ? mark.word : `${mark.word} (${thing.word})`);
    body.className = "wo-koerper"; body.innerHTML = drawSign(mark.sign, mark.opens); word.className = "wo-marke-wort"; word.textContent = mark.word; tag.append(body, word); layer.append(tag);
    const one: One = { thing, mark, tag, word, long: 0, to: null, off: [0, 0], at: [-99, -99], look: "weg", tapped: false };
    tag.addEventListener("click", () => press(thing)); tag.addEventListener("focus", () => { focused = one; checked = 1; }); tag.addEventListener("blur", () => { if (focused === one) focused = null; checked = 1; });
    return one;
  }
  /** Was sich nicht mit jedem Bild ändert: wer Platz hat, und wer sich zeigt. */
  function check(frame: Box, mouse: P2 | null) {
    const fixed = blocks(), taken: Box[] = [...fixed], burning = burns();
    for (const one of list) {
      const { x, y, depth } = project(pointOn(one.thing, one.mark), one.thing.room), home: P2 = [x, y], size = half(one), there = !one.thing.next || inside(frame, project(pointOn(one.thing, { ...one.mark, at: [0, 0.5] }))), to = depth > 0.1 && there && offers(one.thing) ? evade(home, size, taken, frame, one.to) : null;
      if (to && !one.to) one.off = to; one.to = to;
      if (to) { const [w, h] = size.map((value) => value * 0.8); taken.push({ l: x + to[0] - w, r: x + to[0] + w, t: y + to[1] - h, b: y + to[1] + h }); }
      const look = lookOf(one.mark, { free: !!to, pointed: one.mark === pointed || one === focused, doing: isDoing(one.thing, spot()), since, mouse: mouse ? far(mouse, [x, y]) : Infinity });
      if (look !== one.look) { one.tag.classList.remove("weg", "leise", "da", "zeigt", "regt"); one.tag.classList.add(look); one.look = look; }
      if (one.mark === LAMP && one.tag.getAttribute("aria-pressed") !== String(burning)) one.tag.setAttribute("aria-pressed", String(burning));
      if (to && (look === "zeigt" || one.tapped)) {
        one.long ||= one.word.offsetWidth / 2 + 3; const line = wordAt([x + to[0], y + to[1]], size, [one.long, 30], fixed, frame);
        one.word.classList.toggle("wo-stumm", !line); if (line) { one.word.classList.toggle("wo-drueber", line.above); one.word.style.setProperty("--schub", `${line.shift.toFixed(0)}px`); }
      }
    }
  }
  function stir() {
    const up = list.filter(({ look }) => look === "da" || look === "leise"); if (calm() || pointed || focused || up.length === 0) return;
    const { tag } = up[(turn += 1) % up.length]; tag.classList.add("regt"); setTimeout(() => tag.classList.remove("regt"), STIR);
  }
  return {
    enter(next) { if (due) clearTimeout(due.timer); due = null; if (next === room && list.length > 0) return; room = next; pointed = focused = null; layer.replaceChildren(); layer.dataset.zimmer = room; list = [...marksIn(room), ...BEYOND.flatMap((thing) => { const mark = markOf(room, thing); return mark ? [{ thing, mark }] : []; })].map(build); since = stirred = 0; checked = 1; },
    wake() { since = stirred = 0; checked = 1; },
    at(x, y) { const hit = list.filter((one) => { const [w, h] = half(one); return one.look !== "weg" && Math.abs(x - one.at[0]) <= Math.max(22, w * 0.8) && Math.abs(y - one.at[1]) <= Math.max(22, h * 0.8); }).sort((a, b) => far(a.at, [x, y]) - far(b.at, [x, y]))[0]; return hit?.thing ?? null; },
    point(thing) { const mark = thing && markOf(room, thing); if (mark === pointed) return; pointed = mark; checked = 1; },
    tap(thing, act) {
      const mark = markOf(room, thing), one = list.find((each) => each.mark === mark);
      if (due) { const again = due.mark === mark; fires(); if (again) return; }
      if (one?.to && !calm()) { const { tag } = one; one.tapped = true; checked = 1; tag.classList.remove("los", "regt"); void tag.offsetWidth; tag.classList.add("los"); setTimeout(() => { one.tapped = false; tag.classList.remove("los"); }, TAPPED); }
      if (!mark?.opens || calm()) return act();
      due = { mark, act, timer: setTimeout(fires, LEAD) };
    },
    place(dt, { open, wide, frame, mouse }) {
      if (shut === open) {
        // Wer mit der Tastatur da war, ist danach wieder dort.
        shut = !open; if (shut) back = focused; layer.classList.toggle("zu", shut); layer.inert = shut;
        if (open) { checked = 1; if (back && list.includes(back)) back.tag.focus({ preventScroll: true }); back = null; }
      }
      if (shut && !list.some(({ tapped }) => tapped)) return;
      const size = wide ? clamp((1.72 * frame.r) / 1600, 1.42, 2.1) : 1.16; if (size !== unit) { unit = size; grown = wide ? 1.25 : 1.35; layer.style.setProperty("--u", `${unit.toFixed(2)}px`); layer.style.setProperty("--gross", String(grown)); for (const one of list) one.long = 0; }
      since += dt; checked += dt; if (checked > 0.2) { checked = 0; check(frame, mouse); }
      if (stirred < STIRS.length && since > STIRS[stirred]) { stirred += 1; stir(); }
      const soft = calm() ? 1 : 1 - Math.exp(-dt * 11);
      for (const one of list) {
        if (!one.to) continue;
        const { x, y } = project(pointOn(one.thing, one.mark), one.thing.room); one.off = [mix(one.off[0], one.to[0], soft), mix(one.off[1], one.to[1], soft)];
        const at: P2 = [x + one.off[0], y + one.off[1]]; if (far(at, one.at) < 0.2) continue; one.at = at; one.tag.style.transform = `translate(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px)`;
      }
    },
    stop() { if (due) clearTimeout(due.timer); layer.remove(); },
  };
}
