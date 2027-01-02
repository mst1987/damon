import { chain, clamp, ease, move, stretch, turn, type M4, type V3 } from "@/figur3d/mathe";
import { rgb, tone } from "@/figur3d/formen";
import { toMinutes } from "@/lib/zeit";
import { signOf } from "@/wohnung/antwortzeichen";
import { Companion } from "@/wohnung/begleiter";
import { canvas, createAtlas } from "@/wohnung/bilder";
import { paintMotif } from "@/wohnung/bogen";
import { paint } from "@/wohnung/farbe";
import { Pace } from "@/wohnung/guete";
import { AISLE, BOARDS, buildShop, CART } from "@/wohnung/laden-bau";
import { GOOD, house, LABEL, paintGood, paintLabel, paintLoose, paintPlate, PLATE, rod, shadow } from "@/wohnung/laden-bilder";
import { asksBack, asksDone, asksWhere, headline, leftAt, nextStop, stopsOf, welcome, type Stop } from "@/wohnung/laden-regeln";
import { createSpeech } from "@/wohnung/rede";
import { topicOf, type Sense } from "@/wohnung/sinn";
import type { HomeState, MountShop, Said, Slip } from "@/wohnung/vertrag";
import { createWorld, paletteAt, PALETTES, type Camera, type Palette, type Sheet } from "@/wohnung/welt";
import { readingTime, type Answer, type Talk } from "@/wohnung/worte";

/**
 * Der Laden: ein Gang, ein Wagen, und Damon geht voraus. Was fehlt, steht an
 * jedem Halt gross vor uns; angetippt fliegt es in den Wagen, und ist ein Halt
 * leer, rollen wir von selbst weiter. Der Weg besteht aus gleich langen Stücken
 * (`laden-bau.ts`), `travel` zählt sie: 2 heisst, wir stehen am dritten Halt.
 * Masse in Einheiten der Figur, wenn nichts anderes dabeisteht.
 */
const LONG = AISLE.long, SPAN = LONG / 100;
/** So steht Damon hinter den Sachen, so weit ist das Ende hinter dem letzten Halt, und weiter als `view` ist es nie weg. */
const AHEAD = 170, END = 560, VIEW = 2600;
/** Die vier Plätze an einem Halt: unten rechts, unten links, oben links, oben rechts. */
const PLACES = [{ side: 1, y: BOARDS[1], z: 0 }, { side: -1, y: BOARDS[1], z: 0 }, { side: -1, y: BOARDS[3], z: -110 }, { side: 1, y: BOARDS[3], z: -110 }] as const;
const WIDE = 100, HIGH = (WIDE * GOOD.h) / GOOD.w, TAG = (WIDE * (GOOD.h - GOOD.tag)) / GOOD.w;
/** Wo die Sachen im Wagen liegen: seitlich und in der Tiefe. Ist eine Lage voll, kommt die nächste darauf. */
const HEAP: readonly (readonly [x: number, z: number])[] = [[-13, -64], [14, -68], [1, -92], [-24, -88], [24, -90], [-22, -42], [22, -40], [1, -38]], LAYERS = 3;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const loadPicture = (source: string) => new Promise<HTMLImageElement>((done, fail) => { const one = new Image(); one.onload = () => void one.decode().then(() => done(one), () => done(one)); one.onerror = () => fail(new Error(`${source} fehlt`)); one.src = source; });
const element = <T extends keyof HTMLElementTagNameMap>(tag: T, name: string, parent: HTMLElement) => { const one = document.createElement(tag); one.className = name; parent.append(one); return one; };
function signed(sense: Sense, parent: HTMLElement) {
  const { fill, ink } = signOf({ sense }), box = element("span", "wo-bild", parent), svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true");
  for (const [name, d] of [["wo-flaeche", fill], ["wo-strich", ink]]) if (d) { const path = document.createElementNS("http://www.w3.org/2000/svg", "path"); path.setAttribute("class", name); path.setAttribute("d", d); svg.append(path); }
  box.append(svg);
}
/** Drinnen ist es immer gleich hell; vor dem Fenster ist es so spät, wie es ist. */
function lightAt(hour: number): Palette { const { bright, figure, text } = PALETTES.tag, sky = paletteAt(hour); return { ...sky, bright, figure, text, shade: [0.98, 0.985, 1], ink: PALETTES.tag.ink, sunny: 0, lamp: Math.max(0.2, sky.lamp) }; }

