import { chain, clamp, ease, move, point, stretch, turn, type M4, type V3 } from "@/figur3d/mathe";
import { sameArticle } from "@/lib/essen";
import { goalLine, newGoals, type Football } from "@/lib/fussball-regeln";
import { PLAIN, type Slot } from "@/lib/hobby-regeln";
import { broadcastLine, broadcastOf, coloursOf, isOnAir, type Broadcast } from "@/lib/spieltag";
import { mealWish } from "@/lib/essen-verstehen";
import { addDays, mondayOf, toMinutes } from "@/lib/zeit";
import { createTray } from "@/wohnung/ablage";
import { hasSpot, Resident, SIZE, TALL } from "@/wohnung/bewohner";
import { PAGE } from "@/wohnung/blatt";
import { NAMEPLATES, SCREEN_BIG, SCREENS_SIDE } from "@/wohnung/moebel-projekte";
import { canvas, createAtlas, rimmed, type Atlas } from "@/wohnung/bilder";
import { paintMotif } from "@/wohnung/bogen";
import { BEYOND, BOARDS, nearestBelow, THINGS, thingAt, thingBelow, wayClear, type Thing } from "@/wohnung/dinge";
import { createMealPlan } from "@/wohnung/essensplan";
import { planCamera } from "@/wohnung/essensplan-kamera";
import { MENU, MENU_SHEET, paintMenu } from "@/wohnung/essensplan-tafel";
import { createCanvasOf, PICTURE_COUNT, PICTURE_NAMES, paintingTime, progressAt } from "@/wohnung/gemaelde";
import { listen, type Flat } from "@/wohnung/gesten";
import { broadcastKey, paintBroadcast } from "@/wohnung/fernsehbild";
import { paintCovers } from "@/wohnung/hobby-bilder";
import { createBigPaper } from "@/wohnung/grosse-zeitung";
import { Pace } from "@/wohnung/guete";
import { anchorAt, beforeBoard, between, cameraOf, loose, shiftTo, trail, type Zoom } from "@/wohnung/kamera";
import { GROUPS, HOUSE, inGroup, furniturePoint, ORDER, rayInRoom, roomAt, roomOf, sameRow, standing, STANDS, storeysOf, wallsOf } from "@/wohnung/lageplan";
import { createMarks, type Box } from "@/wohnung/marken";
import { askedLately, isPainted, keep, noteAsked, recall, setAbove, setAloud, wantsAbove, wantsAloud } from "@/wohnung/merken";
import { BAG, buildParts, EASEL_YAW, FRIDGE, HELD, NOOK, onPicture, PICTURE, PLAY, RESTS, ROOM, SCREEN, TELLY, TELLY_PICTURE, TV, TV_PICTURE, type RoomName } from "@/wohnung/moebel";
import { SLOTS } from "@/wohnung/moebel-hobby";
import { brush, loop } from "@/wohnung/pinsel";
import { roomToTalk, seatOf } from "@/wohnung/post-kamera";
import { paintShelfSigns } from "@/wohnung/post-schilder";
import { paintDay } from "@/wohnung/arbeitstafel";
import { createDayDesk, dayTitle, spotOf, timedOf } from "@/wohnung/arbeitstisch";
import type { Mount } from "@/wohnung/heim";
import { createPostDesk } from "@/wohnung/posttisch";
import { createWorkScreens, paintNameplates } from "@/wohnung/projekt-schirme";
import { createSpeech } from "@/wohnung/rede";
import { scarfOf } from "@/wohnung/schal";
import { glimpses } from "@/wohnung/sicht";
import { topicOf } from "@/wohnung/sinn";
import { Games } from "@/wohnung/spielzimmer";
import { LIST_ROWS, paintList, paintMonth, paintPaper, paintScreen, paintSign, paintWeek, titleOf, type Dragged, type Field } from "@/wohnung/tafeln";
import { nextPlan, planOnEntry, startsNew, type Plan, type SpotName } from "@/wohnung/tagesablauf";
import { dust, glow, Scraps } from "@/wohnung/teilchen";
import type { Call, Headline, MealPlace, Said, Slip, TrayView } from "@/wohnung/vertrag";
import { ahead } from "@/wohnung/vorgriff";
import { canSpeak, quiet, speak } from "@/wohnung/vorlesen";
import { CITY_AT, createWorld, lensOf, paletteAt, type Camera, type Sheet, type Speck, type World } from "@/wohnung/welt";
import { aboutBoard, aboutDay, aboutHeadline, aboutPinned, aboutRemark, aboutShelf, aboutWork, AT_SPOT, BACK, gist, greeting, more, newRoutine, pages, reading, readingTime, storyOf, type Answer, type BoardName, type Story, type Talk } from "@/wohnung/worte";
import { paintTool, ROOM_COLORS, ROOM_SIGNS } from "@/wohnung/zeichen";
import { aboveCamera, heightsFrom } from "@/wohnung/oben";
import { ways } from "@/wohnung/wege";
import { workSeat } from "@/wohnung/werk-kamera";
import { createWorkDesk, NEAR, waitingTitle } from "@/wohnung/werktisch";
import { hitsPaper, paperWish } from "@/wohnung/zeitungsseiten";
import { buildRooms } from "@/wohnung/zimmer";

/**
 * Damons Wohnung: Hier kommt alles zusammen. Ein Stand von der App, die Zimmer
 * aus dem Hausplan (`lageplan.ts`), der Platz für die Zettel (`ablage.ts`), Tafeln, Damon und was er sagt. Gezeichnet wird Bild für Bild; was
 * geschieht, läuft immer über `run` zurück in die App.
 */
const ASKS: Record<RoomName, string> = { kueche: "Was fehlt?", heute: "Was steht an?", arbeit: "Was ist zu tun?", gaming: "Was hast du vor?", post: "Sag was zu Damon", projekte: "Sag was zu Damon" };
/** Das Licht in Zimmern, die am Tag immer gleich aussehen sollen, gibt es nicht: Überall ist es so spät, wie es ist. */
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const WALLS = wallsOf(HOUSE), STOREYS = storeysOf(HOUSE), each = <T>(make: (name: RoomName) => T) => Object.fromEntries(ORDER.map((name) => [name, make(name)])) as Record<RoomName, T>;
/** Hat dieses Zimmer eine Lampe zum Anknipsen? */
const LAMPS = ORDER.filter((name) => THINGS[name].some(({ deed }) => "lamp" in deed));
/** Eine Feder: zieht einen Wert ans Ziel, ohne zu ruckeln. */
type Spring = { at: number; v: number };
function pull(spring: Spring, goal: number, dt: number, force: number, damp = 1) { const brake = 2 * Math.sqrt(force) * damp; for (let n = 0; n < 3; n += 1) { spring.v += ((goal - spring.at) * force - brake * spring.v) * (dt / 3); spring.at += spring.v * (dt / 3); } if (Math.abs(goal - spring.at) < 3e-4 && Math.abs(spring.v) < 4e-3) { spring.at = goal; spring.v = 0; } }

const loadPicture = (source: string) => new Promise<HTMLImageElement>((done, fail) => { const one = new Image(); one.onload = () => void one.decode().then(() => done(one), () => done(one)); one.onerror = () => fail(new Error(`${source} fehlt`)); one.src = source; });
const element = <T extends keyof HTMLElementTagNameMap>(tag: T, name: string, parent: HTMLElement) => { const one = document.createElement(tag); one.className = name; parent.append(one); return one; };

