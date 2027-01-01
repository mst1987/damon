import { chain, clamp, ease, move, stretch, turn, type V3 } from "@/figur3d/mathe";
import { addDays, mondayOf, toMinutes } from "@/lib/zeit";
import { hasSpot, Resident, SIZE, TALL } from "@/wohnung/bewohner";
import { canvas, createAtlas, rimmed, type Atlas } from "@/wohnung/bilder";
import { paintMotif, paintSlip, SHEET } from "@/wohnung/bogen";
import { BOARDS, THINGS, thingAt, type Thing } from "@/wohnung/dinge";
import { createCanvasOf, PICTURE_COUNT, PICTURE_NAMES, paintingTime, progressAt } from "@/wohnung/gemaelde";
import { listen, type Flat, type Paper } from "@/wohnung/gesten";
import { Pace } from "@/wohnung/guete";
import { PAPER_TOP, sheetOf } from "@/wohnung/haengen";
import { beforeBoard, between, cameraOf, loose, trail } from "@/wohnung/kamera";
import { isPainted, keep, recall, setAloud, wantsAloud } from "@/wohnung/merken";
import { BASKET, buildParts, EASEL_YAW, FRIDGE, HELD, onPicture, PICTURE, RESTS, ROOMS, SCREEN, type RoomName } from "@/wohnung/moebel";
import { loop } from "@/wohnung/pinsel";
import { createSpeech } from "@/wohnung/rede";
import { topicOf } from "@/wohnung/sinn";
import { Stack } from "@/wohnung/stapel";
import { LIST_ROWS, paintList, paintMonth, paintPaper, paintScreen, paintSign, paintWeek, titleOf, type Dragged, type Field } from "@/wohnung/tafeln";
import { nextPlan, planOnEntry, startsNew, type Plan, type SpotName } from "@/wohnung/tagesablauf";
import { dust, glow, Scraps } from "@/wohnung/teilchen";
import type { Call, Headline, Mount, Said, Slip } from "@/wohnung/vertrag";
import { ahead } from "@/wohnung/vorgriff";
import { canSpeak, quiet, speak } from "@/wohnung/vorlesen";
import { createWorld, hitSheet, paletteAt, type Camera, type Sheet, type Speck, type World } from "@/wohnung/welt";
import { aboutBoard, aboutDay, aboutHeadline, aboutPinned, aboutRemark, aboutSlip, AT_SPOT, BACK, gist, greeting, more, newRoutine, pages, reading, readingTime, storyOf, type Answer, type BoardName, type Story, type Talk } from "@/wohnung/worte";
import { paintTool, ROOM_COLORS, ROOM_SIGNS } from "@/wohnung/zeichen";
import { buildRooms, ORDER, PLAN } from "@/wohnung/zimmer";

/**
 * Damons Wohnung: Hier kommt alles zusammen. Ein Stand von der App, vier Zimmer,
 * Zettel, Tafeln, Damon und was er sagt. Gezeichnet wird Bild für Bild; was
 * geschieht, läuft immer über `run` zurück in die App.
 */
const LABELS: Record<RoomName, string> = { kueche: "Küche", heute: "Heute", arbeit: "Arbeit", gaming: "Gaming" };
const ASKS: Record<RoomName, string> = { kueche: "Was fehlt?", heute: "Was steht an?", arbeit: "Sag was zu Damon", gaming: "Neue Routine" };
const RINGS: Record<RoomName, string> = { kueche: "#e2452c", heute: "#ff4f33", arbeit: "#ff4f33", gaming: "#4fe6ff" };
/** Das Licht in Zimmern, die am Tag immer gleich aussehen sollen, gibt es nicht: Überall ist es so spät, wie es ist. */
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Eine Feder: zieht einen Wert ans Ziel, ohne zu ruckeln. */
type Spring = { at: number; v: number };
function pull(spring: Spring, goal: number, dt: number, force: number, damp = 1) { const brake = 2 * Math.sqrt(force) * damp; for (let n = 0; n < 3; n += 1) { spring.v += ((goal - spring.at) * force - brake * spring.v) * (dt / 3); spring.at += spring.v * (dt / 3); } if (Math.abs(goal - spring.at) < 3e-4 && Math.abs(spring.v) < 4e-3) { spring.at = goal; spring.v = 0; } }

const loadPicture = (source: string) => new Promise<HTMLImageElement>((done, fail) => { const one = new Image(); one.onload = () => void one.decode().then(() => done(one), () => done(one)); one.onerror = () => fail(new Error(`${source} fehlt`)); one.src = source; });
const element = <T extends keyof HTMLElementTagNameMap>(tag: T, name: string, parent: HTMLElement) => { const one = document.createElement(tag); one.className = name; parent.append(one); return one; };

