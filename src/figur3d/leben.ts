import type { Trick } from "@/components/nummern";
import { rgb } from "@/figur3d/formen";
import { lookAt, Springs, type Moment } from "@/figur3d/haltung";
import { clamp } from "@/figur3d/mathe";
import { createPainter, VIEW, type Painter } from "@/figur3d/zeichnen";
import type { Mood } from "@/lib/plan";

/**
 * Damon gibt es nur einmal: Dieselbe Leinwand wandert von Seite zu Seite. So
 * macht er dort weiter, wo er gerade war, und die Grafikkarte fängt nicht jedes
 * Mal von vorn an. Sieht ihn niemand, steht die Zeit für ihn still.
 */

/** Was er tun soll. Eine neue Runde (`round`) beginnt die Nummer von vorn. */
export type Wish = { mood: Mood; trick: Trick | null; round: number; lasts: number; facing: -1 | 1 };

/** Platz der Leinwand, gemessen an der Zeichnung daneben (`viewBox` in `damon.tsx`). */
const BOX = { x: -6, y: -10, width: 232, height: 246, middle: 108, ground: 222 };
/** So viele Bilder je Sekunde reichen, solange er nur dasteht. */
const CALM_MS = 31;
/** Ein Doppelschritt in den Einheiten der Figur. */
const STRIDE = 104;

let painter: Painter | null = null, canvas: HTMLCanvasElement | null = null, broken = false, losses = 0;
const springs = new Springs();
let wish: Wish = { mood: "bereit", trick: null, round: 0, lasts: 1, facing: -1 };
let host: HTMLElement | null = null, visible = true, size = { width: 0, height: 0 };
let request = 0, drawn = 0, time = 0, began = 0;
/** Nur solange er unterwegs sein kann (`roams`), wird nachgemessen; das kostet jedes Mal ein Layout. */
let step = 0, place = 0, roams = 0, walking: Moment["walk"] = 0;
/** Wohin gerade getippt oder gezeigt wurde, und wann. */
let interest = { x: 0, y: 0, at: -1e9, mouse: false };
/** Die Kulisse dahinter: Sie verschiebt sich in Ebenen, wenn man an Damon vorbeischaut. */
let flats: HTMLElement[] = [];
const shift = { x: 0, y: 0, sentX: 0, sentY: 0 };
/** Wie schief das Telefon liegt, gegenüber der Haltung davor. */
const tilt = { x: 0, y: 0, restX: 0, restY: 0, known: false };

/** Ist er schon einmal aufgewacht? Dann steht er beim nächsten Seitenwechsel sofort da. */
export const isAwake = () => painter !== null;

function wake(): boolean {
  if (painter || broken) return isAwake();
  canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const percent = (value: number, of: number) => `${((value / of) * 100).toFixed(3)}%`;
  Object.assign(canvas.style, {
    position: "absolute", pointerEvents: "none",
    left: percent(BOX.middle + VIEW.left - BOX.x, BOX.width), width: percent(VIEW.right - VIEW.left, BOX.width),
    top: percent(BOX.ground - VIEW.top - BOX.y, BOX.height), height: percent(VIEW.top - VIEW.bottom, BOX.height),
  });
  try {
    painter = createPainter(canvas);
  } catch (error) {
    console.warn("Damon bleibt Papier:", error);
  }
  broken = painter === null;
  canvas.addEventListener("webglcontextlost", lose, { once: true });
  if (losses === 0) springs.jump(lookAt(momentAt(0)).pose);
  return !broken;
}

/** Android nimmt Seiten im Hintergrund den Grafikspeicher weg. Dann springt die Zeichnung ein, bis er einen neuen Körper hat. */
function lose() {
  canvas?.remove();
  canvas = painter = null;
  losses += 1;
  // Passiert es ständig, kann das Gerät nicht mehr; dann bleibt es bei der Zeichnung.
  broken = losses > 5;
  host?.dispatchEvent(new Event("damon-weg"));
  setTimeout(recover, 800);
}
function recover() {
  if (painter || broken || !host || document.hidden || !wake()) return;
  settle(host);
  host.dispatchEvent(new Event("damon-da"));
}