export const mount: Mount = async (host, first, bridge) => {
  const life = new AbortController(), { signal } = life, motion = matchMedia("(prefers-reduced-motion: reduce)"), calm = () => motion.matches;
  // --- Was auf der Seite liegt ---
  const root = element("div", "wo", host), stage = element("canvas", "wo-raum", root);
  stage.setAttribute("role", "img"); stage.setAttribute("aria-label", "Damons Wohnung. Mit den Pfeiltasten links und rechts gehst du durch die Zimmer, mit hoch und runter schiebst du die Zettel, mit Plus und Minus näher heran und wieder weg.");
  const head = element("div", "wo-kopf", root), doors = element("nav", "wo-zimmer", head), caption = element("p", "wo-zeile", head), tools = element("div", "wo-werkzeug", head);
  doors.setAttribute("aria-label", "Zimmer");
  const form = element("form", "wo-sag wo-zettel", root), field = element("input", "", form), wait = element("p", "wo-warte", root);
  form.autocomplete = "off"; field.type = "text"; field.enterKeyHint = "send"; field.maxLength = 500; wait.textContent = "Moment, ich mach auf.";

  const [city, motifs, signs] = await Promise.all([loadPicture("/wohnung/koeln.webp"), loadPicture("/wohnung/motive.webp"), loadPicture("/wohnung/zeichen.webp"), document.fonts.load('800 40px "Schibsted Grotesk Variable"'), document.fonts.load('600 40px "Schibsted Grotesk Variable"')]);
  const atlas: Atlas = createAtlas(motifs, signs), shelfSigns = paintShelfSigns(), covers = paintCovers(), nameplates = paintNameplates(), screens = createWorkScreens();

  // --- Der Stand ---
  let server = first, state = first, arrived = performance.now();
  const pending: { call: Call; done: boolean }[] = [];
  /** Wie spät es ist, in Stunden; zwischen zwei Ständen läuft die Uhr weiter. */
  const hourNow = () => (toMinutes(server.now.time) / 60 + (performance.now() - arrived) / 3_600_000) % 24;
  /** An der Woche im Arbeitszimmer hängt nur Arbeit, an den Kalendern alles andere. */
  const slipsOn = (day: string, work = false): readonly Slip[] => (state.calendar.find((entry) => entry.day === day)?.slips ?? []).filter(({ area }) => (area === "work") === work);

  /** Im Wagen heisst nicht weg: Auf der Tafel bleibt jede Ware, wo sie war. */
  let lain: readonly string[] = [];
  const listed = (): Slip[] => { const rank = new Map(lain.map((id, n) => [id, n])); return [...state.shopping.open, ...state.shopping.cart].sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999)); };
  /** Alles, was irgendwo liegen kann. */
  const everything = (): Slip[] => [...state.today, ...state.shopping.open, ...state.shopping.cart, ...state.routines, ...state.later, ...state.calendar.flatMap(({ slips }) => slips)];
  let hopes: Set<string> | null = null;
  function refresh() {
    state = ahead(server, pending.map(({ call }) => call)); lain = listed().map(({ id }) => id); tray.tells({ state });
    // Was man gerade aufgeschrieben hat, soll zu sehen sein. Eine neue Routine kommt doppelt an: als Routine und als Aufgabe von heute.
    if (hopes) { const fresh = everything().filter(({ id }) => !hopes!.has(id)), one = fresh.find(({ id }) => id.startsWith("routine:") === (room() === "gaming")) ?? fresh[0]; if (one) { if (!(room() === "arbeit" && pult.plans && timedOf(slipsOn(state.now.day, true)).some(({ id }) => id === one.id))) finds(one.id, false); hopes = null; } }
    pult.brings(timedOf(slipsOn(state.now.day, true))); paintBoards();
  }

  // --- Tafeln ---
  const sheetFor: Record<BoardName, HTMLCanvasElement> = { liste: canvas(600, 800), monatK: canvas(720, 850), woche: canvas(1200, 704), schirm: canvas(768, 365), fach: canvas(2, 2) };
  const fields: Record<BoardName, Field[]> = { liste: [], monatK: [], woche: [], schirm: [], fach: [] }, versions: Record<BoardName, number> = { liste: 0, monatK: 0, woche: 0, schirm: 0, fach: 0 };
  /** Was Damon spielt, am Rechner und am Fernseher. Auf dem grossen Schirm liegt sonst die Serie; `series` sagt, wie weit sie davor ist (0 bis 1). */
  const games = new Games(), serie = canvas(768, 365), television = canvas(768, 365); let series = 1, drawn = "";
  let chosen: string | null = null, dragged: Dragged | null = null, listFrom = 0;
  function paintBoard(name: BoardName) {
    if (name === "fach" || name === "schirm") return;
    if (name === "liste") { const list = listed(); if (listFrom >= list.length) listFrom = 0; fields.liste = paintList(sheetFor.liste, list, listFrom, state.shopping.status === "da" ? "Wir haben alles da." : state.shopping.reason, atlas); }
    else if (name === "woche" && pult.plans) { paintDay(sheetFor.woche, pult.scene!); fields.woche = []; }
    else if (name === "woche") fields.woche = paintWeek(sheetFor.woche, state.now.day, mondayOf(state.now.day), (day) => slipsOn(day, true), atlas, dragged);
    else fields[name] = paintMonth(sheetFor[name], state, slipsOn, { band: "#f0803c", chosen: board === name ? chosen : null, atlas });
    versions[name] += 1;
  }
  const paintBoards = () => (["liste", "monatK", "woche"] as const).forEach(paintBoard);

  // --- Wo wir stehen ---
  let size = { width: 1, height: 1, wide: false }, world: World | null = null; const pace = new Pace(); let moving = false;
  const began = Math.max(0, ORDER.indexOf(/[?&]ort=essen/.test(location.search) ? "kueche" : first.room)), view = { place: began, goal: began, v: 0, rooms: ORDER.length }, near: Flat["near"] & Spring = { at: 0, goal: 0, v: 0 }, lean = { x: 0, y: 0, tx: 0, ty: 0, share: 0, seen: -1e9 };
  /** Von schräg oben: 0 im Zimmer, 1 darüber. `whole` zieht auf, bis die ganze Wohnung im Bild ist. */
  const above = { at: 0, v: 0, goal: wantsAbove() ? 1 : 0 }, whole = { at: 0, v: 0, goal: 0 };
  /** Eine andere Etage als die, auf der wir sind: Die sieht man nur von oben. `cuts` zählt, wie oft plötzlich etwas anderes da war, und `stood` ist, wovor wir zuletzt standen. */
  let level: number | null = null, cuts = 0, stood = "";
  const zoom: Flat["zoom"] = {
    get at() { return near.at > 0.001 || near.goal ? near.at : -whole.at; }, set at(to) { near.at = clamp(to, 0, 1); whole.at = clamp(-to, 0, 1); },
    get goal(): Zoom { return near.goal ? 1 : above.goal && whole.goal ? -1 : 0; }, get least(): Zoom { return above.goal ? -1 : 0; },
    to(goal) { near.goal = goal === 1 ? 1 : 0; whole.goal = goal === -1 && above.goal ? 1 : 0; if (goal === 1) level = null; },
  };
  let board: BoardName | null = null, lastBoard: BoardName = "liste", entered = 0, time = 0, slack = 0, boardFor = 0;
  const close: Spring = { at: 0, v: 0 }, door: Spring = { at: 0, v: 0 }, pan = { at: 0, goal: 0 }, follow = { x: 0, y: 0, z: 0, head: TALL.stands, span: 1.5, round: 0 };
  /** Läuft ein Spiel, rücken wir hochkant zur Seite, bis der Fernseher ganz im Bild ist. */ const telly: Spring = { at: 0, v: 0 }, showsMatch = () => room() === "gaming" && !!match.show && plan.spot === "anpfiff";
  const room = (): RoomName => ORDER[clamp(Math.round(view.goal), 0, ORDER.length - 1)], /** Die Etage, die man sieht. */ storey = () => level ?? anchorAt(view.place).room.storey, frame = () => ({ wide: size.wide, aspect: size.width / size.height });
  const lamps: Partial<Record<RoomName, boolean>> = {}, bright = each(() => 1);
  let hour = hourNow();
  /** Was oben und unten für Schrift und Feld frei bleibt, und wo die Maus ist. */
  let edges = { top: 0, low: 0 }, mouse: readonly [number, number] | null = null;
  const burns = (name: RoomName) => lamps[name] ?? paletteAt(hour).lamp > 0.4;

  // --- Damon ---
  const damon = new Resident(), easel = recall(), art = createCanvasOf(280, 344), paper = { sheet: canvas(560, 400), version: 0 };
  let plan: Plan = { spot: "platz", seconds: 5 }, painted = 0, before: SpotName[] = [], remarked = 0, quietFor = 0;
  const news = { list: [] as readonly Headline[], n: -1, loading: false, loaded: -1e9, aloud: wantsAloud() && canSpeak(), next: 0 };
  const situation = () => ({ room: room(), hour: hourNow(), painted: isPainted(easel), match: isOnAir(match.show), before, random: Math.random });
  /** Der Lieblingsverein auf dem Fernseher im Hobbyraum. `due`: dann lohnt es sich, wieder zu fragen; `went`: Zu diesem Spiel hat er sich bei diesem Besuch schon hingesetzt. */
  const match = { all: null as Football | null, show: null as Broadcast | null, sheet: canvas(768, 365), shown: "", version: 0, loading: false, due: 0, went: false };
  /** Holt den Spieltag, solange wir im Hobbyraum sind, und setzt ihn davor, wenn es losgeht. Ohne Verein bleibt der Fernseher aus. */
  async function fetchMatch(now: number, club: number) {
    if (match.loading || now < match.due) return;
    match.loading = true; const fresh = await bridge.football(); match.loading = false; match.due = performance.now() + (fresh?.again ?? 300) * 1000; if (!fresh || signal.aborted) return;
    const goal = newGoals(match.all, fresh, club).at(-1); match.all = fresh;
    if (goal && damon.act === "fiebert") { damon.cheer = 1; if (!speech.waits) mentions(goalLine(goal.match, goal.goal)); }
  }
  function follows(now: number, idle: boolean) {
    const club = state.hobby?.club ?? null; if (club !== null && room() === "gaming") void fetchMatch(now, club);
    match.show = broadcastOf(match.all, club, state.now.day); const on = isOnAir(match.show); damon.scarf = on ? scarves(club) : plan.spot === "anpfiff" ? damon.scarf : [];
    if (on && idle && !match.went && room() === "gaming" && plan.spot !== "anpfiff") { match.went = true; sets({ spot: "anpfiff", seconds: 1800 }); if (!speech.open) mentions(broadcastLine(match.show!)); }
    // Nach dem Abpfiff bleibt er noch kurz sitzen.
    if (!on && plan.spot === "anpfiff") plan.seconds = Math.min(plan.seconds, 45);
  }
  const scarves = (club: number | null) => { const dyes = coloursOf(club); return dyes ? scarfOf(dyes) : []; };
  /** Er geht etwas anderes tun. */
  function sets(next: Plan) {
    if (!hasSpot(room(), next.spot)) next = { spot: "platz", seconds: 20 };
    if (plan.spot === "zeitung" && next.spot !== "zeitung") quiet();
    before = [plan.spot, ...before].slice(0, 4); plan = next; painted = 0;
    if (startsNew(plan, isPainted(easel))) { easel.picture += 1; easel.seconds = 0; }
    damon.go(room(), plan.spot);
  }
  /** Spielt er dort, bleibt er lange. */
  const sends = (spot: SpotName) => sets({ spot, seconds: PLAY[spot]?.room === room() ? 1200 : spot === "platz" ? 20 : 240 });

  // --- Was unten liegt ---
  const tray = createTray(form, { state, room: room(), size, focus: null }, stage, {
    run: fromTray, meals: (place) => plans(place), finish(id, at) { cheers(id, at); return fromTray({ do: "complete", id }); },
    paint(sheet, picture, title) { const c = sheet.getContext("2d")!; c.clearRect(0, 0, sheet.width, sheet.height); atlas.draw(c, picture, sheet.width / 2, sheet.height / 2, sheet.width * 0.97, title); },
  });

  // --- Der Posttisch ---
  /** Was die App dort hinlegt. `seat`: 1 am Tisch. `aside`: 1 bei der Pflanze. `bent`: 1 über einem offenen Brief. */
  const tisch = createPostDesk(root), seat: Spring = { at: 0, v: 0 }, aside: Spring = { at: 0, v: 0 }, bent: Spring = { at: 0, v: 0 }; let duty: boolean | null = null;
  const atDesk = () => room() === "post" && !board && !near.goal && !above.goal && !borrows();
  // --- Das Projektzimmer ---
  /** Was die App auf die Schirme bringt. `stand`: 1 im Zimmer hinter Damon. `into`: 1 dicht vor dem grossen Schirm. */
  const werk = createWorkDesk(root), stand: Spring = { at: 0, v: 0 }, into: Spring = { at: 0, v: 0 };
  const atWork = () => room() === "projekte" && !board && !near.goal && !above.goal && !borrows();
  // --- Der Tagesplan im Arbeitszimmer ---
  /** Was die App dort hinlegt. `routed`: wohin ihn der Plan geschickt hat. `told`: was er davon schon gesagt hat, und in welcher Rede. */
  const pult = createDayDesk(form, size, { done(id) { cheers(id, null); void fromTray({ do: "complete", id }); }, show: (id) => finds(id, true), week: () => pult.tells({ week: true }), pass: tray.pass }); let routed: SpotName | null = null, told: string | null = null, toldIn = -1, onWall = "";
  const atOffice = () => room() === "arbeit" && pult.plans, atPlan = () => atOffice() && pult.scene!.works;
  /** Neben dem Karteikasten: zurück zum Tag, oder erst einmal die Zeiten. */
  const TO_DAY: TrayView["extra"] = { label: "Zum Tag", sign: { sense: "back" }, press: () => pult.tells({ week: false }) }, TO_TIMES: TrayView["extra"] = { label: "Zeiten eintragen", sign: { sense: "clock" }, press: () => pult.opens("zeiten") };
  /** Ein bestimmter Zettel soll zu sehen sein. Im Arbeitszimmer liegt er im Karteikasten. */
  function finds(id: string, open: boolean) { if (room() === "arbeit") pult.tells({ week: true }); tray.points(id, open); }

  // --- Reden ---
  const speech = createSpeech(root, { onAnswer: (answer) => answered(answer), calm, topic: (answers) => topicOf(answers, state), motif: (slip) => paintMotif(slip, atlas) });
  let typing: { day?: string; routine?: boolean } | null = null;
  function says({ text, answers, story }: Talk) { quietFor = 0; speech.say(text, { answers, story }); }
  /** Ein Satz nebenbei. Er geht von selbst wieder; tippt man ihn an, geht es weiter. */
  function mentions(text: string, { answers = [], onTap, seconds = 0, story }: { answers?: readonly Answer[]; onTap?: () => void; seconds?: number; story?: Story } = {}) { const list = pages(text); speech.say(text, { answers, story, inside: answers.length > 0, onTap, seconds: seconds || readingTime(list[list.length - 1]) + 2 }); }
  function hushes() { if (meals.isOpen) { typing = null; return meals.speak(); } speech.hush(); typing = null; placeholder(); if (board) says(aboutBoard(board, state, finePointer())); }
  const finePointer = () => matchMedia("(pointer: fine)").matches;
  /** Sagt etwas erst, wenn er dort ist, und nur, wenn inzwischen nichts anderes war. */
  function later(ms: number, act: () => void) { const mine = speech.count, where = room(); setTimeout(() => { if (!signal.aborted && mine === speech.count && where === room()) act(); }, ms); }
  const undoOf = ({ undo }: Said): Answer[] => (undo ? [{ label: "Rückgängig", call: { do: "undo", undo } }] : []);

  /** Zeigt es sofort, lässt es die App tun und gibt zurück, was sie dazu sagt. */
  async function carries(call: Call): Promise<Said> {
    const entry = { call, done: false }; pending.push(entry); refresh();
    if (call.do === "write" || call.do === "routine") hopes = new Set([...everything().map(({ id }) => id), "…"]);
    const said = await bridge.run(call).catch((): Said => ({ ok: false, text: "Das hat nicht geklappt. Versuch es gleich noch einmal." }));
    if (signal.aborted) return said;
    entry.done = true;
    if (!said.ok) { pending.splice(pending.indexOf(entry), 1); hopes = null; refresh(); }
    // Kommt kein neuer Stand, gilt nach einer Weile wieder der alte.
    else setTimeout(() => { const n = pending.indexOf(entry); if (n >= 0 && !signal.aborted) { pending.splice(n, 1); refresh(); } }, 6000);
    return said;
  }
  /** Von den Zetteln unten: Rückfragen und den Weg zurück zeigen sie selbst, Damon sagt nur, was war. */
  async function fromTray(call: Call): Promise<Said> {
    const mine = speech.count, said = await carries(call);
    if (!signal.aborted && mine === speech.count && !said.replies?.length) mentions(said.text);
    return said;
  }
  async function run(call: Call, { silent = false } = {}) {
    if (!silent) speech.hush();
    const mine = speech.count, said = await carries(call); if (signal.aborted) return;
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
    if (meals.isOpen && "call" in answer) return void meals.take(answer.call);
    if ("meals" in answer) return plans(answer.meals);
    if ("call" in answer) { const { call } = answer; if (call.do === "complete" && !board) { cheers(call.id, tray.tileOf(call.id)); return void run(call, { silent: true }); } return void run(call); }
    if ("href" in answer) return bridge.go(answer.href);
    if ("ask" in answer) { if (board) leave(); return void asks(answer.ask); }
    if ("room" in answer) { if (board) leave(); speech.hush(); return walk(ORDER.indexOf(answer.room)); }
    if ("close" in answer) return hushes();
    const { then } = answer;
    switch (then.act) {
      case "back": return meals.isOpen ? meals.back() : board ? leave() : hushes();
      case "plan": return meals.moves();
      case "board": if (then.board === "woche") pult.tells({ week: true }); return holds(then.board);
      case "show": speech.hush(); return finds(then.id, true);
      case "spot": speech.hush(); return sends(then.spot);
      case "say": return says(then.line);
      case "type": says(then.line); typing = { day: then.day, routine: room() === "gaming" }; if (then.text) field.value = then.text; field.focus(); return;
      case "dance": speech.hush(); sends("platz"); later(calm() ? 0 : 900, () => damon.play("tanzen")); return;
      case "picture": speech.hush(); return sets({ spot: "staffelei", seconds: 420 });
      case "news": return reads(then.step);
      case "shop": speech.hush(); return bridge.shop();
      case "work": speech.hush(); return werk.asks("gross");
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
  function reads(step: "next" | "more" | "whole" | "aloud" | "quiet" | "stop") {
    if (step === "whole") return big.open();
    if (step === "aloud" || step === "quiet") { news.aloud = step === "aloud"; setAloud(news.aloud); if (!news.aloud) quiet(); }
    if (step === "stop") { quiet(); speech.hush(); return sets(nextPlan(situation())); }
    if (step === "aloud") { const one = headline(); if (one) { mentions(gist(one), { story: storyOf(one, state.now.day), onTap: () => says(aboutHeadline(one, { aloud: true, canSpeak: true, today: state.now.day })), seconds: 40 }); speak(one.text || one.title, () => { news.next = performance.now() + 1200; }); news.next = performance.now() + 60_000; } return; }
    if (step === "next") readNext(); else speech.hush();
  }

  // --- Die grosse Zeitung ---
  const restsAt = ({ room: where, at: [x, y, z], turned }: (typeof RESTS)[number]) => chain(standing(STANDS[where]), move(x / 100, y / 100, z / 100), turn(...turned), stretch(SIZE, SIZE, SIZE));
  /** Die kleine: gefaltet auf dem Sofa, oder aufgeschlagen, solange er sie hält. Tippt man sie an, kommt die grosse. */
  const folded = restsAt(RESTS.find(({ name }) => name === "zeitung")!); let held: M4 | null = null;
  /** Haben wir sie gerade? Dann hat er keine. Kurz bevor sie wieder bei ihm ist, liegt die kleine schon da. */
  let lent = false; const borrows = () => big.isOpen || big.out > 0.04;
  /** Ihre vier Ecken auf dem Bild. */
  const smallPaper = () => [held ? -PAGE.wide : 0, PAGE.wide].flatMap((x) => [0, PAGE.high].map((y) => world!.project(point(held ?? folded, [x, held ? y : y - PAGE.high / 2, 0]))));
  const onPaper = (x: number, y: number) => { if (room() !== "heute" || big.out > 0 || elsewhere()) return false; const corners = smallPaper(); return corners.every(({ depth }) => depth > 0.1) && hitsPaper(corners, { x, y }); };
  const big = createBigPaper(root, {
    calm, today: () => state.now.day, paper: bridge.paper, football: bridge.football, choose: bridge.choose,
    onOpen() { quiet(); hushes(); marks.point(null); tray.shows(false); news.next = Infinity; }, onClose() { news.next = performance.now() + 5000; },
  });

  // --- Der Essensplan ---
  /** Solange er offen ist, stehen wir vor Damon; vor dem Kühlschrank rückt er zur Seite. */
  const table: Spring = { at: 0, v: 0 }, beside: Spring = { at: 0, v: 0 }, menu = canvas(...MENU_SHEET); let menuShows = "", menuVersion = 0, lidOff = 0;
  const meals = createMealPlan(root, form, {
    calm, wide: () => size.wide, now: () => state.now, load: bridge.meals, run: bridge.run, says, onAsk: () => placeholder(), shopping: () => holds("liste"),
    listed: (name) => [...state.shopping.open, ...state.shopping.cart].find(({ title }) => sameArticle(title, name))?.id ?? null,
    onOpen() { quiet(); if (board) leave(); speech.hush(); typing = null; marks.point(null); tray.shows(false); level = null; lidOff = above.goal; above.goal = 0; near.goal = 0; if (plan.spot !== "platz" || damon.act !== "steht") sends("platz"); },
    onClose() { above.goal = lidOff; speech.hush(); placeholder(); plan = { ...plan, seconds: 14 }; },
  });
  /** Geplant wird in der Küche. */
  function plans(place?: MealPlace) { const n = ORDER.indexOf("kueche"); if (room() !== "kueche") walk(n); meals.open(place); }
  /** Die Tafel an der Wand: was es heute und die Woche über gibt. */
  function paintsMenu() { const week = state.week ?? [], shows = week.map(({ day, meal }) => `${day} ${meal?.name ?? ""}`).join(); if (shows === menuShows && menuVersion > 0) return; menuShows = shows; menuVersion += 1; paintMenu(menu, week); }

  // --- Ein Zettel ist erledigt ---
  const scraps = new Scraps(), flights: { sheet: HTMLCanvasElement; from: V3; to: V3; t: number }[] = [];
  /** Damon freut sich, und dort, wo der Haken war, fliegen Schnipsel. In der Küche fliegt die Ware in die Einkaufstasche. */
  function cheers(id: string, at: readonly [number, number] | null) {
    const name = room(), slip = everything().find((one) => one.id === id), last = state.today.every((one) => one.id === id || one.done);
    if (at && !calm() && world) {
      // Die Zettel liegen über dem Bild. Was fliegt, kommt deshalb an ihrer Oberkante heraus.
      const { from, way } = world.ray(at[0], Math.min(at[1], tray.top, pult.top)), out = (far: number): V3 => [from[0] + way[0] * far, from[1] + way[1] * far, from[2] + way[2] * far];
      scraps.burst(out(3), name === "gaming" ? 26 : 16);
      if (slip && name === "kueche") flights.push({ sheet: paintMotif(slip, atlas), from: out(2.6), to: furniturePoint("kueche", [BAG[0], BAG[1] + 46, BAG[2]]), t: 0 });
    }
    if (name === "gaming") damon.cheer = 1; else damon.play(name === "heute" && last ? "salto" : "hopst");
  }

  // --- Tafeln heranholen ---
  function holds(name: BoardName) {
    if (name === "fach") return plans({ view: "schrank" });
    if (meals.isOpen) meals.close();
    // Hängt der Tag an der Wand, geht er auf dem Tisch auf.
    if (name === "woche" && pult.plans) { speech.hush(); zoom.to(0); if (above.goal) { above.goal = 0; setAbove(false); } if (room() !== "arbeit") walk(ORDER.indexOf("arbeit")); return pult.opens("tag"); }
    board = lastBoard = name; chosen = null; listFrom = 0; near.goal = 0;
    const { spot, slides, wide, room: where } = BOARDS[name]; pan.at = pan.goal = slides ? ((new Date(`${state.now.day}T12:00:00Z`).getUTCDay() + 6) % 7 + 0.5 - 3.5) / 7 * (wide / 100) : 0;
    // Spielt er gerade, bleibt er sitzen, wo er ist.
    // Hängt sie nebenan, bleibt er, wo er ist, und geht nur aus dem Weg.
    if (where !== room()) { const clear = wayClear(name, damon.at); if (clear) strolls(clear, false); } else if (name !== "schirm" || damon.act !== "spielt") sends(spot);
    paintBoard(name); root.classList.add("wo-nah"); placeholder(); says(aboutBoard(name, state, finePointer()));
    if (name === "woche") damon.column = (new Date(`${state.now.day}T12:00:00Z`).getUTCDay() + 6) % 7;
  }
  function leave() { if (!board) return; const old = board; board = null; chosen = null; dragged = null; typing = null; root.classList.remove("wo-nah"); paintBoard(old); speech.hush(); placeholder(); if (old !== "schirm") plan = { ...plan, seconds: 14 }; }
  function placeholder() {
    if (meals.isOpen) { field.placeholder = meals.placeholder; field.setAttribute("aria-label", meals.placeholder); form.hidden = false; return; }
    const name = room(), kitchen = board === "liste" || board === "fach", text = name === "kueche" && !board && state.shopping.status !== "da" ? "Was gibt es heute?" : board ? (kitchen ? ASKS.kueche : "Zum Beispiel: Kino Samstag 20 Uhr") : typing?.routine ? "Zum Beispiel: Dehnen" : ASKS[name];
    field.placeholder = text; field.setAttribute("aria-label", text); form.hidden = board === "schirm" || (kitchen && state.shopping.status !== "da");
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault(); const text = field.value.trim(), name = room(); if (!text) return;
    const page = board || typing ? null : paperWish(text, name); if (page) { field.value = ""; field.blur(); return big.open(page); }
    if (meals.isOpen) { field.value = ""; field.blur(); if (!meals.submit(text)) meals.take({ do: "write", room: "kueche", text }); return; }
    // „Morgen habe ich Urlaub“ gehört zum Arbeitstag und bleibt im Haus.
    if (name === "arbeit" && !board && !typing && pult.hears(text)) { field.value = ""; field.blur(); return; }
    // „Was gibt es heute?“, „Morgen Lasagne“, „Wir essen keine Pilze“: Das geht in jedem Zimmer.
    const wish = typing || (board && board !== "liste") ? null : mealWish(text, state.now);
    if (wish) { field.value = ""; field.blur(); return wish.kind === "plan" ? plans({ view: wish.view }) : void run({ do: "meal", step: { kind: "say", text } }); }
    field.value = ""; field.blur(); const day = typing?.day ?? chosen ?? undefined; typing = null;
    if (name === "gaming" && !board) return says(newRoutine(text, state.now.day));
    // Im Arbeitszimmer geht kein Wort an Claude, auch keine Frage.
    if (state.talk.ready && !board && name !== "arbeit" && /\?\s*$/.test(text)) return void asks(text);
    const shopping = name === "kueche" && (!board || board === "liste" || board === "fach");
    void run({ do: "write", room: shopping ? "kueche" : name === "arbeit" || name === "gaming" ? name : "heute", text, ...(day && !shopping && { day }) });
  }, { signal });

  // --- Dinge ---
  const project = (name: string, x: number, y: number, z: number) => world!.project(furniturePoint(name, [x, y, z]));
  /** Wo er auf dem Bild ist, in Pixeln. */
  function himBox() { const at = damon.here, top = world!.project([at[0], at[1] + damon.high, at[2]]), foot = world!.project([at[0], at[1] - (damon.sits ? 0.2 : 0), at[2]]), half = top.scale * (damon.act === "schlaeft" ? 0.8 : 0.5); return { l: top.x - half, r: top.x + half, t: top.y - 8, b: foot.y + 6 }; }
  /** Was kein Zeichen verdecken darf: sein Gesicht, und wenn wir bei ihm stehen, ihn ganz; die Zettel unten, die Blase und die Antworten. */
  function guarded(): Box[] {
    const him = himBox(), list: Box[] = [{ ...him, b: near.goal && !above.goal ? him.b : mix(him.t, him.b, 0.55) }];
    list.push(...tray.boxes());
    list.push(...tisch.covered(performance.now()), ...werk.covered(performance.now()), ...pult.covered(performance.now())); if (speech.box) list.push({ ...speech.box, brief: true });
    if (speech.height > 0) list.push({ l: 0, r: size.width, t: edges.low - 16 - speech.height, b: size.height, brief: true });
    return list;
  }
  // Was hinter der nächsten Wand liegt, hat sein Zeichen nur von oben.
  const marks = createMarks(form, { project: (at, where = room()) => project(where, ...at), blocks: guarded, offers: ({ deed, room: where }) => (!where || (above.goal === 1 && roomOf(where).storey === storey() && near.goal === 0)) && (!("shop" in deed) || state.shopping.status === "da") && (!("work" in deed) || werk.scene !== null), spot: () => plan.spot, burns: () => burns(room()), calm, press: (one) => reach(one) });
  /** Das Ding, dessen Zeichen hier sitzt, sonst das Ding selbst. Stehen wir bei Damon, zählen nur die Zeichen. */
  const reached = (x: number, y: number) => marks.at(x, y) ?? ((near.at > 0.5 && !above.goal) || elsewhere() ? null : thingUnder(x, y));
  /** Sehen wir uns gerade eine andere Etage an als die, auf der wir sind? */
  const elsewhere = () => storey() !== roomOf(room()).storey;
  const reach = (one: Thing) => marks.tap(one, () => does(one));
  function touch(x: number, y: number) {
    // Die Zeitung selbst: aus seinen Händen oder vom Polster.
    if (!marks.at(x, y) && onPaper(x, y)) return held ? big.open() : reach(THINGS.heute.find(({ deed }) => "spot" in deed && deed.spot === "zeitung")!);
    const one = reached(x, y);
    if (!one && above.goal && !speech.waits) { const spot = groundAt(x, y); if (spot) return speech.open && speech.speaking ? hushes() : sendsTo(spot); }
    if (!one) return speech.open ? hushes() : marks.wake();
    if (speech.waits && one.word === "Fenster" && !marks.at(x, y)) return hushes();
    reach(one);
  }
  /** Was von oben unter dem Finger liegt: ein Ding in einem anderen Zimmer, oder eine Stelle am Boden, auf der er stehen kann. */
  function groundAt(x: number, y: number): { thing: Thing; name: string } | { at: V3; name: string } | null {
    const ray = world!.ray(x, y), on = storey(), { from, way } = ray, far = -from[1] / way[1], other = HOUSE.rooms.filter((one) => one.storey === on && one.name !== room()).flatMap(({ name }) => { const hit = nearestBelow(name, ray); return hit ? [{ name, ...hit }] : []; }).sort((a, b) => a.far - b.far)[0];
    if (other) return { thing: other.one, name: other.name }; if (!(far > 0)) return null;
    const [a, b] = [from[0] + way[0] * far, from[2] + way[2] * far], there = roomAt(a, b, on), free = there && ways().standing(a, b, on); return there && free ? { at: [free[0], 0, free[1]], name: there.name } : null;
  }
  /** Er geht dorthin, durch die offenen Durchgänge. Liegt es in einem anderen Zimmer der Leiste, kommen wir mit. */
  function sendsTo(spot: NonNullable<ReturnType<typeof groundAt>>) {
    const n = (ORDER as readonly string[]).indexOf(spot.name);
    if ("thing" in spot) { const { thing } = spot; if (n >= 0) { walk(n); later(calm() ? 0 : 320, () => does(thing)); } else reach(thing); return; }
    if (n >= 0 && n !== Math.round(view.goal)) return walk(n, { to: spot.at });
    strolls(spot.at);
  }
  /** Ein Ring aus Tusche, wo man hingetippt hat. */
  const ring = canvas(128, 128), pings: { at: V3; t: number }[] = []; brush(ring.getContext("2d")!, loop(64, 64, 46, 46), { width: 9, color: "#14131c", seed: 5, dry: 0.9 });
  function strolls(at: V3, asked = true) { if (plan.spot === "zeitung") quiet(); speech.hush(); before = [plan.spot, ...before].slice(0, 4); plan = { spot: "platz", seconds: 25 }; painted = 0; if (asked) pings.push({ at, t: 0 }); damon.stroll(at, storey(), room()); }
  function does({ deed }: Thing) {
    if ("board" in deed) holds(deed.board); else if ("lamp" in deed) lamps[room()] = !burns(room()); else if ("talk" in deed) talk();
    // Ohne Haushaltshilfe gibt es keine Liste, dann sagt er, woran es liegt.
    else if ("shop" in deed) { if (state.shopping.status === "da") { speech.hush(); bridge.shop(); } else talk(); }
    // Die Fächer führen zur Ablage. Was dort liegt, weiss die App.
    else if ("post" in deed) { speech.hush(); zoom.to(0); sends("platz"); tisch.tells({ shelves: tisch.view.shelves + 1 }); }
    // Vor den Schirm geht es immer vom Zimmer aus, auch wenn man von oben schaut.
    else if ("work" in deed) { speech.hush(); zoom.to(0); if (above.goal) { above.goal = 0; setAbove(false); } werk.asks(deed.work); }
    else if ("meals" in deed) plans(deed.meals);
    else if ("football" in deed) big.open("fussball");
    else if ("plant" in deed) {
      sends("pflanze"); const thirsty = state.today.find(({ title, done }) => !done && /pflanze|gieß|blume/i.test(title));
      later(900, () => (thirsty ? says({ text: `„${thirsty.title}“ steht heute auf dem Plan. Ich gieß schon mal.`, answers: [{ label: "Hak es ab", call: { do: "complete", id: thirsty.id } }, { label: "Mach ich noch", close: true }] }) : mentions("Ein Schluck Wasser, dann geht's der gut.")));
    } else if ("easel" in deed) {
      const ready = isPainted(easel), name = PICTURE_NAMES[easel.picture % PICTURE_COUNT];
      if (ready) says({ text: `${name.charAt(0).toUpperCase()}${name.slice(1)} ist fertig. Soll ich ein neues Bild anfangen?`, answers: [{ label: "Ja, fang an", then: { act: "picture" } }, { label: "Lass es stehen", close: true }] });
      else { sends("staffelei"); plan.seconds = 420; later(900, () => mentions(`Das wird ${name}. ${easel.seconds / paintingTime(easel.picture) > 0.7 ? "Fast fertig." : "Dauert noch ein bisschen."}`)); }
    } else if (deed.spot === "sack" && isOnAir(match.show)) { const line = broadcastLine(match.show!); sends("anpfiff"); later(900, () => mentions(line)); }
    else if (deed.spot === "regal" && state.hobby) { const { free } = state.hobby; sends("regal"); later(900, () => says(aboutShelf(free))); }
    else { sends(deed.spot); const line = AT_SPOT[deed.spot]; if (line && deed.spot !== "zeitung") later(900, () => mentions(line)); if (deed.spot === "zeitung") { void fetchNews(); big.open(); } }
  }
  function talk() {
    // Am Posttisch redet er über die Post, und was er dazu sagt, kommt von dort.
    if (tisch.view.here && tisch.scene) { speech.hush(); return tisch.tells({ taps: tisch.view.taps + 1 }); }
    // Vor dem Schirm der Projekte sagt er, was wartet, und nimmt uns mit heran.
    if (werk.view.here && werk.waits !== null) return says(aboutWork(werk.waits));
    // Bei der Arbeit geht es um den Plan. Ausserhalb sagt er davon nichts.
    if (atOffice()) { if (atPlan()) { told = null; return pult.tells({ taps: pult.view.taps + 1 }); } return says({ text: "Hier ist gerade Ruhe. Komm, wir gehen rüber.", answers: [{ label: "Nach Hause", room: "heute" }, { label: "Bleib noch", close: true }] }); }
    // Mitten im Spiel drückt er Pause und bleibt sitzen.
    const game = games.tells; if (game && damon.act === "spielt") { const line = greeting(state, room()); return says({ text: `${games.pauses} ${line.text}`, answers: [...line.answers, { label: "Was spielst du?", then: { act: "say", line: { text: game, answers: [{ label: "Spiel weiter", close: true }] } } }] }); }
    // Schaut er gerade sein Spiel, bleibt er sitzen und sagt, wie es steht.
    if (damon.act === "fiebert" && match.show) { const line = greeting(state, room()); return says({ text: broadcastLine(match.show), answers: line.answers }); }
    if (room() === "arbeit" || room() === "gaming") sends("platz"); damon.cheer = 0; if (plan.spot === "zeitung" && damon.act === "zeitung" && headline()) return says(aboutHeadline(headline()!, { aloud: news.aloud, canSpeak: canSpeak(), today: state.now.day })); if (damon.act === "schlaeft") { sends("sofa"); later(1500, () => says(greeting(state, room()))); return; } says(greeting(state, room()));
  }

  // --- Von Zimmer zu Zimmer ---
  const buttons = ORDER.map((name, n) => {
    const one = element("button", "", doors); one.type = "button";
    for (const lit of [false, true]) { const sign = paintSign(atlas, ROOM_SIGNS[name], ROOM_COLORS[name], lit), dark = rimmed(sign, 4); sign.className = lit ? "an" : "aus"; dark.className = `${sign.className} rand`; one.append(sign, dark); }
    one.append(roomOf(name).title); one.addEventListener("click", () => walk(n)); return one;
  });
  doors.style.setProperty("--viele", String(ORDER.length));
  /** In ein anderes Zimmer. Er beamt sich; nur wer von oben auf den Boden dort tippt (`to`), sieht ihn hingehen. */
  function walk(goal: number, { to }: { to?: V3 } = {}) {
    if (!ORDER[goal]) return;
    if (board) leave(); marks.point(null); level = null; const was = room(); view.goal = goal; const name = room();
    buttons.forEach((one, n) => one.setAttribute("aria-current", n === goal ? "true" : "false")); placeholder();
    if (name === was) return;
    if (meals.isOpen) meals.close();
    quiet(); speech.hush(); typing = null; before = []; askedHobby = false; match.went = false; routed = told = null; pult.tells({ week: false }); tray.tells({ room: name }); plan = { spot: "platz", seconds: PLAY.platz?.room === name ? 1200 : name === "arbeit" ? 40 : 7 }; if (to && !calm()) strolls(to); else if (calm()) damon.put(name); else damon.beamTo(name); marks.enter(name); placeholder();
  }
  const tool = (label: string, act: () => void) => { const one = element("button", "", tools); one.type = "button"; one.setAttribute("aria-label", label); one.addEventListener("click", act); return one; };
  const nearer = tool("Näher zu Damon", () => { if (board) leave(); zoom.to(near.goal ? 0 : 1); }), lid = tool("Von oben", () => { if (board) leave(); above.goal = above.goal ? 0 : 1; whole.goal = 0; level = null; setAbove(above.goal === 1); });
  const home = tool("Ganze Wohnung", () => { if (board) leave(); level = null; zoom.to(whole.goal ? 0 : -1); }), stairs = tool("Eine Etage höher", () => { if (board) leave(); const here = STOREYS.indexOf(storey()); level = STOREYS[(here + 1) % STOREYS.length]; near.goal = 0; whole.goal = 1; }), rest = tool("Mehr", () => { if (board) leave(); says(more(state)); });
  let toolLook = "";
  function paintTools(light: boolean) {
    const top = STOREYS.indexOf(storey()) === STOREYS.length - 1, look = `${near.goal} ${above.goal} ${whole.goal} ${top} ${light}`; if (look === toolLook) return; toolLook = look; const color = light ? "#ffffff" : "#14131c"; const sign = (name: Parameters<typeof paintTool>[0]) => (above.goal || near.goal ? rimmed(paintTool(name, near.goal ? "#14131c" : color), 7, "#fffefb") : paintTool(name, color)); nearer.replaceChildren(sign(near.goal ? "raum" : "naeher")); nearer.setAttribute("aria-label", near.goal ? "Ganzes Zimmer" : "Näher zu Damon"); lid.replaceChildren(sign(above.goal ? "raum" : "oben")); lid.setAttribute("aria-label", above.goal ? "Zurück ins Zimmer" : "Von oben"); rest.replaceChildren(sign("mehr"));
    // Die ganze Wohnung gibt es nur von oben, und die Treppe erst, wenn es oben etwas gibt.
    home.hidden = !above.goal; stairs.hidden = !above.goal || STOREYS.length < 2; if (!home.hidden) { home.replaceChildren(sign("wohnung")); home.setAttribute("aria-label", whole.goal ? "Nur dieses Zimmer" : "Ganze Wohnung"); home.setAttribute("aria-pressed", String(whole.goal === 1)); } if (!stairs.hidden) { stairs.replaceChildren(sign(top ? "hinunter" : "hinauf")); stairs.setAttribute("aria-label", top ? "Nach ganz unten" : "Eine Etage höher"); }
  }

  // --- Gesten ---
  const onPlane = (x: number, y: number) => {
    if (!board) return null; const { at: [bx, by, bz], wide, high, room: name } = BOARDS[board], { from, way } = rayInRoom(name, world!.ray(x, y)), far = (bz / 100 - from[2]) / way[2]; if (far <= 0) return null;
    return { u: ((from[0] + way[0] * far) * 100 - bx) / wide + 0.5, v: 1 - ((from[1] + way[1] * far) * 100 - by) / high };
  };
  const thingUnder = (x: number, y: number) => (above.goal ? thingBelow : thingAt)(room(), world!.ray(x, y));
  const himAt = (x: number, y: number) => { if (marks.at(x, y) || onPaper(x, y) || damon.storey !== storey()) return false; const { l, r, t, b } = himBox(); return x > l && x < r && y > t && y < b; };
  const flat: Flat = {
    get size() { return size; }, view, near, zoom,
    scroll: (step) => tray.scroll(step),
    get board() { return board ? { slack, turns: board === "liste" && listed().length > LIST_ROWS } : null; }, get pan() { return pan.goal; }, set pan(to) { pan.goal = to; },
    himAt, onBoard: onPlane,
    fieldAt(x, y) { const at = onPlane(x, y); return at && board ? (fields[board].find(({ l, t, r, b }) => at.u >= l && at.u <= r && at.v >= t && at.v <= b) ?? null) : null; },
    columnAt: (u) => addDays(mondayOf(state.now.day), clamp(Math.floor(u * 7), 0, 6)),
    hover(x, y) { const him = himAt(x, y), one = him ? null : reached(x, y); mouse = [x, y]; marks.point(one && (one.word !== "Fenster" || marks.at(x, y)) ? one : null); return him || one || onPaper(x, y) || (above.goal && !speech.waits && groundAt(x, y)) ? "ding" : "nichts"; },
    unhover() { mouse = null; marks.point(null); },
    get dragged() { return dragged; }, drag(to) { dragged = to; if (to && to.over < state.now.day) dragged = { ...to, over: to.from }; paintBoard("woche"); },
    walk: (goal) => walk(goal), talk, touch,
    press(target) {
      if (target.kind === "ware") { const { slip } = target; if (slip.done ? slip.can.includes("reopen") : slip.can.includes("done")) void run({ do: "cart", id: slip.id, cart: !slip.done }, { silent: true }).then(() => { if (board === "liste") says(aboutBoard("liste", state, finePointer())); }); return; }
      if (target.kind === "slip") return says(aboutPinned(target.slip, state.now));
      chosen = target.day; paintBoard(board!); says(aboutDay(target.day, slipsOn(target.day), state.calendar.find(({ day }) => day === target.day)?.holiday ?? null, state.now.day));
    },
    drop({ slip, over }) { void run({ do: "move", id: slip.id, day: over }); },
    page(by) { const count = Math.ceil(listed().length / LIST_ROWS); listFrom = ((((listFrom / LIST_ROWS + by) % count) + count) % count) * LIST_ROWS; paintBoard("liste"); },
    leave, hush: () => hushes(), look(x, y, mouse) { lean.tx = clamp((x / size.width) * 2 - 1, -1, 1); lean.ty = clamp((y / size.height) * 2 - 1, -1, 1); lean.seen = performance.now(); lean.share = mouse ? (size.wide ? 1 : 0.35) : 0; },
  };
  const grip = listen(stage, flat, signal, ({ target }) => tisch.open || werk.open || (target instanceof HTMLElement && target.matches("input, textarea, select, button, a")));

  // --- Bild für Bild ---
  function cameraNow(): Camera {
    const still = calm() ? 0 : 1, up = ease(above.at), at0 = { place: view.place, speed: view.v, near: near.at * (1 - up), him: [follow.x, follow.y, follow.z] as V3, head: follow.head, span: follow.span, round: follow.round, x: lean.x * still, y: lean.y * still, entered, shift: telly.at }; let camera = cameraOf(at0, frame());
    if (above.at > 0) camera = between(camera, aboveCamera({ place: view.place, near: near.at, him: at0.him, whole: whole.at, storey: level ?? undefined, x: at0.x, y: at0.y }, frame()), up);
    if (table.at > 0.0005) { const at = { him: at0.him, head: at0.head, x: at0.x, y: at0.y }, front = planCamera(at, frame(), false); camera = between(camera, beside.at > 0.0005 ? between(front, planCamera(at, frame(), true), ease(beside.at)) : front, ease(table.at)); }
    if (seat.at > 0.0005) camera = between(camera, seatOf(frame(), { plant: aside.at, open: bent.at }, lean.x * still), seat.at);
    if (stand.at > 0.0005) camera = between(camera, workSeat(frame(), ease(into.at), lean.x * still), stand.at);
    if (close.at < 0.0005) return camera;
    const { at, wide, high, room: name, slides } = BOARDS[lastBoard], there = beforeBoard({ at: furniturePoint(name, at), yaw: STANDS[name].yaw, wide, high, slides: !!slides }, frame(), pan.at, { x: lean.x * still, y: lean.y * still });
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
    // Holen wir von oben eine Tafel heran, stehen wir so lange im Zimmer.
    pull(above, board ? 0 : above.goal, dt, fast ? 900 : 20); above.at = clamp(above.at, 0, 1); if (grip.kind !== "zwei") pull(whole, whole.goal, dt, fast ? 900 : 20); else whole.v = 0; whole.at = clamp(whole.at, 0, 1);
    pull(seat, atDesk() ? 1 : 0, dt, fast ? 900 : 26); pull(aside, tisch.view.plant ? 1 : 0, dt, fast ? 900 : 14); pull(bent, tisch.open ? 1 : 0, dt, fast ? 900 : 46); seat.at = clamp(seat.at, 0, 1);
    pull(stand, atWork() ? 1 : 0, dt, fast ? 900 : 26); stand.at = clamp(stand.at, 0, 1); pull(into, werk.open ? 1 : 0, dt, fast ? 900 : 34); into.at = clamp(into.at, 0, 1);
    pull(close, board ? 1 : 0, dt, fast ? 900 : 46); close.at = clamp(close.at, 0, 1.02); if (!board && close.at < 0.002) close.at = close.v = 0;
    pull(table, meals.isOpen ? 1 : 0, dt, fast ? 900 : 46); table.at = clamp(table.at, 0, 1); pull(beside, meals.isOpen && meals.place.view === "schrank" ? 1 : 0, dt, fast ? 900 : 46); beside.at = clamp(beside.at, 0, 1);
    // Die Tür geht erst auf, wenn er am Griff steht. Kommt er von weit her, warten wir nicht ewig.
    boardFor = board ? boardFor + dt : 0;
    pull(door, board === "fach" && (damon.act === "oeffnet" ? damon.opens : boardFor > 4) ? 1 : 0, dt, fast ? 900 : 13, 0.85); door.at = Math.max(0, door.at); if (board !== "fach" && door.at < 0.002) door.at = door.v = 0; damon.door = door.at;
    pull(telly, showsMatch() ? shiftTo((TV.at[0] + 0.5 * TV.wide * Math.cos(TV.yaw) + 12) / 100, TV.at[2] / 100, frame()) : 0, dt, fast ? 900 : 20);
    pan.at += (pan.goal - pan.at) * (1 - Math.exp(-dt * 12)); const { edge } = grip; if (edge && slack > 0) { pan.goal = clamp(pan.goal + edge * dt * 1.1, -slack, slack); grip.redrag(); }
    // Die Zettel gehen mit ihrem Zimmer, und sie machen Platz, sobald etwas anderes gemeint ist.
    tray.moves((view.goal - view.place) * (size.wide ? 0.9 : 1.15)); tray.shows(!board && !near.goal && !above.goal && !speech.waits && !elsewhere() && !big.isOpen && !borrows() && !meals.isOpen && table.at < 0.3 && !(room() === "arbeit" && pult.lies));
    pult.tells({ here: atOffice() && !board && !near.goal && !above.goal && !speech.waits && !elsewhere() && !big.isOpen && !borrows() && !meals.isOpen && table.at < 0.3 }); pult.moves((view.goal - view.place) * size.width * (size.wide ? 0.9 : 1.15), size.width);
    tray.tells({ extra: room() !== "arbeit" || !pult.scene || pult.plans ? null : pult.scene.set ? TO_DAY : TO_TIMES }); if (pult.wall !== onWall) { onWall = pult.wall; paintBoard("woche"); }
    const looking = now - lean.seen < 4000 ? 1 : 0; // Der Blick bleibt, wo die Maus ihn hingestellt hat. Steht sie, steht auch das Bild ganz still.
    for (const [axis, goal] of [["x", lean.tx * lean.share], ["y", lean.ty * lean.share]] as const) lean[axis] = Math.abs(goal - lean[axis]) < 0.003 ? goal : lean[axis] + (goal - lean[axis]) * (1 - Math.exp(-dt * 4));
    // Das Licht: so spät, wie es ist.
    hour += (((((hourNow() - hour) % 24) + 36) % 24) - 12) * (1 - Math.exp(-dt * 3)); hour = (hour + 24) % 24;
    // Das Licht rückt alle halbe Minute ein Stück weiter, so wenig, dass man es nicht sieht. Dazwischen bleibt der Raum liegen.
    const colors = paletteAt((Math.round(hour * 120) / 120) % 24), camera = cameraNow(), name = room(), up = ease(above.at), anchor = anchorAt(view.place), on = storey(), row = HOUSE.rooms.filter((one) => sameRow(one, anchor.room)).map((one) => one.name);
    { const stands = `${on} ${row[0]}`, [level0, row0] = stood.split(" "); if (stood && (level0 !== String(on) || (above.at === 0 && row0 !== row[0]))) cuts += 1; if (stood !== stands) stood = stands; }
    const seen = glimpses(lensOf(camera, size.width / size.height).view, HOUSE.rooms, WALLS, anchor.room), parted = new Map([...seen].map(([one, part]) => [one.name, part])), heights = heightsFrom({ place: view.place, whole: whole.at, open: above.at }, WALLS);

    lives(dt, now, name, looking);
    const frames = size.wide ? damon.span : damon.spanTall; trail(follow, { x: damon.at[0] + loose(damon.here[0] - damon.at[0]) + frames.aside, y: damon.at[1] - (frames.low ?? 0), z: damon.at[2] + loose(damon.here[2] - damon.at[2]) + (frames.deep ?? 0), head: damon.high, span: frames.wide, round: frames.round ?? 0 }, near.at > 0.01 || above.at > 0 || table.at > 0.01 ? 1 - Math.exp(-dt * (damon.act === "geht" ? 7 : 3.2)) : 1);

    // Was hängt und schwebt. Gezeigt wird, was nah genug ist, auch im Zimmer nebenan.
    const sheets: Sheet[] = [], visible = (each: RoomName) => (above.at > 0 ? roomOf(each).storey === on : parted.has(each));
    const pin = (each: RoomName, at: V3, wide: number, high: number, picture: HTMLCanvasElement, version: number, extra: Partial<Sheet> = {}) => sheets.push({ at: furniturePoint(each, at), tip: 0, wide: wide / 100, high: high / 100, bend: 0, blow: 0, phase: 1, pop: 0, fade: 1, picture, version, ...extra, yaw: STANDS[each].yaw + (extra.yaw ?? 0) });
    if (visible("post")) for (const { at, wide, high, sheet } of shelfSigns) pin("post", at, wide, high, sheet, 1);
    if (visible("heute")) { art.show(progressAt(easel.picture, easel.seconds)); const [x, y, z] = onPicture(0.5, 1, 1); pin("heute", [x * 100, y * 100, z * 100], PICTURE.wide, PICTURE.high, art.sheet, art.version, { yaw: EASEL_YAW }); }
    for (const each of ["liste", "monatK", "woche"] as const) { const { at, wide, high, room: where } = BOARDS[each]; if (!visible(where)) continue;
      // Was an der Rückwand hängt, geht mit ihr.
      const wall = at[2] < ROOM.back + 20 ? heights(`${where}:N0`) : 1, top = (at[1] + high) / ROOM.high; if (wall > top) pin(where, at, wide, high, sheetFor[each], versions[each], { fade: ease(wall, top, Math.min(1, top + 0.08)) }); }
    if (visible("kueche")) { paintsMenu(); const top = (MENU.at[1] + MENU.high) / ROOM.high, wall = heights("kueche:N0"); if (wall > top) pin("kueche", MENU.at, MENU.wide, MENU.high, menu, menuVersion, { fade: ease(wall, top, Math.min(1, top + 0.08)) }); }
    if (visible("gaming")) {
      // Spielt er, läuft das Spiel. Tippt man den Schirm an, schiebt sich die Serie davor.
      const wants = board !== "schirm" && games.runs("platz") ? 0 : 1, beat = `${series < 1 ? games.version : ""} ${series > 0 || wants ? Math.floor(time * 10) : ""}`; series += clamp(wants - series, -3.5 * dt, 3.5 * dt);
      if (beat !== drawn) { drawn = beat; versions.schirm += 1; if (series < 1) games.paint("platz", sheetFor.schirm); if (series > 0) { paintScreen(series < 1 ? serie : sheetFor.schirm, state, time); if (series < 1) sheetFor.schirm.getContext("2d")!.drawImage(serie, 0, Math.round((1 - ease(series)) * serie.height)); } }
      pin("gaming", [SCREEN.x, SCREEN.y, SCREEN.z], SCREEN.wide, SCREEN.high, sheetFor.schirm, versions.schirm, { bend: SCREEN.bend / 100, screen: true });
      for (const { at, wide, high, sheet } of covers) pin("gaming", at, wide, high, sheet, 1);
      // Der Fernseher ist nur an, solange er davor sitzt.
      if (games.runs("sack")) { games.paint("sack", television); pin("gaming", TV_PICTURE, TV.wide, TV.high, television, games.version, { yaw: TV.yaw, screen: true }); }
      else if (match.show) { const key = broadcastKey(match.show); if (key !== match.shown) { match.shown = key; match.version += 1; paintBroadcast(match.sheet, match.show); } pin("gaming", TV_PICTURE, TV.wide, TV.high, match.sheet, match.version, { yaw: TV.yaw, screen: true }); }
    }
    if (visible(PLAY.fernseher!.room) && games.runs("fernseher")) { games.paint("fernseher", television); pin(PLAY.fernseher!.room, TELLY_PICTURE, TELLY.wide, TELLY.high, television, games.version, { yaw: GROUPS.fernseher.yaw, screen: true }); }
    if (visible("projekte")) {
      screens.show(werk.scene); const { at, wide, high, yaw, bend } = SCREEN_BIG; pin("projekte", at, wide, high, screens.big.sheet, screens.big.version, { yaw, bend: bend! / 100, screen: true });
      SCREENS_SIDE.forEach((one, n) => pin("projekte", one.at, one.wide, one.high, screens.sides[n].sheet, screens.sides[n].version, { yaw: one.yaw, screen: true }));
      NAMEPLATES.forEach((one, n) => pin("projekte", one.at, one.wide, one.high, nameplates[n], 1));
    }
    for (const ping of pings) { ping.t += dt / 0.7; const t = clamp(ping.t, 0, 1), s = 0.3 + 0.55 * ease(t); sheets.push({ at: ping.at, model: chain(move(ping.at[0], 0.02, ping.at[2] + s / 2), turn(-Math.PI / 2, 0, 0)), yaw: 0, tip: 0, wide: s, high: s, bend: 0, blow: 0, phase: 0, pop: 0, fade: 1 - ease(t, 0.35, 1), picture: ring, version: 1 }); }
    pings.splice(0, pings.length, ...pings.filter(({ t }) => t < 1));
    for (const flight of flights) { flight.t += dt / 0.75; const t = clamp(flight.t, 0, 1), e = t * t * (3 - 2 * t), s = 0.42 - 0.12 * t; sheets.push({ at: [mix(flight.from[0], flight.to[0], e), mix(flight.from[1], flight.to[1], e) + 1.5 * Math.sin(Math.PI * t) * (1 - 0.35 * t), mix(flight.from[2], flight.to[2], e)], yaw: 0, tip: 0, roll: -2.4 * t, wide: s, high: s, bend: 0, blow: 0, phase: 0, pop: 0, fade: 1 - ease(t, 0.94, 1), picture: flight.sheet, version: 1 }); }
    flights.splice(0, flights.length, ...flights.filter(({ t }) => t < 1));

    specks.length = 0; scraps.step(dt, specks); if (colors.sunny > 0.5 && !fast && above.at < 0.5) { const from = specks.length; dust(specks, camera.eye[0], time, colors.disc); for (let n = from; n < specks.length; n += 1) specks[n].z += anchor.z; }
    for (const each of ORDER) { const goal = LAMPS.includes(each) && colors.lamp > 0.2 ? (burns(each) ? 1.04 : mix(1, 0.62, colors.lamp)) : 1; bright[each] += (goal - bright[each]) * (1 - Math.exp(-dt * 9)); if (Math.abs(goal - bright[each]) < 0.004) bright[each] = goal; }
    // Im Arbeitszimmer ist der Schein kleiner: Sonst schnitte ihn die Tischplatte gerade ab.
    for (const [each, at, wide] of [["heute", inGroup("leseecke", [NOOK.shade[0], NOOK.shade[1] + 8, NOOK.shade[2] + 6]), 1.5], ["arbeit", [-217, 156, -204], 0.86]] as const) if (burns(each) && visible(each)) glow(specks, furniturePoint(each, at), 0.45 + 0.55 * colors.lamp, wide);

    const { at, size: scale, scene, props, sheets: carried, half, beam } = damon.show(paper, specks), parts = roomOf("kueche").storey === on ? [{ room: "kueche", name: "tuer", model: chain(standing(STANDS.kueche), move((FRIDGE.right - 1) / 100, FRIDGE.foot / 100, FRIDGE.front / 100), turn(0, 1.7 * door.at, 0)) }] : [];
    // Im Regal steht, was es gibt.
    if (visible("gaming")) for (const [slot, thing] of Object.entries(state.hobby?.shelf ?? PLAIN)) { const [x, y, z] = SLOTS[slot as Slot]; parts.push({ room: "gaming", name: `ding-${thing}`, model: chain(standing(STANDS.gaming), move(x / 100, y / 100, z / 100)) }); }
    lent = borrows(); for (const one of RESTS) if (roomOf(one.room).storey === on && !damon.has(one.act) && !(lent && one.name === "zeitung")) parts.push({ room: one.room, name: one.name, model: restsAt(one) });
    held = carried.find(({ leaves }) => leaves)?.model ?? null; if (!lent) sheets.push(...carried);
    moving = world.draw({ home: { storey: on, share: up, height: heights, seen: parted, row, front: anchor.room.rect[3] }, scene: String(cuts), town: { ...CITY_AT, z: anchor.z - 60 }, motion: pace.part, parts, light: bright, camera, palette: colors, time, drawn: ease(entered, 0.05, 1) * 1.02, sheets, specks, figure: damon.storey !== on ? undefined : { at, size: scale, scene, props: lent ? props.filter(({ name }) => name !== "zeitungblatt") : props, half, beam } });
    letters(colors, name);
    place(dt);
    marks.place(dt, { open: !board && !tisch.open && !werk.open && !lent && !meals.isOpen && table.at < 0.3 && !elsewhere() && entered >= 1 && close.at < 0.3 && grip.kind !== "gehen" && Math.abs(view.place - view.goal) < 0.12, wide: size.wide, frame: { l: 4, r: size.width - 4, t: edges.top, b: edges.low }, mouse });
  }

  /** Damon wohnt hier: Er sucht sich etwas zu tun und bleibt lange dabei. Redet man mit ihm, hört er zu. */
  function lives(dt: number, now: number, name: RoomName, looking: number) {
    const face = world!.project(damon.mouth), away = damon.storey !== storey() || (near.goal === 0 && (face.x < -size.width * 0.25 || face.x > size.width * 1.25));
    const mail = tisch.speaks(dt); { const here = atDesk() && name === "post", works = damon.room === "post" && damon.act !== "geht"; tisch.tells({ here, stands: works && above.at < 0.5 && (damon.act === "sortiert" || damon.act === "giesst"), plant: here && works && damon.act === "giesst" && !!tisch.scene?.empty, talks: speech.open });
      if (here) { const { x, y } = roomToTalk(frame(), { plant: tisch.view.plant ? 1 : 0, open: tisch.open ? 1 : 0 }); tisch.air(x * size.width, y * size.height); } }
    werk.tells({ here: atWork() && name === "projekte" && Math.abs(view.place - view.goal) < 0.5, near: into.at > NEAR }); werk.moves((view.goal - view.place) * size.width * (size.wide ? 0.9 : 1.15), size.width);
    tisch.moves((view.goal - view.place) * size.width * (size.wide ? 0.9 : 1.15), size.width); damon.speaks = speech.speaking || mail; damon.listens = (speech.waits || speech.speaking || mail || tisch.open) && !board && !((damon.act === "zeitung" || damon.act === "spielt" || damon.act === "fiebert") && !speech.waits);
    damon.gaze = speech.open ? { x: 0, y: -0.1 } : looking && lean.share ? { x: clamp((((lean.tx + 1) / 2) * size.width - face.x) / 260, -1, 1), y: clamp((((lean.ty + 1) / 2) * size.height - face.y) / 320, -1, 1) } : { x: 0, y: 0 };
    { const place = damon.act === "spielt" ? PLAY[damon.name] : undefined, said = games.step(dt, { spot: place ? damon.name : null, only: place?.only, clock: Date.now() / 1000, paused: speech.waits || board !== null, still: calm() }); damon.game = games.body; damon.pad = games.pad; damon.yields = board === "schirm"; if (said && !speech.open && !board && !lent && !meals.isOpen) mentions(said, { onTap: talk }); }
    const idle = !speech.waits && !grip.kind && !board && !lent && !meals.isOpen && !damon.busy; follows(now, idle); quietFor = speech.open || grip.kind || lent || werk.open ? 0 : quietFor + dt;
    if (idle) plan.seconds -= dt;
    if (damon.paints && !isPainted(easel)) {
      easel.seconds += dt; painted += dt;
      if (isPainted(easel)) { plan.seconds = Math.min(plan.seconds, 9); if (!speech.open) mentions(`Fertig, ${PICTURE_NAMES[easel.picture % PICTURE_COUNT]}! Das lass ich jetzt erst mal trocknen.`); }
      if (painted > 15) { painted = 0; keep(easel); }
    }
    { const { u, v, on, dips } = progressAt(easel.picture, easel.seconds); damon.stroke = { u, v, on, dips }; }
    // Solange Post daliegt, bleibt er an den Fächern. Ist alles weg, bekommen erst einmal die Blumen Wasser.
    const sorts = tisch.view.here && tisch.scene ? !tisch.scene.empty : null; if (sorts !== duty) { if (sorts === false) sets({ spot: "pflanze", seconds: 60 }); else if (sorts && plan.spot !== "platz") sets({ spot: "platz", seconds: 300 }); duty = sorts; }
    // Bei der Arbeit tut er, was gerade dran ist, und sagt dazu einen Satz. Eine Frage bleibt stehen, bis sie beantwortet ist.
    const calls = atPlan() ? spotOf(pult.scene!.doing) : null; if (calls !== routed && (idle || !calls)) { routed = calls; if (calls && plan.spot !== calls) sets({ spot: calls, seconds: 1800 }); else if (!calls) plan.seconds = Math.min(plan.seconds, 20); }
    if (pult.view.here && Math.abs(view.place - view.goal) < 0.05 && pult.scene!.say !== told) { const { say, asks } = pult.scene!; if (say) { mentions(say, { seconds: asks ? 3600 : 0 }); toldIn = speech.count; } else if (speech.count === toldIn) speech.hush(); told = say; }
    if (idle && plan.seconds <= 0) sets(sorts ? { spot: "platz", seconds: 300 } : calls ? { spot: calls, seconds: 1800 } : nextPlan(situation()));
    // Wird durchgestrichen, schaut er her.
    if (damon.act === "zeitung" && damon.since > 1.5) { void fetchNews(); big.warm(); if (news.n < 0 && paper.version === 0) showPaper(); if (!speech.open && !board && !lent && now > news.next && news.list.length > 0) readNext(); }
    // Was es heute gibt, fragt er, sobald gerade Ruhe ist.
    if (quietFor > 25 && idle && now - touched > 8000 && !asksMeal()) asksHobby();
    // Ab und zu fällt ihm von selbst etwas ein.
    if (quietFor > 150 && idle && !tisch.view.here && !atOffice() && damon.act !== "schlaeft" && damon.act !== "zeitung" && damon.act !== "spielt" && damon.act !== "fiebert" && remarked < state.remarks.length) remarks();
    const count = Math.max(1, Math.round(dt * 60)); for (let n = 0; n < count; n += 1) damon.step(dt / count, { hidden: away && damon.act === "geht", hurry: !damon.strays && Math.abs(view.place - view.goal) > 0.1 });
  }
  /** Seine nächste Bemerkung, nebenbei. Tippt man sie an, kommen die Antworten. */
  function remarks() { const n = remarked, one = state.remarks[n]; if (!one) return; if (one.key === "essen") { if (asksMeal()) return; remarked += 1; return remarks(); } remarked += 1; mentions(one.text, { onTap: one.replies.length > 0 ? () => says(aboutRemark(state, n)!) : undefined, seconds: readingTime(one.text) + 7 }); }

  /** Im Hobbyraum fragt er je Besuch höchstens eines: wie es war, einmal nach dem Sport, oder er bringt die Idee der Woche. Die zeigt er am hellen Fach. */
  let askedHobby = false;
  function asksHobby() {
    const one = state.hobby?.ask; if (!one || askedHobby || room() !== "gaming" || isOnAir(match.show) || askedLately(one.key, state.now.day, one.key === "sport" ? 28 : 7)) return;
    askedHobby = true; noteAsked(one.key, state.now.day); const line = { text: one.text, answers: one.replies };
    if (one.key.startsWith("war:")) { sends("platz"); return says(line); }
    sends("regal"); later(calm() ? 0 : 900, () => { if (room() === "gaming" && !speech.waits && !board) says(line); });
  }

  /** Die Frage nach dem Essen kommt gleich mit den Bildern der Gerichte, und nur einmal. Den Rest des Tages weiss das der Server. */
  let askedMeal = false;
  function asksMeal() { const n = state.remarks.findIndex(({ key }) => key === "essen"), one = state.remarks[n]; if (!one || askedMeal || (room() !== "heute" && room() !== "kueche")) return false; askedMeal = true; const { x } = world!.project(damon.mouth); if (x < 40 || x > size.width - 40) sends("platz"); says({ text: one.text, answers: one.replies }); void bridge.run({ do: "meal", step: { kind: "asked" } }); return true; }

  /** Die Schrift über dem Bild: weiss auf einer dunklen Decke, Tusche auf einer hellen. So hell ist jede Decke am Tag. */
  const hex = (color: string) => [1, 3, 5].map((n) => parseInt(color.slice(n, n + 2), 16)), LID = each((name) => hex(roomOf(name).look.lid[1]).map((value) => value * 0.83)), { bright: DAY, shade: DAY_SHADE } = paletteAt(12);
  const shine = (name: RoomName, { bright }: ReturnType<typeof paletteAt>) => LID[name].reduce<number>((sum, value, n) => sum + [0.2126, 0.7152, 0.0722][n] * ((value / 255) * (bright[n] / DAY[n])) ** 2.2, 0);
  /** Auf einem dunklen Boden ist auch die Schrift unten weiss. */
  const GROUND = each((name) => { const [r, g, b] = hex(roomOf(name).look.floor[0]); return 0.3 * r + 0.59 * g + 0.11 * b < 120 ? 1 : 0; });
  /** Oben die Zahl und was sie sagt. Zu sehen sind die Stücke, vorgelesen wird der ganze Satz. */
  const words = { big: element("b", "wo-zahl", caption), top: element("span", "wo-zahl-was", caption), low: element("span", "wo-zahl-dazu", caption), spoken: element("span", "nur-vorlesen", caption) };
  for (const part of [words.big, words.top, words.low]) part.setAttribute("aria-hidden", "true");
  let styled = "", titled: { state: typeof state; name: RoomName; post: typeof tisch.scene; work: number | null; day: string | null } | null = null;
  function titles(name: RoomName) { const post = name === "post" ? tisch.scene : null, work = name === "projekte" ? werk.waits : null, day = name === "arbeit" && pult.plans ? dayTitle(pult.scene!).spoken : null; if (titled?.state === state && titled.name === name && titled.post === post && titled.work === work && titled.day === day) return; titled = { state, name, post, work, day }; const title = day !== null ? dayTitle(pult.scene!) : work !== null ? waitingTitle(work) : post && post.count !== null ? { big: String(post.count), top: "Post", low: post.note, spoken: `${post.count} ${post.count === 1 ? "Brief" : "Briefe"}, ${post.note}` } : titleOf(name, state); for (const key of ["big", "top", "low", "spoken"] as const) words[key].textContent = title[key]; caption.classList.toggle("wo-ohne", title.big === ""); }
  function letters(colors: ReturnType<typeof paletteAt>, name: RoomName) {
    root.classList.toggle("wo-dran", near.goal > 0.5 && !board); root.classList.toggle("wo-oben", above.goal > 0.5 && !board);
    const i = clamp(Math.floor(view.place), 0, ORDER.length - 2), t = clamp(view.place - i, 0, 1);
    const roof = (at: RoomName) => (shine(at, colors) < 0.19 ? 1 : 0), dark = above.goal ? 0 : mix(roof(ORDER[i]), roof(ORDER[i + 1]), ease(t, 0.3, 0.7)), tone = [16, 13, 22].map((value) => Math.round(mix(value, 255, dark)));
    // Ein schmaler Rand in der Farbe der Decke, eine Spur weiter weg von der Schrift: So bleibt sie auch über den Balken zu lesen.
    const lid = (at: RoomName) => LID[at].map((value, n) => value * Math.max(colors.bright[n] / DAY[n], colors.shade[n] / DAY_SHADE[n]) * bright[at]), beside = lid(ORDER[i + 1]), rim = above.goal ? [255, 254, 251] : lid(ORDER[i]).map((value, n) => Math.round(Math.min(255, mix(mix(value, beside[n], ease(t, 0.3, 0.7)), 255 * (1 - dark), 0.07))));
    const night = clamp((0.9 - colors.bright[0]) * 5, 0, 1), floor = Math.max(night, above.goal ? 0 : mix(GROUND[ORDER[i]], GROUND[ORDER[i + 1]], ease(t, 0.3, 0.7))) > 0.5;
    titles(name);
    const style = `${tone.join()} ${rim.join()} ${floor} ${ORDER.map((_, n) => (1 - ease(Math.abs(view.place - n), 0, 1)).toFixed(2)).join()}`;
    if (style !== styled) { styled = style; root.style.setProperty("--wand", `rgb(${tone.join()})`); root.style.setProperty("--decke", `rgb(${rim.join()})`); root.style.setProperty("--boden", floor ? "#ffffff" : "#14131c"); buttons.forEach((one, n) => one.style.setProperty("--nah", (1 - ease(Math.abs(view.place - n), 0, 1)).toFixed(3))); }
    paintTools(tone[0] + tone[1] + tone[2] > 380);
  }
  /** Die Blase sitzt an seinem Mund, auch wenn er geht oder wir näher kommen. */
  function place(dt: number) {
    if (!speech.open) return;
    const mouth = world!.project(damon.mouth), top = world!.project([damon.here[0], damon.at[1] + damon.high, damon.here[2]]), behind = mouth.depth < 0.1 || (board !== null && close.at > 0.5);
    if (meals.isOpen && !size.wide) return speech.place(null, { width: size.width, height: size.height, top: 22, fixed: true }, dt);
    const planned = meals.isOpen ? (meals.place.view === "schrank" ? { width: size.width * 0.272, height: size.height * 0.5, top: 14, fixed: false } : { width: size.width, height: size.height * 0.33, top: 84, fixed: false }) : null;
    speech.place(behind ? null : { x: mouth.x, y: mouth.y, top: damon.act === "schlaeft" ? mouth.y - 51 * SIZE * mouth.scale : top.y + 16 * SIZE * top.scale, half: 51 * SIZE * mouth.scale, feet: world!.project([damon.here[0], damon.at[1], damon.here[2]]).y }, planned ?? { width: size.width, height: speech.height ? size.height - speech.height - 90 : Math.min(tray.top, pult.top), top: board ? (size.wide ? 14 : 26) : size.wide ? 84 : 138, fixed: board !== null, free: board ? null : showsMatch() ? tellyBox() : atPlan() ? dayBox() : null }, dt);
  }
  /** Wo der Fernseher im Hobbyraum gerade im Bild ist. */
  function tellyBox() {
    const half = TV.wide / 2, [c, s] = [Math.cos(TV.yaw), Math.sin(TV.yaw)], dots = [-half, half].flatMap((u) => [0, TV.high].map((up) => project("gaming", TV_PICTURE[0] + u * c, TV_PICTURE[1] + up, TV_PICTURE[2] - u * s))), xs = dots.map(({ x }) => x), ys = dots.map(({ y }) => y);
    return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
  }

  /** Wo der Tagesplan an der Wand gerade im Bild ist. */
  function dayBox() { const { at: [x, y, z], wide, high } = BOARDS.woche, a = project("arbeit", x - wide / 2, y + high, z), b = project("arbeit", x + wide / 2, y, z); return { l: Math.min(a.x, b.x), r: Math.max(a.x, b.x), t: a.y, b: b.y }; }

  // --- Der Takt ---
  let last = 0, raf = 0, odd = false, paused = false, touched = performance.now(), saving = matchMedia("(pointer: coarse)").matches;
  // Auf dem Handy am Kabel und am PC läuft es immer voll.
  if (saving) void (navigator as { getBattery?: () => Promise<{ charging: boolean } & EventTarget> }).getBattery?.().then((battery) => { const look = () => { saving = !battery.charging; }; look(); battery.addEventListener("chargingchange", look, { signal }); }).catch(() => {});
  root.addEventListener("pointerdown", () => { touched = performance.now(); }, { signal, capture: true });
  function beat(now: number) {
    raf = requestAnimationFrame(beat);
    if (document.hidden || paused || werk.covers) { last = now; return; }
    // Solange sich die grosse Zeitung bewegt, steht das Zimmer dahinter still. Liegt sie offen da, genügen dort zwanzig Bilder in der Sekunde.
    if (big.out > 0 && lent === borrows()) { if (big.moves) { last = now; return; } if (now - last < 48) return; }
    // Schaut man nur zu, genügt jedes zweite Bild: Das schont den Akku.
    const idle = saving && now - touched > 30_000 && damon.act !== "geht" && !speech.speaking; odd = !odd; if (odd && idle && now - last < 20) return;
    if (!idle && entered >= 1 && big.out === 0 && pace.note(now - last, moving)) resize();
    const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now; step(dt);
  }
  function resize() { const width = host.clientWidth || innerWidth, height = host.clientHeight || innerHeight; if (size.width !== width || size.height !== height) { size = { width, height, wide: width / height > 1 }; root.classList.toggle("wo-quer", size.wide); tray.tells({ size }); pult.tells({ size }); } edges = { top: head.offsetHeight, low: size.wide ? height - 18 : form.offsetTop || height - 60 }; world?.resize(width, height, Math.min(devicePixelRatio || 1, size.wide ? 1.5 : 2.25) * pace.sharp); }
  addEventListener("resize", resize, { signal });
  addEventListener("pagehide", () => keep(easel), { signal }); document.addEventListener("visibilitychange", () => { if (document.hidden) { keep(easel); quiet(); } }, { signal });
  const build = () => createWorld(stage, city, buildRooms(), undefined, { ...Object.fromEntries(Object.entries(HELD).map(([name, make]) => [name, make()])), ...buildParts() });
  stage.addEventListener("webglcontextlost", (event) => { event.preventDefault(); world = null; }, { signal }); stage.addEventListener("webglcontextrestored", () => { world = build(); resize(); }, { signal });

  const stop = () => { life.abort(); cancelAnimationFrame(raf); keep(easel); quiet(); speech.hush(); marks.stop(); big.stop(); tisch.stop(); werk.stop(); pult.stop(); meals.stop(); stage.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext(); root.remove(); };
  await new Promise(requestAnimationFrame);
  world = build();
  if (!world) { stop(); throw new Error("WebGL fehlt"); }
  refresh(); showPaper(); paper.version = 0; world.warm([sheetFor.liste, sheetFor.monatK, sheetFor.woche]);
  resize();

  // --- Anfang: Er ist schon mitten in etwas ---
  plan = planOnEntry(situation()); damon.put(room(), hasSpot(room(), plan.spot) ? plan.spot : "platz"); [follow.x, follow.y, follow.z] = damon.at; follow.head = damon.high;
  walk(began); if (state.focus) finds(state.focus, true); wait.remove(); root.classList.add("wo-da");
  last = performance.now(); raf = requestAnimationFrame(beat); marks.enter(room()); if (big.wanted) big.open(); else if (meals.wanted) meals.open();
  later(1700, () => {
    // Liegt ein gesuchter Zettel offen da, redet er nicht dazwischen.
    if (big.isOpen || meals.isOpen || state.focus) return;
    if (room() === "heute") { remarked = 0; if (state.remarks.length > 0) remarks(); else damon.play("winken"); } else if (room() === "kueche") asksMeal(); else if (room() === "gaming") asksHobby();
  });

  if (process.env.NODE_ENV !== "production") Object.assign(window, { probe: { tisch, werk, pult, stand, into, seat, big, meals, plans, onPaper, smallPaper, games, above, whole, zoom, touch, groundAt, strolls, BEYOND, get world() { return world; }, get seen() { return stood; }, sets0: (to: number | null) => { level = to; }, pace, lean, get light() { return { hour, bright }; }, damon, view, near, follow, tray, speech, easel, news, flat, step, walk, sends, sets, holds, leave, says, mentions, lamps, answered, fields, get plan() { return plan; }, get state() { return state; }, get board() { return board; }, get size() { return size; }, thing: (word: string) => { const one = THINGS[room()].find((each) => each.word === word)!, p = project(room(), (one.l + one.r) / 2, (one.b + one.t) / 2, one.z); return [p.x, p.y]; }, fieldAt: (n: number) => { const f = fields[board!][n], { at, wide, high, room: where } = BOARDS[board!], p = project(where, at[0] + ((f.l + f.r) / 2 - 0.5) * wide, at[1] + (1 - (f.t + f.b) / 2) * high, at[2]); return [p.x, p.y]; }, setHour: (to: number | null) => { const h = to; if (h !== null) { server = { ...server, now: { ...server.now, time: `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}` } }; arrived = performance.now(); hour = h; } } } });

  return {
    tray,
    update(next) { const wished = next.focus !== server.focus && next.focus; server = next; arrived = performance.now(); for (let n = pending.length - 1; n >= 0; n -= 1) if (pending[n].done) pending.splice(n, 1); if (remarked > next.remarks.length) remarked = next.remarks.length; refresh(); placeholder(); if (wished) finds(wished, true); },
    show(name) { walk(ORDER.indexOf(name)); },
    pause(on) { paused = on; if (on) { tray.shows(false); speech.hush(); quiet(); keep(easel); } },
    stop, post: tisch.desk, work: werk.desk, day: pult.desk,
  };
};