export const mount: Mount = async (host, first, bridge) => {
  const life = new AbortController(), { signal } = life, motion = matchMedia("(prefers-reduced-motion: reduce)"), calm = () => motion.matches;
  // --- Was auf der Seite liegt ---
  const root = element("div", "wo", host), stage = element("canvas", "wo-raum", root), rings = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  stage.setAttribute("role", "img"); stage.setAttribute("aria-label", "Damons Wohnung. Mit den Pfeiltasten gehst du durch die Zimmer und durch den Tag, mit Plus und Minus näher heran und wieder weg.");
  rings.setAttribute("class", "wo-ringe"); rings.setAttribute("aria-hidden", "true"); root.append(rings);
  const head = element("div", "wo-kopf", root), doors = element("nav", "wo-zimmer", head), caption = element("p", "wo-zeile", head), tools = element("div", "wo-werkzeug", head);
  doors.setAttribute("aria-label", "Zimmer");
  const form = element("form", "wo-sag wo-zettel", root), field = element("input", "", form), wait = element("p", "wo-warte", root);
  form.autocomplete = "off"; field.type = "text"; field.enterKeyHint = "send"; field.maxLength = 500; wait.textContent = "Moment, ich mach auf.";

  const [city, motifs, signs] = await Promise.all([loadPicture("/wohnung/koeln.webp"), loadPicture("/wohnung/motive.webp"), loadPicture("/wohnung/zeichen.webp"), document.fonts.load('800 40px "Schibsted Grotesk Variable"'), document.fonts.load('600 40px "Schibsted Grotesk Variable"')]);
  const atlas: Atlas = createAtlas(motifs, signs);

  // --- Der Stand ---
  let server = first, state = first, arrived = performance.now();
  const pending: { call: Call; done: boolean }[] = [];
  /** Wie spät es ist, in Stunden; zwischen zwei Ständen läuft die Uhr weiter. */
  const hourNow = () => (toMinutes(server.now.time) / 60 + (performance.now() - arrived) / 3_600_000) % 24;
  const slipsOn = (day: string): readonly Slip[] => state.calendar.find((entry) => entry.day === day)?.slips ?? [];

  const stackOf = () => new Stack<HTMLCanvasElement>(() => canvas(SHEET.w * 2, SHEET.h), (leaf) => paintSlip(leaf.paper, leaf.slip, { strike: leaf.strike ?? undefined, held: leaf.held, seed: leaf.seed, head: leaf.head }, atlas));
  const stacks: Record<RoomName, Stack<HTMLCanvasElement>> = { kueche: stackOf(), heute: stackOf(), arbeit: stackOf(), gaming: stackOf() };
  /** Im Wagen heisst nicht weg: Der Zettel bleibt, wo er war. */
  const sameOrder = (slips: readonly Slip[], old: readonly Paper[]) => { const rank = new Map(old.map(({ slip }, n) => [slip.id, n])); return [...slips].sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999)); };
  let hopes: Set<string> | null = null;
  function refresh() {
    state = ahead(server, pending.map(({ call }) => call));
    stacks.heute.fill(state.today); stacks.gaming.fill(state.routines); stacks.kueche.fill(sameOrder([...state.shopping.open, ...state.shopping.cart], stacks.kueche.here));
    // Was man gerade aufgeschrieben hat, kommt nach vorn.
    if (hopes) for (const stack of Object.values(stacks)) { const fresh = stack.here.find(({ slip }) => !hopes!.has(slip.id)); if (fresh) { stack.show(fresh.slip.id); hopes = null; break; } }
    paintBoards();
  }

  // --- Tafeln ---
  const sheetFor: Record<BoardName, HTMLCanvasElement> = { liste: canvas(600, 800), monatK: canvas(720, 850), monatH: canvas(720, 850), woche: canvas(1200, 704), schirm: canvas(768, 365), fach: canvas(2, 2) };
  const fields: Record<BoardName, Field[]> = { liste: [], monatK: [], monatH: [], woche: [], schirm: [], fach: [] }, versions: Record<BoardName, number> = { liste: 0, monatK: 0, monatH: 0, woche: 0, schirm: 0, fach: 0 };
  let chosen: string | null = null, dragged: Dragged | null = null, listFrom = 0;
  const listed = () => [...state.shopping.open, ...state.shopping.cart];
  function paintBoard(name: BoardName) {
    if (name === "fach" || name === "schirm") return;
    if (name === "liste") { const list = sameOrder(listed(), stacks.kueche.here); if (listFrom >= list.length) listFrom = 0; fields.liste = paintList(sheetFor.liste, list, listFrom, state.shopping.status === "da" ? "Wir haben alles da." : state.shopping.reason, atlas); }
    else if (name === "woche") fields.woche = paintWeek(sheetFor.woche, state.now.day, mondayOf(state.now.day), slipsOn, atlas, dragged);
    else fields[name] = paintMonth(sheetFor[name], state, slipsOn, { band: name === "monatK" ? "#f0803c" : "#2f8fd8", chosen: board === name ? chosen : null, atlas });
    versions[name] += 1;
  }
  const paintBoards = () => (["liste", "monatK", "monatH", "woche"] as const).forEach(paintBoard);

  // --- Wo wir stehen ---
  let size = { width: 1, height: 1, wide: false }, world: World | null = null; const pace = new Pace(); let moving = false;
  const view = { place: ORDER.indexOf(first.room), goal: ORDER.indexOf(first.room), v: 0 }, near: Flat["near"] & Spring = { at: 0, goal: 0, v: 0 }, lean = { x: 0, y: 0, tx: 0, ty: 0, share: 0, seen: -1e9 };
  let board: BoardName | null = null, lastBoard: BoardName = "liste", entered = 0, time = 0, hush = 0, chosenLeaf: Paper | null = null, slack = 0, boardFor = 0, scrolled = -1e9;
  const close: Spring = { at: 0, v: 0 }, door: Spring = { at: 0, v: 0 }, pan = { at: 0, goal: 0 }, follow = { x: 0, y: 0, z: 0, head: TALL.stands, span: 1.5 };
  const room = (): RoomName => ORDER[clamp(Math.round(view.goal), 0, 3)], frame = () => ({ wide: size.wide, aspect: size.width / size.height });
  const lamps: Partial<Record<RoomName, boolean>> = {}, bright: Record<RoomName, number> = { kueche: 1, heute: 1, arbeit: 1, gaming: 1 };
  let hour = hourNow();
  const burns = (name: RoomName) => lamps[name] ?? paletteAt(hour).lamp > 0.4;

  // --- Damon ---
  const damon = new Resident(), easel = recall(), art = createCanvasOf(280, 344), paper = { sheet: canvas(560, 400), version: 0 };
  let plan: Plan = { spot: "platz", seconds: 5 }, painted = 0, before: SpotName[] = [], remarked = 0, quietFor = 0;
  const news = { list: [] as readonly Headline[], n: -1, loading: false, loaded: -1e9, aloud: wantsAloud() && canSpeak(), next: 0 };
  const situation = () => ({ room: room(), hour: hourNow(), painted: isPainted(easel), before, random: Math.random });
  /** Er geht etwas anderes tun. */
  function sets(next: Plan) {
    if (!hasSpot(room(), next.spot)) next = { spot: "platz", seconds: 20 };
    if (plan.spot === "zeitung" && next.spot !== "zeitung") quiet();
    before = [plan.spot, ...before].slice(0, 4); plan = next; painted = 0;
    if (startsNew(plan, isPainted(easel))) { easel.picture += 1; easel.seconds = 0; }
    damon.go(room(), plan.spot);
  }
  const sends = (spot: SpotName) => sets({ spot, seconds: spot === "platz" ? 20 : 240 });

  // --- Reden ---
  const speech = createSpeech(root, { onAnswer: (answer) => answered(answer), calm, topic: (answers) => topicOf(answers, state), motif: (slip) => paintMotif(slip, atlas) });
  let typing: { day?: string; routine?: boolean } | null = null;
  function says({ text, answers, story }: Talk) { quietFor = 0; speech.say(text, { answers, story }); }
  /** Ein Satz nebenbei. Er geht von selbst wieder; tippt man ihn an, geht es weiter. */
  function mentions(text: string, { answers = [], onTap, seconds = 0, story }: { answers?: readonly Answer[]; onTap?: () => void; seconds?: number; story?: Story } = {}) { const list = pages(text); speech.say(text, { answers, story, inside: answers.length > 0, onTap, seconds: seconds || readingTime(list[list.length - 1]) + 2 }); }
  function hushes() { speech.hush(); chosenLeaf = null; typing = null; placeholder(); if (board) says(aboutBoard(board, state, finePointer())); }
  const finePointer = () => matchMedia("(pointer: fine)").matches;
  /** Sagt etwas erst, wenn er dort ist, und nur, wenn inzwischen nichts anderes war. */
  function later(ms: number, act: () => void) { const mine = speech.count, where = room(); setTimeout(() => { if (!signal.aborted && mine === speech.count && where === room()) act(); }, ms); }
  const undoOf = ({ undo }: Said): Answer[] => (undo ? [{ label: "Rückgängig", call: { do: "undo", undo } }] : []);

  async function run(call: Call, { silent = false } = {}) {
    const entry = { call, done: false }; pending.push(entry); refresh();
    if (!silent) speech.hush(); chosenLeaf = null;
    if (call.do === "write" || call.do === "routine") hopes = new Set([...Object.values(stacks).flatMap((stack) => stack.here.map(({ slip }) => slip.id)), "…"]);
    const mine = speech.count, said = await bridge.run(call).catch((): Said => ({ ok: false, text: "Das hat nicht geklappt. Versuch es gleich noch einmal." }));
    if (signal.aborted) return;
    entry.done = true;
    if (!said.ok) { pending.splice(pending.indexOf(entry), 1); hopes = null; refresh(); }
    // Kommt kein neuer Stand, gilt nach einer Weile wieder der alte.
    else setTimeout(() => { const n = pending.indexOf(entry); if (n >= 0 && !signal.aborted) { pending.splice(n, 1); refresh(); } }, 6000);
    if (mine !== speech.count && said.ok && !said.replies) return;
    if (said.replies?.length) says({ text: said.text, answers: said.replies });
    else if (board && !silent) says({ text: said.text, answers: [...undoOf(said), BACK] });
    else if (!silent || !said.ok) mentions(said.text, { answers: undoOf(said) });
    else if (said.undo) mentions(said.text, { answers: undoOf(said) });
  }
  async function asks(text: string) {
    if (!state.talk.ready) return says({ text: state.talk.reason, answers: [{ label: "Alles klar", close: true }] });
    speech.think(); damon.rush = 1;
    const mine = speech.count; let grown = mine;
    const said = await bridge.ask(text, (soFar) => { if (signal.aborted || (speech.count !== mine && speech.count !== grown)) return; speech.grow(soFar); grown = speech.count; }).catch((): Said => ({ ok: false, text: "Da ist etwas dazwischengekommen. Frag mich gleich noch einmal." }));
    if (signal.aborted || (speech.count !== mine && speech.count !== grown)) return;
    says({ text: said.text, answers: [...(said.replies ?? []), ...undoOf(said), { label: "Danke", close: true }] });
  }

  function answered(answer: Answer) {
    if ("call" in answer) { const { call } = answer; if (call.do === "complete") { const leaf = stacks[room()].find(call.id); if (leaf && !board) return void finish(leaf); } return void run(call); }
    if ("href" in answer) return bridge.go(answer.href);
    if ("ask" in answer) { if (board) leave(); return void asks(answer.ask); }
    if ("room" in answer) { if (board) leave(); speech.hush(); return walk(ORDER.indexOf(answer.room)); }
    if ("close" in answer) return hushes();
    const { then } = answer;
    switch (then.act) {
      case "back": return board ? leave() : hushes();
      case "board": return holds(then.board);
      case "show": speech.hush(); stacks[room()].show(then.id); return;
      case "spot": speech.hush(); return sends(then.spot);
      case "say": return says(then.line);
      case "type": says(then.line); typing = { day: then.day, routine: room() === "gaming" }; if (then.text) field.value = then.text; field.focus(); return;
      case "dance": speech.hush(); sends("platz"); later(calm() ? 0 : 900, () => damon.play("tanzen")); return;
      case "picture": speech.hush(); return sets({ spot: "staffelei", seconds: 420 });
      case "news": return reads(then.step);
    }
  }

  // --- Zeitung ---
  async function fetchNews() {
    if (news.loading || performance.now() - news.loaded < 20 * 60_000) return;
    news.loading = true; const list = await bridge.news(); news.loading = false; news.loaded = performance.now();
    if (list.length > 0) { news.list = list; news.n = Math.min(news.n, list.length - 1); }
  }
  const headline = () => news.list[news.n] as Headline | undefined;
  function showPaper() { const one = headline(); paintPaper(paper.sheet, state.now.day, one ?? { title: "Köln am Morgen", source: "" }); paper.version += 1; }
  function readNext() {
    if (news.list.length === 0) return;
    news.n = (news.n + 1) % news.list.length; showPaper(); const one = headline()!, text = reading(one, true);
    const goesOn = () => { news.next = performance.now() + (news.aloud ? 1200 : 16_000); };
    mentions("", { story: storyOf(one, state.now.day), onTap: () => says(aboutHeadline(one, { aloud: news.aloud, canSpeak: canSpeak(), today: state.now.day })), seconds: readingTime(text) + 4 });
    news.next = performance.now() + 60_000; if (news.aloud) speak(text, goesOn); else goesOn();
  }
  function reads(step: "next" | "more" | "aloud" | "quiet" | "stop") {
    if (step === "aloud" || step === "quiet") { news.aloud = step === "aloud"; setAloud(news.aloud); if (!news.aloud) quiet(); }
    if (step === "stop") { quiet(); speech.hush(); return sets(nextPlan(situation())); }
    if (step === "aloud") { const one = headline(); if (one) { mentions(gist(one), { story: storyOf(one, state.now.day), onTap: () => says(aboutHeadline(one, { aloud: true, canSpeak: true, today: state.now.day })), seconds: 40 }); speak(one.text || one.title, () => { news.next = performance.now() + 1200; }); news.next = performance.now() + 60_000; } return; }
    if (step === "next") readNext(); else speech.hush();
  }

  // --- Ein Zettel ist erledigt ---
  const scraps = new Scraps(), flights: { sheet: HTMLCanvasElement; from: V3; to: V3; t: number }[] = [];
  function finish(leaf: Paper) {
    if (leaf.slip.done) return;
    const name = room(), at = placeOf(leaf, name), stack = stacks[name], n = stack.indexOf(leaf), next = stack.here.findIndex(({ slip }, k) => k > n && !slip.done);
    if (!calm()) scraps.burst([at.at[0], at.at[1] + at.high * 0.5, at.at[2] + 0.1], name === "gaming" ? 26 : 16);
    if (name === "kueche") { if (!calm()) flights.push({ sheet: paintMotif(leaf.slip, atlas), from: [at.at[0] + at.wide * 0.3, at.at[1] + 0.3, at.at[2] + 0.1], to: [(BASKET[0] + ROOMS.kueche) / 100, 0.3, BASKET[2] / 100], t: 0 }); }
    if (name === "gaming") damon.cheer = 1; else damon.play(name === "heute" && stack.here.every((one) => one === leaf || one.slip.done) ? "salto" : "hopst");
    void run({ do: "complete", id: leaf.slip.id }, { silent: true });
    if (next > 0) setTimeout(() => { if (room() === name && Math.round(stack.goal) === n) stack.goal = next; }, 900);
  }
  function placeOf(leaf: Paper, name: RoomName): Sheet { const stack = stacks[name]; return sheetOf(leaf, { rank: stack.indexOf(leaf) - stack.at, x0: ROOMS[name] / 100, wide: size.wide, hush, chosen: leaf === chosenLeaf, deep: name === "heute" ? 2 : 1, fade: (1 - ease(close.at, 0, 0.5)) * (1 - ease(near.at, 0.05, 0.5)) }); }

  // --- Tafeln heranholen ---
  function holds(name: BoardName) {
    board = lastBoard = name; chosen = null; chosenLeaf = null; listFrom = 0; near.goal = 0;
    const { spot, slides, wide } = BOARDS[name]; pan.at = pan.goal = slides ? ((new Date(`${state.now.day}T12:00:00Z`).getUTCDay() + 6) % 7 + 0.5 - 3.5) / 7 * (wide / 100) : 0;
    sends(spot); paintBoard(name); root.classList.add("wo-nah"); placeholder(); says(aboutBoard(name, state, finePointer()));
    if (name === "woche") damon.column = (new Date(`${state.now.day}T12:00:00Z`).getUTCDay() + 6) % 7;
  }
  function leave() { if (!board) return; const old = board; board = null; chosen = null; dragged = null; typing = null; root.classList.remove("wo-nah"); paintBoard(old); speech.hush(); placeholder(); plan = { ...plan, seconds: 14 }; }
  function placeholder() {
    const name = room(), kitchen = board === "liste" || board === "fach", text = board ? (kitchen ? ASKS.kueche : "Zum Beispiel: Kino Samstag 20 Uhr") : typing?.routine ? "Zum Beispiel: Dehnen" : ASKS[name];
    field.placeholder = text; field.setAttribute("aria-label", text); form.hidden = board === "schirm" || (kitchen || (!board && name === "kueche") ? state.shopping.status !== "da" : false);
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault(); const text = field.value.trim(), name = room(); if (!text) return;
    field.value = ""; field.blur(); const day = typing?.day ?? chosen ?? undefined; typing = null;
    if (name === "gaming" && !board) return says(newRoutine(text, state.now.day));
    if (state.talk.ready && !board && (name === "arbeit" || /\?\s*$/.test(text))) return void asks(text);
    const shopping = name === "kueche" && (!board || board === "liste" || board === "fach");
    void run({ do: "write", room: shopping ? "kueche" : "heute", text, ...(day && !shopping && { day }) });
  }, { signal });

  // --- Dinge ---
  const hinted = new Set<RoomName>(); let hovered: Thing | null = null;
  const project = (name: RoomName, x: number, y: number, z: number) => world!.project([(ROOMS[name] + x) / 100, y / 100, z / 100]);
  /** Ein Ring mit dem Pinsel um ein Ding: Da ist etwas zu holen. */
  function ring(one: Thing, delay = 0, stays = false) {
    const a = project(room(), one.l, one.b, one.z), b = project(room(), one.r, one.t, one.z), l = Math.max(8, a.x), r = Math.min(size.width - 8, b.x); if (r - l < 12) return;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path"); path.setAttribute("d", `M${loop((l + r) / 2, (a.y + b.y) / 2, ((r - l) / 2) * 1.14 + 6, (Math.abs(b.y - a.y) / 2) * 1.14 + 6).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`);
    path.setAttribute("pathLength", "1"); path.style.stroke = RINGS[room()]; path.style.animationDelay = `${delay}ms`; if (stays) path.classList.add("bleibt"); rings.append(path); if (!stays) setTimeout(() => path.remove(), delay + 2400);
  }
  /** Wo er auf dem Bild ist, in Pixeln. */
  function himBox() { const at = damon.here, top = world!.project([at[0], at[1] + damon.high, at[2]]), foot = world!.project([at[0], at[1] - (damon.sits ? 0.2 : 0), at[2]]), half = top.scale * (damon.act === "schlaeft" ? 0.8 : 0.5); return { l: top.x - half, r: top.x + half, t: top.y - 8, b: foot.y + 6 }; }
  /** Steht Damon davor? Dann zieht sich kein Ring quer über ihn. */
  function hides(one: Thing) { const a = project(room(), one.l, one.b, one.z), b = project(room(), one.r, one.t, one.z), him = himBox(); return him.l < b.x && him.r > a.x && him.t < a.y && him.b > b.y; }
  function under(one: Thing | null) { if (one === hovered) return; hovered = one; rings.querySelectorAll(".bleibt").forEach((old) => old.remove()); if (one && one.word !== "Fenster") ring(one, 0, true); }
  function shows(name: RoomName) { if (hinted.has(name)) return; setTimeout(() => { if (signal.aborted || room() !== name || board || near.goal || grip.kind || hinted.has(name)) return; hinted.add(name); THINGS[name].filter((one) => one.hint && !hides(one)).forEach((one, n) => ring(one, n * 260)); }, 2600); }
  function touch(x: number, y: number) {
    const one = near.at > 0.5 ? null : thingAt(room(), world!.ray(x, y));
    if (!one) { if (speech.open) hushes(); return; }
    if (speech.waits && one.word === "Fenster") return hushes();
    ring(one); const { deed } = one;
    if ("board" in deed) holds(deed.board); else if ("lamp" in deed) lamps[room()] = !burns(room()); else if ("talk" in deed) talk();
    else if ("plant" in deed) {
      sends("pflanze"); const thirsty = state.today.find(({ title, done }) => !done && /pflanze|gieß|blume/i.test(title));
      later(900, () => (thirsty ? says({ text: `„${thirsty.title}“ steht heute auf dem Plan. Ich gieß schon mal.`, answers: [{ label: "Hak es ab", call: { do: "complete", id: thirsty.id } }, { label: "Mach ich noch", close: true }] }) : mentions("Ein Schluck Wasser, dann geht's der gut.")));
    } else if ("easel" in deed) {
      const ready = isPainted(easel), name = PICTURE_NAMES[easel.picture % PICTURE_COUNT];
      if (ready) says({ text: `${name.charAt(0).toUpperCase()}${name.slice(1)} ist fertig. Soll ich ein neues Bild anfangen?`, answers: [{ label: "Ja, fang an", then: { act: "picture" } }, { label: "Lass es stehen", close: true }] });
      else { sends("staffelei"); plan.seconds = 420; later(900, () => mentions(`Das wird ${name}. ${easel.seconds / paintingTime(easel.picture) > 0.7 ? "Fast fertig." : "Dauert noch ein bisschen."}`)); }
    } else { sends(deed.spot); const line = AT_SPOT[deed.spot]; if (line && deed.spot !== "zeitung") later(900, () => mentions(line)); if (deed.spot === "zeitung") void fetchNews(); }
  }
  function talk() { if (room() === "arbeit" || room() === "gaming") sends("platz"); damon.cheer = 0; if (plan.spot === "zeitung" && damon.act === "zeitung" && headline()) return says(aboutHeadline(headline()!, { aloud: news.aloud, canSpeak: canSpeak(), today: state.now.day })); if (damon.act === "schlaeft") { sends("sofa"); later(1500, () => says(greeting(state, room()))); return; } says(greeting(state, room())); }

  // --- Von Zimmer zu Zimmer ---
  const buttons = ORDER.map((name, n) => {
    const one = element("button", "", doors); one.type = "button";
    for (const lit of [false, true]) { const sign = paintSign(atlas, ROOM_SIGNS[n], ROOM_COLORS[n], lit), dark = rimmed(sign, 4); sign.className = lit ? "an" : "aus"; dark.className = `${sign.className} rand`; one.append(sign, dark); }
    one.append(LABELS[name]); one.addEventListener("click", () => walk(n)); return one;
  });
  function walk(goal: number, quickly = false) {
    if (board) leave(); under(null); rings.replaceChildren(); const was = room(); view.goal = goal; const name = room();
    buttons.forEach((one, n) => one.setAttribute("aria-current", n === goal ? "true" : "false")); placeholder();
    if (name === was && !quickly) return;
    quiet(); speech.hush(); chosenLeaf = null; typing = null; before = []; plan = { spot: "platz", seconds: name === "arbeit" || name === "gaming" ? 40 : 7 }; damon.go(name, "platz"); shows(name); placeholder();
  }
  const tool = (label: string, act: () => void) => { const one = element("button", "", tools); one.type = "button"; one.setAttribute("aria-label", label); one.addEventListener("click", act); return one; };
  const nearer = tool("Näher zu Damon", () => { if (board) leave(); near.goal = near.goal ? 0 : 1; rings.replaceChildren(); }), rest = tool("Mehr", () => { if (board) leave(); says(more(state)); });
  let toolLook = "";
  function paintTools(light: boolean) { const look = `${near.goal} ${light}`; if (look === toolLook) return; toolLook = look; const color = light ? "#ffffff" : "#14131c"; const sign = (name: Parameters<typeof paintTool>[0]) => (near.goal ? rimmed(paintTool(name, color), 6) : paintTool(name, color)); nearer.replaceChildren(sign(near.goal ? "raum" : "naeher")); nearer.setAttribute("aria-label", near.goal ? "Ganzes Zimmer" : "Näher zu Damon"); rest.replaceChildren(sign("mehr")); }

  // --- Gesten ---
  const onPlane = (x: number, y: number) => {
    if (!board) return null; const { from, way } = world!.ray(x, y), { at: [bx, by, bz], wide, high, room: name } = BOARDS[board], far = (bz / 100 - from[2]) / way[2]; if (far <= 0) return null;
    return { u: ((from[0] + way[0] * far) * 100 - ROOMS[name] - bx) / wide + 0.5, v: 1 - ((from[1] + way[1] * far) * 100 - by) / high };
  };
  const slipAt = (x: number, y: number) => {
    const ray = world!.ray(x, y), name = room(); let best: { leaf: Paper; far: number } | null = null;
    for (const leaf of stacks[name].here) { const sheet = placeOf(leaf, name); if (sheet.fade < 0.5) continue; const at = hitSheet(sheet, ray); if (at && at.v < PAPER_TOP && (!best || at.far < best.far)) best = { leaf, far: at.far }; }
    return best?.leaf ?? null;
  };
  const himAt = (x: number, y: number) => { const { l, r, t, b } = himBox(); return x > l && x < r && y > t && y < b; };
  const quarterOf = (leaf: Paper, quarters: number) => { const minutes = clamp(Math.round(toMinutes(leaf.slip.time!) / 15) * 15 + quarters * 15, 6 * 60, 23 * 60 + 45); return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`; };
  const flat: Flat = {
    get size() { return size; }, view, near,
    get stack() { const stack = stacks[room()]; return { get at() { return stack.at; }, set at(to) { stack.at = to; scrolled = performance.now(); }, get goal() { return stack.goal; }, set goal(to) { stack.goal = to; scrolled = performance.now(); }, get count() { return stack.here.length; }, move(by: number) { stack.move(by); scrolled = performance.now(); } }; },
    get board() { return board ? { slack, turns: board === "liste" && listed().length > LIST_ROWS } : null; }, get pan() { return pan.goal; }, set pan(to) { pan.goal = to; },
    slipAt, himAt, onBoard: onPlane,
    onSlip(leaf, x, y) { const sheet = placeOf(leaf, room()), at = hitSheet({ ...sheet, wide: sheet.wide * 1.3, high: sheet.high * 3, at: [sheet.at[0], sheet.at[1] - sheet.high, sheet.at[2]] }, world!.ray(x, y)); return at && [clamp((at.u - 0.5) * 1.3 + 0.5, 0.02, 0.98), clamp(2 - at.v * 3, 0.3, 0.94)]; },
    fieldAt(x, y) { const at = onPlane(x, y); return at && board ? (fields[board].find(({ l, t, r, b }) => at.u >= l && at.u <= r && at.v >= t && at.v <= b) ?? null) : null; },
    columnAt: (u) => addDays(mondayOf(state.now.day), clamp(Math.floor(u * 7), 0, 6)),
    hover(x, y) { const leaf = slipAt(x, y), him = !leaf && himAt(x, y), one = leaf || him || near.at > 0.5 ? null : thingAt(room(), world!.ray(x, y)); under(one); return leaf ? "zettel" : him || one ? "ding" : "nichts"; },
    unhover() { under(null); rings.replaceChildren(); }, repaint: (leaf) => stacks[room()].repaint(leaf),
    get dragged() { return dragged; }, drag(to) { dragged = to; if (to && to.over < state.now.day) dragged = { ...to, over: to.from }; paintBoard("woche"); },
    walk: (goal) => walk(goal), finish, talk, touch,
    askAbout(leaf) { const stack = stacks[room()], n = stack.indexOf(leaf); if (Math.abs(n - stack.at) > 0.5) { stack.goal = n; scrolled = performance.now(); return; } chosenLeaf = leaf; says(aboutSlip(leaf.slip, room(), state.now)); },
    lift(leaf, quarters) { leaf.head = quarterOf(leaf, quarters); stacks[room()].repaint(leaf); scrolled = performance.now(); },
    settle(leaf, quarters) { const goal = quarterOf(leaf, quarters); leaf.head = undefined; stacks[room()].repaint(leaf); if (quarters !== 0 && goal !== leaf.slip.time) void run({ do: "schedule", id: leaf.slip.id, time: goal }); },
    press(target) {
      if (target.kind === "ware") { const { slip } = target; if (slip.done ? slip.can.includes("reopen") : slip.can.includes("done")) void run({ do: "cart", id: slip.id, cart: !slip.done }, { silent: true }).then(() => { if (board === "liste") says(aboutBoard("liste", state, finePointer())); }); return; }
      if (target.kind === "slip") return says(aboutPinned(target.slip, state.now));
      chosen = target.day; paintBoard(board!); says(aboutDay(target.day, slipsOn(target.day), state.calendar.find(({ day }) => day === target.day)?.holiday ?? null, state.now.day));
    },
    drop({ slip, over }) { void run({ do: "move", id: slip.id, day: over }); },
    page(by) { const count = Math.ceil(listed().length / LIST_ROWS); listFrom = ((((listFrom / LIST_ROWS + by) % count) + count) % count) * LIST_ROWS; paintBoard("liste"); },
    leave, hush: () => hushes(), look(x, y, mouse) { lean.tx = clamp((x / size.width) * 2 - 1, -1, 1); lean.ty = clamp((y / size.height) * 2 - 1, -1, 1); lean.seen = performance.now(); lean.share = mouse ? (size.wide ? 1 : 0.35) : 0; },
  };
  const grip = listen(stage, flat, signal, ({ target }) => target instanceof HTMLElement && target.matches("input, textarea, select, button, a"));

  // --- Bild für Bild ---
  function cameraNow(): Camera {
    const still = calm() ? 0 : 1, camera = cameraOf({ place: view.place, speed: view.v, near: near.at, him: [follow.x, follow.y, follow.z], head: follow.head, span: follow.span, x: lean.x * still, y: lean.y * still, entered }, frame());
    if (close.at < 0.0005) return camera;
    const { at, wide, high, room: name, slides } = BOARDS[lastBoard], there = beforeBoard({ at, wide, high, x0: ROOMS[name], slides: !!slides }, frame(), pan.at, { x: lean.x * still, y: lean.y * still });
    slack = there.slack; return between(camera, there.camera, close.at);
  }
  const specks: Speck[] = [];
  function step(dt: number) {
    if (!world) return;
    const now = performance.now(), fast = calm();
    time += dt; entered = Math.min(1, entered + dt / (fast ? 0.01 : 1.5));
    if (grip.kind !== "gehen" || near.goal) { const spring: Spring = { at: view.place, v: view.v }; pull(spring, view.goal, dt, fast ? 900 : 62, 0.96); view.place = spring.at; view.v = spring.v; } else view.v = mix(view.v, clamp(grip.speed * 3, -2, 2), 0.2);
    if (grip.kind !== "zwei") pull(near, near.goal, dt, fast ? 900 : 30); else near.v = 0;
    near.at = clamp(near.at, 0, 1);
    pull(close, board ? 1 : 0, dt, fast ? 900 : 46); close.at = clamp(close.at, 0, 1.02); if (!board && close.at < 0.002) close.at = close.v = 0;
    // Die Tür geht erst auf, wenn er am Griff steht. Kommt er von weit her, warten wir nicht ewig.
    boardFor = board ? boardFor + dt : 0;
    pull(door, board === "fach" && (damon.act === "oeffnet" ? damon.opens : boardFor > 4) ? 1 : 0, dt, fast ? 900 : 13, 0.85); door.at = Math.max(0, door.at); if (board !== "fach" && door.at < 0.002) door.at = door.v = 0; damon.door = door.at;
    pan.at += (pan.goal - pan.at) * (1 - Math.exp(-dt * 12)); const { edge } = grip; if (edge && slack > 0) { pan.goal = clamp(pan.goal + edge * dt * 1.1, -slack, slack); grip.redrag(); }
    for (const name of ORDER) stacks[name].step(dt, grip.kind === "zeit" && room() === name);
    hush += ((speech.waits ? 1 : 0) - hush) * (1 - Math.exp(-dt * 9)); if (hush < 0.002) hush = 0;
    const looking = now - lean.seen < 4000 ? 1 : 0; // Der Blick bleibt, wo die Maus ihn hingestellt hat. Steht sie, steht auch das Bild ganz still.
    for (const [axis, goal] of [["x", lean.tx * lean.share], ["y", lean.ty * lean.share]] as const) lean[axis] = Math.abs(goal - lean[axis]) < 0.003 ? goal : lean[axis] + (goal - lean[axis]) * (1 - Math.exp(-dt * 4));
    // Das Licht: so spät, wie es ist. Blättert man durch den Tag, geht die Sonne ein Stück mit.
    const { front } = stacks.heute, seen = room() === "heute" && now - scrolled < 5000 && front?.slip.time && !board ? toMinutes(front.head ?? front.slip.time) / 60 : hourNow();
    hour += (((((seen - hour) % 24) + 36) % 24) - 12) * (1 - Math.exp(-dt * 3)); hour = (hour + 24) % 24;
    // Das Licht rückt alle halbe Minute ein Stück weiter, so wenig, dass man es nicht sieht. Dazwischen bleibt der Raum liegen.
    const colors = paletteAt((Math.round(hour * 120) / 120) % 24), camera = cameraNow(), name = room();

    lives(dt, now, name, looking);
    trail(follow, { x: damon.at[0] + loose(damon.here[0] - damon.at[0]) + damon.span.aside, y: damon.at[1], z: damon.at[2] + loose(damon.here[2] - damon.at[2]), head: damon.high, span: damon.span.wide }, near.at > 0.01 ? 1 - Math.exp(-dt * (damon.act === "geht" ? 7 : 3.2)) : 1);

    // Was hängt und schwebt. Gezeigt wird, was nah genug ist, auch im Zimmer nebenan.
    const sheets: Sheet[] = [], here = (camera.eye[0] * 100 - ROOMS.kueche) / 800, seenFrom = size.wide ? 1.6 : 1, visible = (each: RoomName) => Math.abs(ORDER.indexOf(each) - here) < seenFrom;
    for (const each of ORDER) if (Math.abs(ORDER.indexOf(each) - view.place) < 0.95) for (const leaf of stacks[each].leaves) { const sheet = placeOf(leaf, each); if (sheet.fade > 0.01) sheets.push(sheet); }
    const pin = (each: RoomName, [x, y, z]: V3, wide: number, high: number, picture: HTMLCanvasElement, version: number, extra: Partial<Sheet> = {}) => sheets.push({ at: [(x + ROOMS[each]) / 100, y / 100, z / 100], yaw: 0, tip: 0, wide: wide / 100, high: high / 100, bend: 0, blow: 0, phase: 1, pop: 0, fade: 1, picture, version, ...extra });
    if (visible("heute")) { art.show(progressAt(easel.picture, easel.seconds)); const [x, y, z] = onPicture(0.5, 1, 1); pin("heute", [x * 100, y * 100, z * 100], PICTURE.wide, PICTURE.high, art.sheet, art.version, { yaw: EASEL_YAW }); }
    for (const each of ["liste", "monatK", "monatH", "woche"] as const) { const { at, wide, high, room: where } = BOARDS[each]; if (visible(where)) pin(where, at, wide, high, sheetFor[each], versions[each]); }
    if (visible("gaming")) { const beat = Math.floor(time * 10); if (beat !== versions.schirm) { versions.schirm = beat; paintScreen(sheetFor.schirm, state, time); } pin("gaming", [SCREEN.x, SCREEN.y, SCREEN.z], SCREEN.wide, SCREEN.high, sheetFor.schirm, beat, { bend: SCREEN.bend / 100, screen: true }); }
    for (const flight of flights) { flight.t += dt / 0.75; const t = clamp(flight.t, 0, 1), e = t * t * (3 - 2 * t), s = 0.42 - 0.12 * t; sheets.push({ at: [mix(flight.from[0], flight.to[0], e), mix(flight.from[1], flight.to[1], e) + 1.5 * Math.sin(Math.PI * t) * (1 - 0.35 * t), mix(flight.from[2], flight.to[2], e)], yaw: 0, tip: 0, roll: -2.4 * t, wide: s, high: s, bend: 0, blow: 0, phase: 0, pop: 0, fade: 1 - ease(t, 0.94, 1), picture: flight.sheet, version: 1 }); }
    flights.splice(0, flights.length, ...flights.filter(({ t }) => t < 1));

    specks.length = 0; scraps.step(dt, specks); if (colors.sunny > 0.5 && !fast) dust(specks, camera.eye[0], time, colors.disc);
    for (const each of ORDER) { const goal = (each === "heute" || each === "arbeit") && colors.lamp > 0.2 ? (burns(each) ? 1.04 : mix(1, 0.62, colors.lamp)) : 1; bright[each] += (goal - bright[each]) * (1 - Math.exp(-dt * 9)); if (Math.abs(goal - bright[each]) < 0.004) bright[each] = goal; }
    for (const [each, x, y, z] of [["heute", 2.02, 2.56, -3.4], ["arbeit", -2.06, 1.6, -2.05]] as const) if (burns(each) && visible(each)) glow(specks, [x + ROOMS[each] / 100, y, z], 0.45 + 0.55 * colors.lamp);

    const { at, size: scale, scene, props, sheets: carried, half } = damon.show(paper, specks), parts = visible("kueche") ? [{ room: 0, name: "tuer", model: chain(move((ROOMS.kueche + FRIDGE.right - 1) / 100, FRIDGE.foot / 100, FRIDGE.front / 100), turn(0, 1.7 * door.at, 0)) }] : [];
    for (const { name, act, room: where, at: [x, y, z], turned } of RESTS) if (visible(where) && !damon.has(act)) parts.push({ room: ORDER.indexOf(where), name, model: chain(move((x + ROOMS[where]) / 100, y / 100, z / 100), turn(...turned), stretch(SIZE, SIZE, SIZE)) });
    sheets.push(...carried);
    moving = world.draw({ motion: pace.part, parts, light: ORDER.map((each) => bright[each]), camera, palette: colors, time, drawn: ease(entered, 0.05, 1) * 1.02, sheets, specks, figure: { at, size: scale, scene, props, half } });
    letters(colors, name);
    place(dt);
  }

  /** Damon wohnt hier: Er sucht sich etwas zu tun und bleibt lange dabei. Redet man mit ihm, hört er zu. */
  function lives(dt: number, now: number, name: RoomName, looking: number) {
    const face = world!.project(damon.mouth), away = near.goal === 0 && (face.x < -size.width * 0.25 || face.x > size.width * 1.25);
    damon.speaks = speech.speaking; damon.listens = (speech.waits || speech.speaking) && !board && !(damon.act === "zeitung" && !speech.waits);
    damon.gaze = speech.open ? { x: 0, y: -0.1 } : looking && lean.share ? { x: clamp((((lean.tx + 1) / 2) * size.width - face.x) / 260, -1, 1), y: clamp((((lean.ty + 1) / 2) * size.height - face.y) / 320, -1, 1) } : { x: 0, y: 0 };
    const idle = !speech.waits && !grip.kind && !board && !damon.busy; quietFor = speech.open || grip.kind ? 0 : quietFor + dt;
    if (idle) plan.seconds -= dt;
    if (damon.paints && !isPainted(easel)) {
      easel.seconds += dt; painted += dt;
      if (isPainted(easel)) { plan.seconds = Math.min(plan.seconds, 9); if (!speech.open) mentions(`Fertig, ${PICTURE_NAMES[easel.picture % PICTURE_COUNT]}! Das lass ich jetzt erst mal trocknen.`); }
      if (painted > 15) { painted = 0; keep(easel); }
    }
    { const { u, v, on, dips } = progressAt(easel.picture, easel.seconds); damon.stroke = { u, v, on, dips }; }
    if (idle && plan.seconds <= 0) sets(nextPlan(situation()));
    // Wird durchgestrichen, schaut er her.
    if (damon.act === "zeitung" && damon.since > 1.5) { void fetchNews(); if (news.n < 0 && paper.version === 0) showPaper(); if (!speech.open && !board && now > news.next && news.list.length > 0) readNext(); }
    // Ab und zu fällt ihm von selbst etwas ein.
    if (quietFor > 150 && idle && damon.act !== "schlaeft" && damon.act !== "zeitung" && remarked < state.remarks.length) remarks();
    const count = Math.max(1, Math.round(dt * 60)); for (let n = 0; n < count; n += 1) damon.step(dt / count, { hidden: away && damon.act === "geht", hurry: Math.abs(view.place - view.goal) > 0.1 });
  }
  /** Seine nächste Bemerkung, nebenbei. Tippt man sie an, kommen die Antworten. */
  function remarks() { const n = remarked, one = state.remarks[n]; if (!one) return; remarked += 1; mentions(one.text, { onTap: one.replies.length > 0 ? () => says(aboutRemark(state, n)!) : undefined, seconds: readingTime(one.text) + 7 }); }

  /** Die Schrift über dem Bild: weiss auf einer dunklen Decke, Tusche auf einer hellen. So hell ist jede Decke am Tag. */
  const LID = { kueche: [195, 107, 49], heute: [103, 164, 204], arbeit: [26, 97, 74], gaming: [28, 21, 69] } as const, { bright: DAY, shade: DAY_SHADE } = paletteAt(12);
  const shine = (name: RoomName, { bright }: ReturnType<typeof paletteAt>) => LID[name].reduce<number>((sum, value, n) => sum + [0.2126, 0.7152, 0.0722][n] * ((value / 255) * (bright[n] / DAY[n])) ** 2.2, 0);
  /** Oben die Zahl und was sie sagt. Zu sehen sind die Stücke, vorgelesen wird der ganze Satz. */
  const words = { big: element("b", "wo-zahl", caption), top: element("span", "wo-zahl-was", caption), low: element("span", "wo-zahl-dazu", caption), spoken: element("span", "nur-vorlesen", caption) };
  for (const part of [words.big, words.top, words.low]) part.setAttribute("aria-hidden", "true");
  let styled = "", titled: { state: typeof state; name: RoomName } | null = null;
  function titles(name: RoomName) { if (titled?.state === state && titled.name === name) return; titled = { state, name }; const title = titleOf(name, state); for (const key of ["big", "top", "low", "spoken"] as const) words[key].textContent = title[key]; caption.classList.toggle("wo-ohne", title.big === ""); }
  function letters(colors: ReturnType<typeof paletteAt>, name: RoomName) {
    root.classList.toggle("wo-dran", near.goal > 0.5 && !board);
    const i = clamp(Math.floor(view.place), 0, 2), t = clamp(view.place - i, 0, 1), ground = { kueche: 0, heute: 0, arbeit: 0, gaming: 1 } as const;
    const roof = (at: RoomName) => (shine(at, colors) < 0.19 ? 1 : 0), dark = mix(roof(ORDER[i]), roof(ORDER[i + 1]), ease(t, 0.3, 0.7)), tone = [16, 13, 22].map((value) => Math.round(mix(value, 255, dark)));
    // Ein schmaler Rand in der Farbe der Decke, eine Spur weiter weg von der Schrift: So bleibt sie auch über den Balken zu lesen.
    const lid = (at: RoomName) => LID[at].map((value, n) => value * Math.max(colors.bright[n] / DAY[n], colors.shade[n] / DAY_SHADE[n]) * bright[at]), beside = lid(ORDER[i + 1]), rim = lid(ORDER[i]).map((value, n) => Math.round(Math.min(255, mix(mix(value, beside[n], ease(t, 0.3, 0.7)), 255 * (1 - dark), 0.07))));
    const night = clamp((0.9 - colors.bright[0]) * 5, 0, 1), floor = Math.max(night, mix(ground[ORDER[i]], ground[ORDER[i + 1]], ease(t, 0.3, 0.7))) > 0.5;
    titles(name);
    const style = `${tone.join()} ${rim.join()} ${floor} ${ORDER.map((_, n) => (1 - ease(Math.abs(view.place - n), 0, 1)).toFixed(2)).join()}`;
    if (style !== styled) { styled = style; root.style.setProperty("--wand", `rgb(${tone.join()})`); root.style.setProperty("--decke", `rgb(${rim.join()})`); root.style.setProperty("--boden", floor ? "#ffffff" : "#14131c"); buttons.forEach((one, n) => one.style.setProperty("--nah", (1 - ease(Math.abs(view.place - n), 0, 1)).toFixed(3))); }
    paintTools(tone[0] + tone[1] + tone[2] > 380);
  }
  /** Die Blase sitzt an seinem Mund, auch wenn er geht oder wir näher kommen. */
  function place(dt: number) {
    if (!speech.open) return;
    const mouth = world!.project(damon.mouth), top = world!.project([damon.here[0], damon.at[1] + damon.high, damon.here[2]]), behind = mouth.depth < 0.1 || (board !== null && close.at > 0.5);
    speech.place(behind ? null : { x: mouth.x, y: mouth.y, top: damon.act === "schlaeft" ? mouth.y - 51 * SIZE * mouth.scale : top.y + 16 * SIZE * top.scale, half: 51 * SIZE * mouth.scale }, { width: size.width, height: size.height - (speech.height ? speech.height + 90 : 0), top: board ? (size.wide ? 14 : 26) : size.wide ? 84 : 138, fixed: board !== null }, dt);
  }

  // --- Der Takt ---
  let last = 0, raf = 0, odd = false, touched = performance.now(), saving = matchMedia("(pointer: coarse)").matches;
  // Auf dem Handy am Kabel und am PC läuft es immer voll.
  if (saving) void (navigator as { getBattery?: () => Promise<{ charging: boolean } & EventTarget> }).getBattery?.().then((battery) => { const look = () => { saving = !battery.charging; }; look(); battery.addEventListener("chargingchange", look, { signal }); }).catch(() => {});
  root.addEventListener("pointerdown", () => { touched = performance.now(); }, { signal, capture: true });
  function beat(now: number) {
    raf = requestAnimationFrame(beat);
    if (document.hidden) { last = now; return; }
    // Schaut man nur zu, genügt jedes zweite Bild: Das schont den Akku.
    const idle = saving && now - touched > 30_000 && damon.act !== "geht" && !speech.speaking; odd = !odd; if (odd && idle && now - last < 20) return;
    if (!idle && entered >= 1 && pace.note(now - last, moving)) resize();
    const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now; step(dt);
  }
  function resize() { const width = host.clientWidth || innerWidth, height = host.clientHeight || innerHeight; size = { width, height, wide: width / height > 1 }; root.classList.toggle("wo-quer", size.wide); world?.resize(width, height, Math.min(devicePixelRatio || 1, size.wide ? 1.5 : 2.25) * pace.sharp); }
  addEventListener("resize", resize, { signal });
  addEventListener("pagehide", () => keep(easel), { signal }); document.addEventListener("visibilitychange", () => { if (document.hidden) { keep(easel); quiet(); } }, { signal });
  const build = () => createWorld(stage, city, buildRooms(), PLAN, { ...Object.fromEntries(Object.entries(HELD).map(([name, make]) => [name, make()])), ...buildParts() });
  stage.addEventListener("webglcontextlost", (event) => { event.preventDefault(); world = null; }, { signal }); stage.addEventListener("webglcontextrestored", () => { world = build(); resize(); }, { signal });

  const stop = () => { life.abort(); cancelAnimationFrame(raf); keep(easel); quiet(); speech.hush(); stage.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext(); root.remove(); };
  await new Promise(requestAnimationFrame);
  world = build();
  if (!world) { stop(); throw new Error("WebGL fehlt"); }
  refresh(); showPaper(); paper.version = 0; world.warm([...Object.values(stacks).flatMap((stack) => stack.here.map((leaf) => leaf.paper)), sheetFor.liste, sheetFor.monatK, sheetFor.monatH, sheetFor.woche]);
  resize();

  // --- Anfang: Er ist schon mitten in etwas ---
  plan = planOnEntry(situation()); damon.put(room(), hasSpot(room(), plan.spot) ? plan.spot : "platz"); [follow.x, follow.y, follow.z] = damon.at; follow.head = damon.high;
  { const { heute } = stacks, due = state.focus ?? state.due ?? heute.here.find(({ slip }) => !slip.done)?.slip.id; if (due) { heute.show(due); heute.at = heute.goal; } }
  walk(ORDER.indexOf(first.room)); wait.remove(); root.classList.add("wo-da");
  last = performance.now(); raf = requestAnimationFrame(beat); shows(room());
  later(1700, () => {
    const wanted = state.focus && [...stacks.heute.here].find(({ slip }) => slip.id === state.focus);
    if (wanted && room() === "heute") { chosenLeaf = wanted; says(aboutSlip(wanted.slip, "heute", state.now)); } else if (room() === "heute") { remarked = 0; if (state.remarks.length > 0) remarks(); else damon.play("winken"); }
  });

  if (process.env.NODE_ENV !== "production") Object.assign(window, { probe: { pace, lean, get light() { return { hour, bright }; }, damon, view, near, follow, stacks, speech, easel, news, flat, step, walk, sends, sets, holds, leave, says, mentions, lamps, answered, fields, get plan() { return plan; }, get state() { return state; }, get board() { return board; }, get size() { return size; }, sheetAt: (n: number) => { const leaf = stacks[room()].here[n], s = placeOf(leaf, room()), p = world!.project([s.at[0], s.at[1] + s.high * 0.35, s.at[2]]); return [p.x, p.y]; }, thing: (word: string) => { const one = THINGS[room()].find((each) => each.word === word)!, p = project(room(), (one.l + one.r) / 2, (one.b + one.t) / 2, one.z); return [p.x, p.y]; }, fieldAt: (n: number) => { const f = fields[board!][n], { at, wide, high, room: where } = BOARDS[board!], p = project(where, at[0] + ((f.l + f.r) / 2 - 0.5) * wide, at[1] + (1 - (f.t + f.b) / 2) * high, at[2]); return [p.x, p.y]; }, setHour: (to: number | null) => { const h = to; if (h !== null) { server = { ...server, now: { ...server.now, time: `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}` } }; arrived = performance.now(); hour = h; } } } });

  return {
    update(next) { server = next; arrived = performance.now(); for (let n = pending.length - 1; n >= 0; n -= 1) if (pending[n].done) pending.splice(n, 1); if (remarked > next.remarks.length) remarked = next.remarks.length; refresh(); placeholder(); },
    show(name) { walk(ORDER.indexOf(name)); },
    stop,
  };
};