function momentAt(now: number): Moment {
  const since = Math.max(0, (now - began) / 1000);
  // Nach ein paar Sekunden verliert er das Interesse.
  const fresh = now - interest.at < 2600;
  return {
    mood: wish.mood, trick: wish.trick, since, lasts: wish.lasts, time, walk: walking, step, facing: wish.facing,
    gaze: fresh ? { x: interest.x, y: interest.y } : { x: 0, y: 0 },
  };
}

/** Wandert er über den Schirm, geht er auch. Gemessen wird der Weg, damit die Schritte dazu passen. */
function notice(seconds: number, now: number) {
  if (now > roams) { walking = 0; return; }
  const left = host!.getBoundingClientRect().left, way = left - place;
  place = left;
  const speed = way / Math.max(seconds, 0.001);
  walking = Math.abs(speed) > 16 && Math.abs(way) < 200 ? (Math.sign(speed) as -1 | 1) : 0;
  if (walking) step += Math.min(Math.abs(way) / (STRIDE * (size.width / BOX.width)), seconds * 4);
}

function frame(now: number) {
  request = 0;
  if (!host || !painter || !visible || document.hidden) return;
  request = requestAnimationFrame(frame);
  const calm = !wish.trick && !walking && (wish.mood === "bereit" || wish.mood === "schlaeft") && now - interest.at > 900 && now - began > 900;
  if (calm && now - drawn < CALM_MS) return;
  const seconds = Math.min((now - drawn) / 1000, 0.1);
  drawn = now;
  time += seconds;
  notice(seconds, now);
  pan(seconds, now);
  const moment = momentAt(now), look = lookAt(moment);
  // Liegt das Telefon schief, sieht man ihn ein wenig von der Seite, so als stünde er wirklich dahinter.
  look.pose.yaw -= tilt.x * 0.55;
  springs.step(look.pose, seconds, wish.trick === "salto");
  painter.draw({ ...look, pose: springs.now, time, since: moment.since, lasts: wish.lasts });
}
/** Welches Licht gerade fällt, steht im CSS der Bühne (`--luft`, `--saum`). */
function see() {
  if (!host || !painter) return;
  const style = getComputedStyle(host), color = (name: string) => { const value = style.getPropertyValue(name).trim(); return /^#[0-9a-f]{6}$/i.test(value) ? rgb(value) : null; };
  painter.light({ air: color("--luft") ?? [1, 1, 1], seam: color("--saum") ?? [1, 1, 1], strength: Number.parseFloat(style.getPropertyValue("--saumkraft")) || 0 });
}

/** Schiebt die Ebenen der Kulisse weich nach. */
function pan(seconds: number, now: number) {
  if (flats.length === 0) return;
  const mouse = interest.mouse && now - interest.at < 2600, soft = 1 - Math.exp(-seconds * 7);
  shift.x += ((mouse ? -interest.x * 0.6 : 0) + tilt.x - shift.x) * soft;
  shift.y += ((mouse ? -interest.y * 0.4 : 0) + tilt.y - shift.y) * soft;
  if (Math.abs(shift.x - shift.sentX) + Math.abs(shift.y - shift.sentY) < 0.006) return;
  [shift.sentX, shift.sentY] = [shift.x, shift.y];
  for (const flat of flats) {
    flat.style.setProperty("--kx", shift.x.toFixed(3));
    flat.style.setProperty("--ky", shift.y.toFixed(3));
  }
}

const go = () => {
  if (request || !host) return;
  drawn = performance.now();
  if (drawn < roams) place = host.getBoundingClientRect().left;
  request = requestAnimationFrame(frame);
};

function measure() {
  if (!host || !painter || !canvas) return;
  const { clientWidth: width, clientHeight: height } = host;
  if (width === 0) return;
  size = { width, height };
  const sharp = clamp(window.devicePixelRatio || 1, 2, 3), [w, h] = [Math.round(((VIEW.right - VIEW.left) / BOX.width) * width * sharp), Math.round(((VIEW.top - VIEW.bottom) / BOX.height) * height * sharp)];
  if (canvas.width !== w || canvas.height !== h) painter.resize(w, h);
}

/** Auf die Bühne kommt er immer zu Fuss, und rückt die Uhr vor, geht er ein Stück weiter. */
const roam = () => { roams = performance.now() + 2600; };

function look(event: PointerEvent) {
  if (!host) return;
  const box = host.getBoundingClientRect();
  // Sein Gesicht sitzt etwas über der Mitte.
  const [x, y] = [event.clientX - (box.left + box.width / 2), event.clientY - (box.top + box.height * 0.36)];
  interest = { x: clamp(x / 190, -1, 1), y: clamp(y / 230, -1, 1), at: performance.now(), mouse: event.pointerType === "mouse" };
  go();
}
function lean({ beta, gamma }: DeviceOrientationEvent) {
  if (beta === null || gamma === null) return;
  // Die Ruhelage wandert mit: Wer liest, hält das Telefon nicht immer gleich.
  if (!tilt.known) Object.assign(tilt, { restX: gamma, restY: beta, known: true });
  tilt.restX += (gamma - tilt.restX) * 0.01;
  tilt.restY += (beta - tilt.restY) * 0.01;
  tilt.x = clamp((tilt.restX - gamma) / 26, -0.8, 0.8);
  tilt.y = clamp((tilt.restY - beta) / 34, -0.6, 0.6);
}

/** Hängt die Leinwand ein und zeichnet sofort, sonst blitzt sie leer auf. */
function settle(place: HTMLElement) {
  place.prepend(canvas!);
  measure();
  see();
  painter!.draw({ ...lookAt(momentAt(performance.now())), pose: springs.now, time, since: 0, lasts: 1 });
  go();
}

/** Er stellt sich in `next` und lebt dort, bis die Rückgabe aufgerufen wird. Ohne WebGL kommt `null`. */
export function enter(next: HTMLElement): (() => void) | null {
  if (!wake()) return null;
  host = next;
  visible = true;
  flats = [...(next.closest(".buehne")?.querySelectorAll<HTMLElement>(".szene, .himmel") ?? [])];
  roam();
  settle(next);
  const sizes = new ResizeObserver(() => { measure(); go(); });
  sizes.observe(next);
  const sight = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) go(); }, { rootMargin: "80px" });
  sight.observe(next);
  // `transitionrun` steigt auf, der Knopf um ihn herum ist es, der wandert.
  const mover = next.closest(".figur");
  mover?.addEventListener("transitionrun", roam);
  const back = () => { if (!document.hidden) { recover(); see(); go(); } };
  document.addEventListener("visibilitychange", back);
  window.addEventListener("pointerdown", look, { passive: true });
  window.addEventListener("pointermove", look, { passive: true });
  window.addEventListener("deviceorientation", lean);
  return () => {
    sizes.disconnect();
    sight.disconnect();
    mover?.removeEventListener("transitionrun", roam);
    document.removeEventListener("visibilitychange", back);
    window.removeEventListener("pointerdown", look);
    window.removeEventListener("pointermove", look);
    window.removeEventListener("deviceorientation", lean);
    if (host !== next) return;
    cancelAnimationFrame(request);
    request = 0;
    host = null;
    flats = [];
    canvas?.remove();
  };
}

export function want(next: Wish) {
  if (next.round !== wish.round || next.trick !== wish.trick || next.mood !== wish.mood) began = performance.now();
  wish = next;
  see();
  go();
}