export const mountShop: MountShop = async (host, first, bridge) => {
  const life = new AbortController(), { signal } = life, motion = matchMedia("(prefers-reduced-motion: reduce)"), calm = () => motion.matches;
  // --- Was auf der Seite liegt ---
  const root = element("div", "wo la", host), stage = element("canvas", "wo-raum", root), head = element("div", "wo-kopf", root), caption = element("p", "wo-zeile", head), home = element("button", "la-heim", head), foot = element("div", "la-unten", root), form = element("form", "la-feld wo-zettel", foot), pay = element("button", "la-fertig wo-zettel", foot), wait = element("p", "la-warte wo-zettel", host), list = element("div", "wohnung-vorlesen", root);
  stage.setAttribute("role", "img"); stage.setAttribute("aria-label", "Der Laden. Mit den Pfeiltasten gehst du von Halt zu Halt."); stage.tabIndex = -1;
  const words = { big: element("b", "wo-zahl", caption), top: element("span", "wo-zahl-was", caption), low: element("span", "wo-zahl-dazu", caption) };
  home.type = pay.type = "button"; home.append(house(), "Wohnung"); signed("write", form); const field = element("input", "", form); signed("done", pay); pay.append("Fertig");
  form.autocomplete = "off"; field.type = "text"; field.enterKeyHint = "send"; field.maxLength = 300; field.placeholder = "Was fehlt?"; field.setAttribute("aria-label", "Was fehlt?"); wait.textContent = "Ich hol den Wagen.";

  const [city, motifs, signs] = await Promise.all([loadPicture("/wohnung/koeln.webp"), loadPicture("/wohnung/motive.webp"), loadPicture("/wohnung/zeichen.webp"), ...[600, 700, 800, 850].map((weight) => document.fonts.load(`${weight} 40px "Schibsted Grotesk Variable"`))]);
  const atlas = createAtlas(motifs, signs);

  // --- Der Stand ---
  let state = first, shopping = first.shopping, stops: Stop[] = [], slips = new Map<string, Slip>(), open = new Set<string>(), arrived = performance.now(), hopes: Set<string> | null = null;
  /** Was im Wagen liegt, in der Reihenfolge, in der es hineinkam. */
  let heap: string[] = [];
  const pictures = new Map<string, { sheet: HTMLCanvasElement; look: string; version: number }>(), loose = new Map<string, HTMLCanvasElement>(), plates = new Map<string, { sheet: HTMLCanvasElement; look: string; version: number }>();
  const label = { sheet: canvas(LABEL.w, LABEL.h), look: -1, version: 0 }, shades = { him: shadow(false), cart: shadow(true) }, bar = rod();
  /** Der Halt, zu dem wir gehen; einer mehr, als es gibt, ist die Kasse. */
  const travel = { at: -0.9, v: 0, goal: 0, cap: 0, hurry: false, rest: 0 }; let met = false, tended = 0;
  const key = (n: number) => stops[n]?.key ?? null, till = () => Math.max(1, stops.length);

  function take(next: HomeState) {
    state = next;
    // Ist der Haushaltshilfer kurz weg, kaufen wir mit dem letzten Stand weiter ein.
    if (next.shopping.status === "da" || shopping.status !== "da") shopping = next.shopping;
    const all = [...shopping.open, ...shopping.cart], here = key(travel.goal), atTill = met && travel.goal >= stops.length;
    slips = new Map(all.map((slip) => [slip.id, slip])); open = new Set(shopping.open.map(({ id }) => id)); stops = stopsOf(shopping, stops);
    const inCart = new Set(shopping.cart.map(({ id }) => id)); heap = [...heap.filter((id) => inCart.has(id)), ...shopping.cart.map(({ id }) => id).filter((id) => !heap.includes(id))];
    // Kommt davor ein Halt dazu oder fällt einer weg, bleiben wir trotzdem, wo wir sind.
    const now = atTill ? till() : Math.max(0, stops.findIndex((stop) => stop.key === here)), by = now - travel.goal;
    if (met && by !== 0) { travel.goal = now; travel.at += by; him.at = [him.at[0], 0, him.at[2] - by * SPAN]; him.go(spot(now), true); }
    if (hopes) { const fresh = shopping.open.find(({ id }) => !hopes!.has(id)); if (fresh) { hopes = null; goes(stops.findIndex(({ places }) => places.includes(fresh.id)), true); } }
    repaint(); tells();
  }
  function repaint() {
    for (const [n, stop] of stops.entries()) {
      for (const [m, id] of stop.places.entries()) {
        const slip = id ? slips.get(id) : undefined; if (!slip || !id) continue;
        const taken = !open.has(id), look = `${taken} ${slip.title} ${slip.head}`; let known = pictures.get(id);
        if (!known) pictures.set(id, (known = { sheet: canvas(GOOD.w, GOOD.h), look: "", version: 0 }));
        if (known.look !== look) { known.look = look; known.version += 1; paintGood(known.sheet, slip, atlas, n * 4 + m + 3, taken); }
      }
      const left = leftAt(stop, open), look = `${stop.shelf} ${left}`; let known = plates.get(stop.key);
      if (!known) plates.set(stop.key, (known = { sheet: canvas(PLATE.w, PLATE.h), look: "", version: 0 }));
      if (known.look !== look) { known.look = look; known.version += 1; paintPlate(known.sheet, stop.shelf, left, n + 4); }
    }
    if (!plates.has("kasse")) { const sheet = canvas(PLATE.w, PLATE.h); paintPlate(sheet, "Kasse", null, 31); plates.set("kasse", { sheet, look: "", version: 1 }); }
    if (label.look !== heap.length) { label.look = heap.length; label.version += 1; paintLabel(label.sheet, heap.length); }
  }
  const pictureOf = (id: string) => { let sheet = loose.get(id); const slip = slips.get(id); if (!sheet && slip) loose.set(id, (sheet = paintLoose(slip, atlas))); return sheet; };
  /** Die Schrift oben und die Liste zum Vorlesen. */
  let told = ""; const title = element("h2", "", list), rows = element("ul", "", list), lines = new Map<string, HTMLButtonElement>();
  function tells() {
    const { waiting, stuck } = bridge.net(), { big, top, low } = headline(open.size, heap.length), line = stuck && waiting > 0 ? `${waiting} ${waiting === 1 ? "wartet" : "warten"} auf Empfang` : low, all = `${big} ${top} ${line} ${shopping.status} ${[...slips.values()].map(({ id, title, head }) => `${id} ${title} ${head} ${open.has(id)}`).join()}`;
    if (all === told) return; told = all;
    // Kam die Liste gar nicht erst an, steht oben nichts: „Nichts auf der Liste“ wäre falsch.
    const known = shopping.status === "da"; words.big.textContent = known ? big : ""; words.top.textContent = known ? top : ""; words.low.textContent = known ? line : ""; pay.classList.toggle("la-alles", open.size === 0 && heap.length > 0); foot.hidden = shopping.status !== "da";
    title.textContent = known ? `Einkaufsliste, ${open.size} offen` : "Die Einkaufsliste fehlt gerade."; let at = 0;
    // Die Zeilen bleiben dieselben, sonst verlöre die Tastatur nach jedem Haken ihre Stelle.
    for (const stop of stops) for (const id of stop.places) {
      const slip = id ? slips.get(id) : undefined; if (!slip) continue; const taken = !open.has(slip.id); let one = lines.get(slip.id);
      if (!one) { lines.set(slip.id, (one = element("button", "", element("li", "", rows)))); one.type = "button"; one.addEventListener("click", () => touchGood(slip.id)); }
      one.setAttribute("aria-pressed", String(taken)); one.textContent = `${[slip.head, slip.title].filter(Boolean).join(" ")}, ${stop.shelf}${taken ? ", im Wagen" : ""}`;
      const line = one.parentElement!; if (rows.children[at] !== line) rows.insertBefore(line, rows.children[at] ?? null); at += 1;
    }
    for (const [id, one] of lines) if (!slips.has(id)) { one.parentElement!.remove(); lines.delete(id); }
  }

  // --- Reden ---
  const him = new Companion(), speech = createSpeech(root, { onAnswer: (answer) => answered(answer), calm, topic: (answers) => topicOf(answers, state), motif: (slip) => paintMotif(slip, atlas) });
  // Seine Antworten kommen mit Tab gleich nach „Fertig“, erst danach die Liste.
  root.append(list);
  const says = ({ text, answers }: Talk) => speech.say(text, { answers });
  const mentions = (text: string, answers: readonly Answer[] = [], seconds = 0) => speech.say(text, { answers, inside: answers.length > 0, seconds: seconds || readingTime(text) + (answers.length > 0 ? 4 : 1) });
  const undoOf = ({ undo }: Said): Answer[] => (undo ? [{ label: "Rückgängig", call: { do: "undo", undo } }] : []);
  function answered(answer: Answer) {
    stage.focus({ preventScroll: true });
    if ("close" in answer) { speech.hush(); return ahead(); }
    if ("call" in answer) { const { call } = answer; speech.hush(); if (call.do === "cart") return void (call.cart ? puts(call.id) : returns(call.id)); return void bridge.run(call).then((said) => { if (!signal.aborted) mentions(said.text); }); }
    if (!("then" in answer)) return speech.hush();
    const { then } = answer; speech.hush();
    if (then.act === "back") leaves(); else if (then.act === "aisle") goes(stops.findIndex((stop) => stop.key === then.to), true); else if (then.act === "pay") void pays();
  }

  /** Zurück in die Wohnung: Der Laden blendet aus, dann ist er weg. */
  let leaving = false;
  function leaves() { if (leaving) return; leaving = true; speech.hush(); root.classList.remove("wo-da"); setTimeout(() => bridge.leave(), calm() ? 0 : 220); }

  // --- Von Halt zu Halt ---
  const spot = (n: number): V3 => [n >= till() ? -0.34 : 0.03, 0, -n * SPAN - AHEAD / 100];
  function goes(n: number, hurry: boolean) {
    const goal = clamp(n, 0, till()); if (goal === travel.goal && met) return;
    travel.goal = goal; travel.hurry = hurry; travel.cap = hurry ? 0.04 : -0.24; travel.rest = 0; him.points = 0; him.go(spot(goal), hurry); tended = 0;
    if (goal === till() && open.size === 0 && heap.length > 0) says(asksDone([], shopping.cart));
  }
  /** Wohin von selbst? Zum nächsten Halt, an dem etwas fehlt, und wenn alles im Wagen liegt, zur Kasse. */
  const onward = () => nextStop(stops, open, Math.min(travel.goal, stops.length - 1)) ?? till();

  /** Steht man schon an der Kasse, und es fehlt doch noch etwas: zurück dorthin. */
  const ahead = () => { if (travel.goal >= stops.length && open.size > 0) goes(onward(), true); };

  // --- In den Wagen und wieder heraus ---
  type Flight = { id: string; t: number; from: V3; to: V3; into: boolean }; const flights: Flight[] = [];
  const placeOf = (id: string) => { for (const [n, { places }] of stops.entries()) { const m = places.indexOf(id); if (m >= 0) return { n, m }; } return null; };
  function puts(id: string) {
    const slip = slips.get(id), place = placeOf(id); if (!slip || !open.has(id)) return;
    if (!slip.can.includes("done")) return mentions("Das kann ich von hier aus nicht abhaken.");
    const from = place && goodAt(place.n, place.m);
    fetchLoose(id, from ? [from.at[0], from.at[1] + (TAG + 42) / 100, from.at[2] + 0.05] : null, true); send(id, true);
    him.gaze = { x: 0, y: 0.5 }; glance = 0.9;
  }
  function returns(id: string) { const slip = slips.get(id); if (!slip || open.has(id) || !slip.can.includes("reopen")) return; const at = heapAt(heap.indexOf(id)); send(id, false); const place = placeOf(id), to = place && goodAt(place.n, place.m); fetchLoose(id, at, false, to ? [to.at[0], to.at[1] + (TAG + 42) / 100, to.at[2] + 0.05] : undefined); mentions(`${slip.title} ist wieder auf der Liste.`); }
  function fetchLoose(id: string, from: V3 | null, into: boolean, to?: V3) { const old = flights.findIndex((one) => one.id === id); if (old >= 0) flights.splice(old, 1); if (from && !calm()) flights.push({ id, t: 0, from, to: to ?? from, into }); }
  function send(id: string, cart: boolean) { tended = 0; void bridge.mark(id, cart).then((said) => { if (signal.aborted) return; if (!said.ok) mentions(said.text); else if (bridge.net().stuck && !warned) { warned = true; mentions("Gerade kein Empfang. Ich merk mir alles und trag es nach."); } tells(); }); }
  let warned = false, glance = 0;
  const touchGood = (id: string) => (open.has(id) ? puts(id) : returns(id));
  async function pays() {
    const said = await bridge.clear(); if (signal.aborted) return;
    if (said.ok && !calm()) him.play("salto");
    says({ text: said.ok ? `${said.text.replace(/[.!]$/, "")}. Ab nach Hause?` : said.text, answers: [{ label: "Zur Wohnung", then: { act: "back" } }, ...undoOf(said), ...(open.size > 0 ? [{ label: "Weiter einkaufen", then: { act: "aisle", to: key(onward()) ?? "" } } satisfies Answer] : [])] });
  }

  // --- Wo etwas steht ---
  let size = { width: 1, height: 1, wide: false }, world: ReturnType<typeof createWorld> = null; const pace = new Pace(); let moving = false;
  /** Woher wir schauen: wie weit vor den Sachen, und wie weit aussen sie dann stehen dürfen, damit sie ganz im Bild sind. */
  function view() {
    const aspect = size.width / size.height, fov = size.wide ? 0.7 : 1, slope = Math.tan(fov / 2) * aspect, back = size.wide ? 590 : clamp(137 / slope, 430, 600), out = Math.min(size.wide ? 106 : 104, slope * back - WIDE / 2 - 2);
    return { fov, back, out, cart: size.wide ? 236 : 207, eye: size.wide ? 190 : 195, pitch: size.wide ? -0.12 : -0.13 };
  }
  /** Wie weit ein Halt herausgefahren ist: 1, wenn wir davorstehen. */
  const shownAt = (n: number) => ease(1 - Math.abs(travel.at - n) / 0.42);
  function goodAt(n: number, m: number): Sheet & { out: number; share: number } {
    const { side, y, z } = PLACES[m], share = shownAt(n), { out } = view(), far = z < 0 ? Math.min(106, out * 1.24) : out, x = mix(132, far, share), k = mix(0.78, z < 0 && size.wide ? 0.86 : 1, share);
    return { at: [(side * x) / 100, (y - TAG * k) / 100, (-n * LONG + z + 9 * Math.min(1, share * 8)) / 100], yaw: -side * mix(0.95, 0.05, share), tip: 0, wide: (WIDE * k) / 100, high: (HIGH * k) / 100, bend: 0, blow: 0, phase: 0, pop: 0, fade: 1, picture: canvasOfNothing, version: 1, out: far, share };
  }
  const canvasOfNothing = canvas(2, 2);
  const cartAt = (): V3 => { const { back, cart } = view(); return [rattle.x, 0, (-travel.at * LONG + back - cart) / 100 - push.at]; };
  const rattle = { x: 0, yaw: 0 }, push = { at: 0, v: 0 };
  /** Wo die n-te Sache im Wagen liegt. Ist er voll, liegt das Neue über dem Alten. */
  function heapAt(n: number): V3 { const [x, , z] = cartAt(), top = Math.max(0, heap.length - HEAP.length * LAYERS), k = Math.max(0, n - top), [a, b] = HEAP[k % HEAP.length], layer = Math.floor(k / HEAP.length); return [x + (a + 3 * layer * (k % 2 ? -1 : 1)) / 100, (CART.low + 3 + 17 * layer) / 100, z + (b + 2 * layer) / 100]; }

  // --- Gesten ---
  const project = (at: V3) => world!.project(at);
  /** Ein Bogen auf dem Bildschirm, gross genug für einen Finger. */
  function boxOf({ at, wide, high }: Sheet, least = 44) { const a = project(at), b = project([at[0], at[1] + high, at[2]]), w = Math.max(least, wide * a.scale) / 2, h = Math.max(0, least - Math.abs(a.y - b.y)) / 2; return { l: a.x - w, r: a.x + w, t: b.y - h, b: a.y + h, x: a.x, y: (a.y + b.y) / 2, depth: a.depth }; }
  const within = (box: ReturnType<typeof boxOf>, x: number, y: number, slack = 0) => box.depth > 0.3 && x > box.l - slack && x < box.r + slack && y > box.t - slack && y < box.b + slack;
  type Hit = { kind: "ware"; id: string; n: number } | { kind: "schild"; n: number } | { kind: "imWagen"; id: string } | { kind: "wagen" } | { kind: "er" } | null;
  function under(x: number, y: number): Hit {
    if (!world) return null;
    const near = Math.round(clamp(travel.at, 0, till())), places = (n: number): Hit => { for (const [m, id] of (stops[n]?.places ?? []).entries()) if (id && slips.has(id) && within(boxOf(goodAt(n, m)), x, y, 7)) return { kind: "ware", id, n }; return null; };
    // Erst, was vor uns steht, dann das, wohin wir gerade gehen.
    const first = places(near) ?? (travel.goal !== near ? places(travel.goal) : null); if (first) return first;
    const [cx, , cz] = cartAt(), basket = { a: project([cx - 0.36, CART.high / 100, cz + CART.front / 100]), b: project([cx + 0.4, 0.66, cz]) };
    if (y > basket.a.y - 26 && x > basket.b.x * 2 - size.width - 40 - (basket.b.x - size.width / 2) && Math.abs(x - size.width / 2) < basket.b.x - size.width / 2 + 24) {
      let best: { id: string; far: number } | null = null;
      for (const [n, id] of heap.entries()) { if (n < heap.length - HEAP.length * LAYERS) continue; const at = heapAt(n), p = project([at[0], at[1] + 0.17, at[2]]), far = Math.hypot(x - p.x, y - p.y); if (far < Math.max(24, 0.17 * p.scale) && (!best || far <= best.far)) best = { id, far }; }
      return best && y < basket.b.y ? { kind: "imWagen", id: best.id } : { kind: "wagen" };
    }
    let sign: { n: number; far: number } | null = null;
    for (let n = Math.max(0, near); n <= till() && n < near + 5; n += 1) { const box = boxOf(signAt(n)), far = Math.abs(y - box.y); if (within(box, x, y) && (!sign || far < sign.far)) sign = { n, far }; }
    if (sign) return { kind: "schild", n: sign.n };
    const face = project(him.mouth), feet = project(him.at); if (Math.abs(x - face.x) < 0.45 * face.scale && y > face.y - 0.7 * face.scale && y < feet.y) return { kind: "er" };
    for (let n = near + 1; n < near + 3; n += 1) { const other = places(n); if (other) return other; }
    return null;
  }
  function touch(x: number, y: number) {
    const hit = under(x, y); tended = 0;
    if (!hit) return void (speech.open && !speech.waits && speech.hush());
    if (hit.kind === "ware") { if (speech.open && !speech.waits) speech.hush(); if (hit.n === travel.goal || Math.abs(travel.at - hit.n) < 0.4) touchGood(hit.id); else goes(hit.n, true); }
    else if (hit.kind === "schild") { if (hit.n !== travel.goal) goes(hit.n, true); else if (hit.n < till()) says(asksWhere(stops, open)); else says(asksDone(shopping.open, shopping.cart)); }
    else if (hit.kind === "imWagen") returns(hit.id);
    else if (hit.kind === "wagen") says(asksBack(shopping.cart, heap));
    else says(shopping.status === "da" && stops.length > 0 ? asksWhere(stops, open) : welcome(shopping));
  }
  let grip: { id: number; x: number; y: number; at: number; moved: number; way: "" | "x" | "y"; last: number; speed: number; seen: number } | null = null;
  stage.addEventListener("pointerdown", (event) => { if (grip || !met) return; stage.setPointerCapture(event.pointerId); field.blur(); grip = { id: event.pointerId, x: event.clientX, y: event.clientY, at: travel.at, moved: 0, way: "", last: 0, speed: 0, seen: event.timeStamp }; }, { signal });
  stage.addEventListener("pointermove", (event) => {
    if (!grip) { const hit = event.pointerType === "mouse" && met ? under(event.clientX, event.clientY) : null; if (event.pointerType === "mouse") stage.style.cursor = hit ? "pointer" : ""; return; }
    if (event.pointerId !== grip.id) return;
    const dx = event.clientX - grip.x, dy = event.clientY - grip.y; if (!grip.way && Math.hypot(dx, dy) > 12) grip.way = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    // Nach links oder nach oben gewischt geht es weiter, wie man ein Blatt wegschiebt.
    const moved = grip.way === "x" ? -dx / (size.width * 0.85) : grip.way === "y" ? -dy / (size.height * 0.6) : 0, passed = Math.max(1, event.timeStamp - grip.seen) / 1000;
    grip.speed = mix(grip.speed, (moved - grip.last) / passed, 0.4); grip.last = moved; grip.seen = event.timeStamp; grip.moved = moved;
  }, { signal });
  const lets = (event: PointerEvent) => {
    if (!grip || event.pointerId !== grip.id) return; const { way, moved, speed, x, y } = grip; grip = null; if (event.type === "pointercancel") return;
    if (!way) return touch(x, y);
    const by = Math.abs(moved + speed * 0.12) > 0.16 ? Math.sign(moved + speed * 0.12) : 0; if (by === 0) { travel.cap = 0.6; return; }
    if (speech.open && !speech.waits) speech.hush(); goes(travel.goal + by, true); travel.cap = 0.8;
  };
  stage.addEventListener("pointerup", lets, { signal }); stage.addEventListener("pointercancel", lets, { signal });
  let wheeled = 0; stage.addEventListener("wheel", (event) => { event.preventDefault(); const now = performance.now(), by = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX; if (Math.abs(by) < 8 || now - wheeled < 520) return; wheeled = now; goes(travel.goal + Math.sign(by), true); }, { signal, passive: false });
  // Solange wir hier sind, gehören die Tasten dem Laden, nicht der Wohnung dahinter.
  addEventListener("keydown", (event) => { event.stopImmediatePropagation();
    // Erst schweigt Damon oder das Feld wird zugeklappt, dann geht es nach Hause.
    if (event.key === "Escape") { if (document.activeElement === field) field.blur(); else if (speech.open) speech.hush(); else leaves(); return; }
    if (event.target instanceof HTMLElement && event.target.matches("input, textarea, button, a")) return; const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key]; if (by) { event.preventDefault(); goes(travel.goal + by, true); }
  }, { signal, capture: true });
  home.addEventListener("click", leaves); pay.addEventListener("click", ({ detail }) => { says(asksDone(shopping.open, shopping.cart)); if (detail === 0) root.querySelector<HTMLElement>(".wo-antwort")?.focus({ preventScroll: true }); });
  form.addEventListener("submit", (event) => {
    event.preventDefault(); const text = field.value.trim(); if (!text) return field.blur();
    field.value = ""; field.blur(); hopes = new Set(slips.keys());
    void bridge.run({ do: "write", room: "kueche", text }).then((said) => { if (signal.aborted) return; mentions(said.text); if (!said.ok) { hopes = null; if (!field.value) field.value = text; } });
  }, { signal });

  // --- Bild für Bild ---
  function signAt(n: number): Sheet {
    // Was weiter weg hängt, ist schmaler: So passt es zwischen die Sachen.
    const near = ease(1 - (n - travel.at) / 0.62), k = (size.wide ? 0.7 : 1) * mix(0.6, 1, n <= travel.at ? 1 : near), wide = 250 * k, known = plates.get(n >= till() ? "kasse" : stops[n]?.key ?? "");
    return { at: [0, size.wide ? 3.03 : 3.26, (-n * LONG - 84) / 100], yaw: 0, tip: 0, wide: wide / 100, high: (wide * PLATE.h) / PLATE.w / 100, bend: 0, blow: 0, phase: 0, pop: 0, fade: 1, picture: known?.sheet ?? canvasOfNothing, version: known?.version ?? 0 };
  }
  /** Wo das Fenster am Ende auf dem Bild liegt, von 0 bis 1 und von unten gezählt: Nur dort muss der Himmel gemalt werden. */
  function pane(z: number, { eye: [, eye], pitch, fov }: Camera): [number, number, number, number] {
    const s = Math.sin(pitch), c = Math.cos(pitch), tall = Math.tan(fov / 2), at = (x: number, y: number) => { const up = y - eye, deep = -z * c + up * s; return [0.5 + (0.5 * x * size.height) / (deep * tall * size.width), 0.5 + (0.5 * (up * c + z * s)) / (deep * tall)]; };
    const [r, t] = at(1.2, 4.1), [, b] = at(1.2, 0.76); return [1 - r, b, r, t];
  }
  /** Ein Bogen, der auf dem Boden liegt. */
  const flat = (x: number, z: number, deep: number): M4 => new Float32Array([1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, x, 0.012, z + deep / 2, 1]);
  let time = 0, covered = 0;
  function step(dt: number) {
    if (!world) return; const fast = calm(); time += dt; covered = clamp(covered + (speech.open ? dt : -dt) / 0.16, 0, 1);
    if (grip?.way) { const from = grip.at, to = clamp(from + grip.moved, -0.25, till() + 0.2); travel.v = (to - travel.at) / dt * 0.3; travel.at += (to - travel.at) * (1 - Math.exp(-dt * 20)); }
    else if (fast) { travel.at = travel.goal; travel.v = 0; }
    else {
      // Eine Feder mit Tempolimit, das erst mit der Zeit steigt: Der Wagen ist schwer und fährt weich an.
      travel.cap = Math.min(travel.hurry ? 1.15 : 0.36, travel.cap + dt * (travel.hurry ? 2.6 : 0.62)); const most = Math.max(0, travel.cap) * Math.max(1, Math.abs(travel.goal - travel.at) * (travel.hurry ? 0.9 : 0.4)), force = travel.hurry ? 17 : 9;
      for (let n = 0; n < 3; n += 1) { travel.v += ((travel.goal - travel.at) * force - 2 * Math.sqrt(force) * travel.v) * (dt / 3); travel.v = clamp(travel.v, -most, most); travel.at += travel.v * (dt / 3); }
      if (Math.abs(travel.goal - travel.at) < 4e-4 && Math.abs(travel.v) < 3e-3) { travel.at = travel.goal; travel.v = 0; }
    }
    travel.rest = travel.at === travel.goal ? travel.rest + dt : 0;
    if (!met && travel.at > -0.3) { met = true; const talk = welcome(shopping); if (talk.answers.length > 0) says(talk); else mentions(talk.text); }
    // Der Wagen fährt ein wenig voraus, wenn wir losgehen, und zittert auf den Fugen.
    { const goal = clamp(travel.v * 0.16, -0.1, 0.14), force = 46; push.v += ((goal - push.at) * force - 2 * Math.sqrt(force) * push.v) * dt; push.at += push.v * dt; if (travel.at === travel.goal && Math.abs(push.at) < 2e-3 && Math.abs(push.v) < 2e-2) push.at = push.v = 0; const shakes = Math.min(1, Math.abs(travel.v) * 3); rattle.x = 0.006 * shakes * Math.sin(travel.at * 61); rattle.yaw = 0.012 * shakes * Math.sin(travel.at * 23); }
    lives(dt);

    const { fov, back, eye, pitch } = view(), eyeZ = (-travel.at * LONG + back) / 100, camera: Camera = { eye: [0, eye / 100, eyeZ], yaw: 0, pitch, fov }, wall = Math.max((-till() * LONG - END) / 100, eyeZ - VIEW / 100);
    const parts: { room: number; name: string; model: M4 }[] = [], sheets: Sheet[] = [], put = (name: string, model: M4) => parts.push({ room: 0, name, model });
    const [cx, , cz] = cartAt(); put("wagen", chain(move(cx, 0, cz), turn(0, rattle.yaw, 0)));
    // Ein Stück Gang reicht von einer halben Länge vor dem Halt bis zu einer halben dahinter.
    for (let n = Math.floor((-eyeZ * 100) / LONG + 0.5) - 1; ; n += 1) { const z = ((0.5 - n) * LONG) / 100; if (z < wall) break; if (z - SPAN > eyeZ) continue; if (n < till()) put(eyeZ - z > 9 ? "fern" : "regal", move(0, 0, z)); put("halle", move(0, 0, z)); }
    put("ende", move(0, 0, wall)); if (travel.at > till() - 5) put("kasse", move(0, 0, (-till() * LONG - 150) / 100));

    for (let n = Math.max(0, Math.floor(travel.at)); n < stops.length && n < travel.at + 5; n += 1) {
      for (const [m, id] of stops[n].places.entries()) {
        const known = id ? pictures.get(id) : undefined; if (!known || !id || !slips.has(id)) continue; const { out, share, ...sheet } = goodAt(n, m), { side, y, z } = PLACES[m];
        sheets.push({ ...sheet, picture: known.sheet, version: known.version });
        // Das Brett darunter fährt aus dem Regal.
        if (share > 0.01) { const long = mix(94, AISLE.half + 51 - out, share); put("brett", chain(move(sheet.at[0], y / 100, (-n * LONG + z - 1) / 100), turn(0, sheet.yaw, 0), move((side * (long / 2 - 47)) / 100, 0, 0), stretch(long / 92, 1, 1))); }
      }
    }
    for (let n = Math.max(0, Math.ceil(travel.at - 0.2)); n <= till() && n < travel.at + 5; n += 1) { const sign = { ...signAt(n), fade: n - travel.at < 0.5 ? 1 - covered : 1 }; sheets.push(sign); for (const side of [-1, 1]) sheets.push({ ...sign, at: [side * sign.wide * 0.3, sign.at[1] + sign.high * 0.96, sign.at[2] - 0.01], wide: 0.05, high: Math.max(0.1, AISLE.high / 100 - sign.at[1] - sign.high), picture: bar, version: 1 }); }
    for (const [n, id] of heap.entries()) { const sheet = pictureOf(id); if (!sheet || n < heap.length - HEAP.length * LAYERS || flights.some((one) => one.id === id)) continue; sheets.push({ at: heapAt(n), yaw: 0, tip: 0, roll: 0.5 * Math.sin(n * 2.4 + 0.6) * 0.6, wide: 0.37, high: 0.37, bend: 0, blow: 0, phase: 0, pop: 0, fade: 1, picture: sheet, version: 1 }); }
    sheets.push({ at: [cx, 0.72, cz + 0.045], yaw: rattle.yaw, tip: 0, wide: 0.42, high: (0.42 * LABEL.h) / LABEL.w, bend: 0, blow: 0, phase: 0, pop: 0, fade: 1, picture: label.sheet, version: label.version });
    for (const one of flights) {
      one.t = Math.min(1, one.t + dt / 0.6); if (one.into) { const n = heap.indexOf(one.id); if (n >= 0) one.to = heapAt(n); } const t = one.t, e = t * t * (3 - 2 * t), s = mix(one.into ? 0.8 : 0.37, one.into ? 0.37 : 0.8, e), u = one.into ? t : 1 - t, [out, home] = one.into ? [one.from, one.to] : [one.to, one.from], far = ease((u - 0.34) / 0.66), sinks = ease(u / 0.86), sheet = pictureOf(one.id); if (!sheet) continue;
      sheets.push({ at: [mix(out[0], home[0], far), mix(out[1], home[1], sinks) + 0.24 * Math.sin(Math.PI * Math.min(1, u * 1.25)), mix(out[2], home[2], ease(u))], yaw: 0, tip: 0, roll: Math.sign(out[0]) * 0.8 * Math.sin(Math.PI * u), wide: s, high: s, bend: 0, blow: 0, phase: 0, pop: 0, fade: 1, picture: sheet, version: 1 });
    }
    flights.splice(0, flights.length, ...flights.filter(({ t }) => t < 1));
    sheets.push({ at: [him.at[0], 0, him.at[2]], model: flat(him.at[0], him.at[2], 0.62), yaw: 0, tip: 0, wide: 0.98, high: 0.62, bend: 0, blow: 0, phase: 0, pop: 0, fade: 1, picture: shades.him, version: 1 }, { at: [cx, 0, cz - 0.6], model: flat(cx, cz - 0.6, 1.16), yaw: 0, tip: 0, wide: 0.84, high: 1.16, bend: 0, blow: 0, phase: 0, pop: 0, fade: 1, picture: shades.cart, version: 1 });

    const hour = (toMinutes(state.now.time) / 60 + (performance.now() - arrived) / 3_600_000) % 24;
    moving = world.draw({ motion: Math.min(0.72, pace.part), skip, parts, camera, palette: lightAt(Math.round(hour * 60) / 60), town: { x: 0.54, y: 0.65, half: 11, z: eyeZ - 60, spot: pane(wall - eyeZ, camera) }, time, drawn: 1, sheets, specks: [], figure: him.show() });
    place(dt);
  }
  /** Was von selbst geschieht: Damon zeigt, was fehlt, und ist ein Halt leer, geht es weiter. */
  function lives(dt: number) {
    const stop = stops[travel.goal], left = leftAt(stop, open); tended += dt;
    him.speaks = speech.speaking; if (glance > 0) { glance -= dt; if (glance <= 0) him.gaze = { x: 0, y: 0 }; }
    if (met && !grip && !speech.waits && flights.length === 0 && stop && left === 0 && stop.places.some((id) => id && slips.has(id)) && travel.rest > 0.15 && tended > 0.95 && !stayed.has(stop.key)) { stayed.add(stop.key); goes(onward(), false); }
    if (left > 0 && stop) stayed.delete(stop.key);
    // Erst auf die eine Seite, dann auf die andere, dann lässt er den Arm wieder sinken.
    const sides = [...new Set((stop?.places ?? []).flatMap((id, m) => (id && open.has(id) ? [PLACES[m].side] : [])))], turnOf = Math.floor((him.rests - 0.5) / 2.6);
    him.points = him.moves || speech.open || !stop || him.rests < 0.5 || turnOf >= sides.length ? 0 : sides[turnOf];
    const count = Math.max(1, Math.round(dt * 60)); for (let n = 0; n < count; n += 1) him.step(dt / count);
  }
  /** Wo man mit Absicht auf einen leeren Halt zurückgeht, bleibt man auch stehen. */
  const stayed = new Set<string>();
  function place(dt: number) {
    if (!speech.open) return; const mouth = project(him.mouth), top = project([him.at[0], him.high, him.at[2]]);
    speech.place(mouth.depth < 0.5 ? null : { x: mouth.x, y: mouth.y, top: top.y, half: 0.44 * mouth.scale }, { width: size.width, height: size.height, top: size.wide ? 14 : 84, fixed: true }, dt);
  }

  let last = 0, raf = 0, counted = 0, frozen = false, skip: Set<string> | undefined;
  function beat(now: number) { raf = requestAnimationFrame(beat); if (document.hidden || frozen) { last = now; return; } if (pace.note(now - last, moving)) resize(); const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now; if (now - counted > 1000) { counted = now; tells(); } step(dt); }
  function resize() {
    // Geht nur die Tastatur auf, bleibt das Bild stehen, und das Feld rückt hoch.
    if (document.activeElement === field && world && host.clientWidth === size.width) return;
    const width = host.clientWidth || innerWidth, height = host.clientHeight || innerHeight; size = { width, height, wide: width / height > 1 }; root.classList.toggle("wo-quer", size.wide); stage.style.width = `${width}px`; stage.style.height = `${height}px`; world?.resize(width, height, Math.min(devicePixelRatio || 1, size.wide ? 1.5 : 2) * pace.sharp);
  }
  addEventListener("resize", resize, { signal }); field.addEventListener("blur", () => setTimeout(resize, 350), { signal });
  // Der Raum selbst ist leer, alles kommt Stück für Stück dazu. Ganz ohne Körper geht es nicht, deshalb liegt einer unter dem Boden.
  const nothing = () => paint({ points: [[0, -3, 0], [0.01, -3, 0], [0, -3, 0.01]], faces: [[0, 1, 2]] }, tone("#000000", "#000000", -1));
  const build = () => createWorld(stage, city, [{ mesh: nothing(), x: 0, floor: [rgb("#eef3f9"), rgb("#d6e1ee")], tiles: 1, panes: [] }], { half: 5, wall: 90, front: 91 }, buildShop());
  stage.addEventListener("webglcontextlost", (event) => { event.preventDefault(); world = null; }, { signal }); stage.addEventListener("webglcontextrestored", () => { world = build(); resize(); }, { signal });
  const stop = () => { life.abort(); cancelAnimationFrame(raf); speech.hush(); stage.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext(); root.remove(); wait.remove(); };

  await new Promise(requestAnimationFrame);
  world = build(); if (!world) { stop(); throw new Error("WebGL fehlt"); }
  take(first); travel.goal = Math.max(0, nextStop(stops, open, -1) ?? (stops.length > 0 ? till() : 0)); travel.at = travel.goal - 0.9; travel.cap = 0.3; travel.hurry = false; him.put(spot(travel.goal)); resize();
  world.warm(stops.slice(0, 3).flatMap(({ places }) => places.flatMap((id) => (id && pictures.get(id) ? [pictures.get(id)!.sheet] : []))));
  wait.remove(); last = performance.now(); raf = requestAnimationFrame(beat); requestAnimationFrame(() => { root.classList.add("wo-da"); stage.focus({ preventScroll: true }); });
  if (process.env.NODE_ENV !== "production") Object.assign(window, { laden: { travel, him, speech, goes, under, touch, goodAt, signAt, boxOf, heapAt, step, flights, pace, get stops() { return stops; }, get heap() { return heap; }, get open() { return open; }, get slips() { return slips; }, get size() { return size; }, get moving() { return moving; }, set frozen(on: boolean) { frozen = on; }, set skip(what: Set<string> | undefined) { skip = what; } } });
  return { update(next) { arrived = performance.now(); take(next); }, stop };
};
