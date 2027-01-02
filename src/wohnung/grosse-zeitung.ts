import { clamp } from "@/figur3d/mathe";
import { minuteLabel, namesOf, type Football, type Goal, type Match, type Row } from "@/lib/fussball-regeln";
import { formatDay } from "@/lib/zeit";
import { aboutClub, FIRST_CHOICE, frontPage, orderSections, SECTIONS, toggleSection, type Choice, type Paper, type SectionKey } from "@/lib/zeitung-regeln";
import { createLeaf, type Turning } from "@/wohnung/papierblatt";
import { chance, drift } from "@/wohnung/pinsel";
import { createWayBack } from "@/wohnung/ruecktaste";
import { canvasOf, photograph, sharpness } from "@/wohnung/seitenbild";
import type { Headline } from "@/wohnung/vertrag";
import { clockLabel, clubMatch, fallsOver, isOwn, matchDays, opensBy, pageLabel, pageOrder, readEdition, standsAt, tabLabel, ZONES, zonesOf, type Edition, type PageName } from "@/wohnung/zeitungsseiten";
import { storyTopic } from "@/wohnung/zeitungsthema";
import { footballSign, kickoffSign, pageSign, picture, roundSign, toolSign, topicSign, type FootballSign, type Mark } from "@/wohnung/zeitungszeichen";

/**
 * Die grosse Zeitung: aufgeschlagen vor dem Zimmer, mit Registern am Rand. Sie
 * kommt gerade auf uns zu, klappt dabei auf und geht so auch wieder; zur Seite
 * bewegt sie sich nie, nur ihre Blätter drehen sich um den Falz. Es ist echter Text
 * und kein Bild: Man kann ihn grösser stellen, vorlesen lassen und mit der Tastatur
 * bedienen. Nur ein Blatt, das gerade fliegt, ist ein Bild (`seitenbild.ts`).
 */

export type BigPaperHost = {
  calm: () => boolean;
  today: () => string;
  paper: () => Promise<Paper | null>;
  football: () => Promise<Football | null>;
  choose: (choice: Choice) => Promise<boolean>;
  onOpen?: () => void; onClose?: () => void;
};
export type BigPaper = {
  open: (page?: PageName) => void; close: () => void;
  /** Holt schon, was darin steht, solange er sie nur in der Hand hat: Dann ist beim Aufklappen gleich alles da. */ warm: () => void;
  readonly isOpen: boolean;
  /** Nennt die Adresse sie, weil jemand mit offener Zeitung neu geladen hat? Dann gehört sie gleich wieder auf. */ readonly wanted: boolean;
  /** Wie weit sie draussen ist, 0 bis 1: Dann hält Damon keine mehr. */
  readonly out: number;
  /** Bewegt sich gerade etwas? */
  readonly moves: boolean;
  stop: () => void;
};
type Part = "spieltag" | "tabelle" | "meldungen";
type Leaves = { left?: Node[]; right: Node[] };

const KEY = "damon.zeitung", STRIPS = { quer: 7, schmal: 6 }, PAPER_MINUTES = 10;
/** So lange dauert das Aufklappen, das Zuklappen und ein Blatt, in Sekunden. */
const TIMES = { open: 0.86, close: 0.6, turn: { quer: 0.85, schmal: 0.9 } };
/** Auf einer einzelnen Seite fällt ein Blatt links aus dem Bild. Zurück kommt es von dort, und da fangen wir an: sonst geschähe erst einmal nichts. */
const OUTSIDE = 0.3;
const soft = (t: number) => t * t * (3 - 2 * t), part = (t: number, from: number, to: number) => soft(clamp((t - from) / (to - from), 0, 1));

// --- Kleine Helfer -----------------------------------------------------------------

type Child = Node | string | null | undefined | false;
function h<T extends keyof HTMLElementTagNameMap>(tag: T, name: string, ...children: Child[]): HTMLElementTagNameMap[T] {
  const one = document.createElement(tag); if (name) one.className = name;
  one.append(...children.filter((child): child is Node | string => child !== null && child !== undefined && child !== false && child !== "")); return one;
}
const sign = (mark: Mark, name = "") => picture(mark, name);
/** Nur zum Vorlesen: was ein Zeichen zeigt. */
const spoken = (text: string) => h("span", "nur-vorlesen", text);
function button(name: string, act: Record<string, string>, ...children: Child[]) { const one = h("button", name, ...children); one.type = "button"; Object.assign(one.dataset, act); return one; }

/** Ein von Hand geschnittenes Blatt, als Umriss in Prozent. */
function cut(seed: number, wild = 0.34): string {
  const out: string[] = [], corner = [[0, 0], [100, 0], [100, 100], [0, 100]].map(([x, y], n) => [x + (x ? -1 : 1) * chance(seed + n) * wild, y + (y ? -1 : 1) * chance(seed + n + 9) * wild * 0.8]);
  corner.forEach(([x, y], n) => { const [u, v] = corner[(n + 1) % 4]; for (let s = 0; s < 9; s += 1) { const t = s / 9, off = s ? Math.abs(drift(s * 0.7 + n * 7, seed) - 0.5) * wild : 0, aside = n % 2; out.push(`${clamp(x + (u - x) * t + (aside ? (n === 1 ? -off : off) : 0), 0, 100).toFixed(2)}% ${clamp(y + (v - y) * t + (aside ? 0 : n === 0 ? off : -off), 0, 100).toFixed(2)}%`); } });
  return `polygon(${out.join(",")})`;
}
/** Der Strich unter der Überschrift: dick angesetzt, dünn ausgelaufen. */
function rule(seed: number) {
  const top: string[] = [], low: string[] = [];
  for (let n = 0; n <= 30; n += 1) { const t = n / 30, wide = (t < 0.03 ? t / 0.03 : 1) * (1 - t * 0.55) * (0.75 + 0.5 * drift(t * 9, seed)); top.push(`${(t * 100).toFixed(1)}% ${(50 - 46 * wide).toFixed(1)}%`); low.unshift(`${(t * 100).toFixed(1)}% ${(50 + 46 * wide).toFixed(1)}%`); }
  const one = h("div", "gz-strich"); one.style.clipPath = `polygon(${[...top, ...low].join(",")})`; return one;
}

export function createBigPaper(root: HTMLElement, host: BigPaperHost): BigPaper {
  const life = new AbortController(), { signal } = life;
  // --- Was auf dem Bildschirm liegt ---
  const box = h("div", "gz"), dark = h("div", "gz-dunkel"), book = h("div", "gz-buch"), left = h("section", "gz-seite gz-links"), right = h("section", "gz-seite gz-rechts"), tabs = h("nav", "gz-register"), shadow = h("div", "gz-schatten"), fold = button("gz-zu", { tu: "zu" }, sign(toolSign("fold")), "Zuklappen"), said = h("p", "nur-vorlesen");
  box.hidden = true; box.tabIndex = -1; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Zeitung"); tabs.setAttribute("aria-label", "Rubriken"); said.setAttribute("aria-live", "polite");
  book.style.setProperty("--schnitt-a", cut(3)); book.style.setProperty("--schnitt-b", cut(8, 0.5)); book.append(tabs, left, right, shadow); box.append(dark, fold, book, said); root.append(box);

  // --- Der Stand ---
  let edition: Edition = readEdition(recallRaw()), choice: Choice = edition.paper?.choice ?? FIRST_CHOICE, page: PageName = "titel", section: Part = "spieltag", wide = false, unsaved = false;
  /** Was beim letzten Mal nicht durchkam: Dann steht bei der Uhrzeit, dass es nicht das Neueste ist. */
  const fails = { paper: false, football: false };
  let open = false, out = 0, paperLoaded = -1e9, footballLoaded = -1e9, loading = false, asking: ReturnType<typeof setTimeout> | undefined, before: Element | null = null, behind: HTMLElement[] = [], pending = false, warmed = -1e9;
  function recallRaw() { try { return localStorage.getItem(KEY); } catch { return null; } }
  function keepEdition() { try { localStorage.setItem(KEY, JSON.stringify(edition)); } catch { /* Gesperrter oder voller Speicher: Dann gibt es ohne Netz eben keine alte Ausgabe. */ } }

  // --- Holen ---
  async function load() {
    if (loading) return; loading = true; clearTimeout(asking);
    const now = performance.now(), wantsPaper = now - paperLoaded > PAPER_MINUTES * 60_000, wantsFootball = now - footballLoaded > ((edition.football?.again ?? 60) - 1) * 1000;
    const [paper, football] = await Promise.all([wantsPaper ? host.paper().catch(() => null) : undefined, wantsFootball ? host.football().catch(() => null) : undefined]);
    loading = false; if (signal.aborted) return;
    const at = new Date().toISOString();
    // Eine leere Ausgabe ersetzt keine volle.
    const full = !!paper && (paper.lead.length > 0 || paper.sections.some(({ stories }) => stories.length > 0));
    if (paper && full) { edition = { ...edition, paper, at }; if (!unsaved) choice = paper.choice; paperLoaded = now; }
    if (football) { edition = { ...edition, football, footballAt: at }; footballLoaded = now; }
    if (wantsPaper) fails.paper = !full; if (wantsFootball) fails.football = !football; if (full || football) keepEdition();
    if (open) { refresh(); asking = setTimeout(() => void load(), fails.paper || fails.football ? 30_000 : clamp(edition.football?.again ?? 600, 30, PAPER_MINUTES * 60) * 1000); }
  }
  function chooses(next: Choice) { choice = next; unsaved = true; if (edition.paper) { edition = { ...edition, paper: { ...edition.paper, choice } }; keepEdition(); } void host.choose(next).then((kept) => { if (kept && choice === next) unsaved = false; if (!kept && open) tells("Das konnte ich mir noch nicht merken. Hier gilt es schon.", true); }); }
  let quiet: ReturnType<typeof setTimeout> | undefined;
  /** Für Vorlesehilfen immer, zu sehen nur, wenn etwas nicht geklappt hat. */
  function tells(text: string, seen = false) { clearTimeout(quiet); said.className = seen ? "gz-sagt" : "nur-vorlesen"; said.textContent = text; if (seen) quiet = setTimeout(() => tells(""), 5000); }

  // --- Eine Meldung ---
  const byKey = (key: SectionKey) => edition.paper?.sections.find((one) => one.key === key)?.stories ?? [];
  const order = () => pageOrder(choice);
  const star = (key: SectionKey) => { const on = choice.sections.includes(key), one = button("gz-stern", { stern: key }, sign(toolSign("star"))); one.setAttribute("aria-pressed", String(on)); one.setAttribute("aria-label", `${SECTIONS[key].label} als Lieblingsrubrik`); return one; };
  const own = () => { const club = edition.football?.table.find((row) => row.club.id === choice.club)?.club; return club ?? null; };
  function story(one: Headline, { text = true, lead = false }: { text?: boolean; lead?: boolean } = {}) {
    const club = own(), topic = storyTopic(one), mark = topic ? topicSign(topic) : club && aboutClub([one], namesOf(club)).length > 0 ? footballSign("club") : null;
    const link = h("a", `gz-meldung${lead ? " gz-auf" : ""}${mark ? " mit-bild" : ""}`, mark && sign(mark, "gz-bild"), h("span", "gz-titel", one.title), text && one.text && one.text.trim() !== one.title.trim() && h("span", "gz-text", one.text), h("span", "gz-quelle", `${one.source}, ${clockLabel(one.at, host.today())}`, sign(toolSign("out")), spoken(" Öffnet beim Sender.")));
    link.href = one.href; link.target = "_blank"; link.rel = "noopener noreferrer"; return link;
  }
  const nothing = (text: string) => h("p", "gz-leer", text);
  const head = (name: PageName, title: string, low: Child, seed: number) => h("header", "gz-kopf", h("div", "gz-kopfzeile", sign(pageSign(name), "gz-gross"), h("h2", "", title), name !== "titel" && star(name)), h("p", "gz-datum", low), rule(seed));
  /** Von wann das ist. Kam nichts Neues durch, steht das dabei. */
  const stand = (at: string | null, failed: boolean) => at && h("span", "gz-stand", sign(toolSign(failed ? "offline" : "clock")), `${failed ? (navigator.onLine ? "Noch der Stand " : "Ohne Netz, Stand ") : "Stand "}${clockLabel(at, host.today()).replace(" Uhr", "")}`);
  const short = (key: SectionKey, stories: readonly Headline[]) => h("section", "gz-rubrik", h("div", "gz-rubrikkopf", button("gz-rubrikname", { seite: key }, sign(pageSign(key)), SECTIONS[key].label), star(key)), ...stories.map((one) => story(one, { text: false })));
  const loadingText = () => nothing(fails.paper ? "Ich komm gerade nicht an die Nachrichten. Ich versuch es gleich noch einmal." : "Moment, ich hol die Zeitung.");

  // --- Fussball ---
  const goalSign = ({ kind }: Goal) => sign(footballSign(kind === "Elfmeter" ? "penalty" : kind === "Eigentor" ? "own" : "goal"));
  const goals = (match: Match, side: Goal["side"]) => h("span", "", ...match.goals.filter((goal) => goal.side === side).map((goal) => h("span", "gz-tor", goalSign(goal), h("span", "", [goal.scorer || "Tor", minuteLabel(goal.minute), goal.kind].filter(Boolean).join(" ")))));
  function game(match: Match, { withGoals = false } = {}) {
    const { home, away, score, state } = match, club = (one: Match["home"]) => h("span", one.id === choice.club ? "gz-eigen" : "", one.short);
    const middle = score ? h("b", "", `${score.home}:${score.away}`) : state === "missing" ? h("b", "", "–", spoken("Ergebnis fehlt")) : match.open ? h("b", "", "offen") : h("b", "", sign(kickoffSign(match.time)), match.time, spoken(" Uhr"));
    return h("div", `gz-spiel${state === "live" ? " laeuft" : score ? "" : " steht-an"}`, club(home), middle, club(away), withGoals && match.goals.length > 0 && h("div", "gz-tore", goals(match, "home"), goals(match, "away")));
  }
  const onNow = () => h("span", "gz-jetzt", sign(footballSign("live")), "Läuft jetzt");
  function round(football: Football, { withGoals = false } = {}) {
    const { live, days } = matchDays(football, choice.club), shown = live.filter((match) => !isOwn(match, choice.club)), out: Node[] = [];
    if (shown.length > 0) out.push(h("h3", "gz-tag", onNow(), h("small", "", football.late ? `Stand ${football.at}, kommt gerade nicht nach` : `Stand ${football.at}`)), ...shown.map((match) => game(match, { withGoals })));
    for (const { day, matches } of days) out.push(h("h3", "gz-tag", formatDay(day)), ...matches.map((match) => game(match, { withGoals: withGoals && matches.length < 3 })));
    return out;
  }
  /** `narrow`: In der halben Spalte hat ein sehr langer Name keinen Platz neben dem Tabellenplatz. */
  function clubBox(football: Football, narrow = !wide) {
    const row = football.table.find(({ club }) => club.id === choice.club);
    if (!row) return h("div", "gz-kasten", h("p", "gz-kastenkopf", sign(footballSign("club")), h("b", "", "Welcher Verein ist deiner?")), h("p", "", "Tipp ihn in der Tabelle an. Dann steht er hier oben."));
    const found = clubMatch(football, row.club.id), when = found && `${found.what === "next" ? "Als Nächstes" : "Zuletzt"}: ${found.match.home.short} gegen ${found.match.away.short}, ${formatDay(found.match.day)}${found.match.open ? "" : `, ${found.match.time} Uhr`}`;
    return h("div", "gz-kasten", h("p", "gz-kastenkopf", sign(footballSign("club")), h("b", "", narrow && /\p{L}{13}/u.test(row.club.name) ? row.club.short : row.club.name), h("span", "", `Platz ${row.rank}`)), found && (found.what === "live" ? game(found.match, { withGoals: true }) : h("p", "gz-wann", found.what === "next" && !found.match.open && sign(kickoffSign(found.match.time)), h("span", "", when))));
  }
  const ZONE_SIGNS: Record<string, FootballSign> = { champions: "champions", europe: "europe", playoff: "playoff", down: "drop" };
  const FORM = { S: ["win", "Sieg"], U: ["draw", "Unentschieden"], N: ["loss", "Niederlage"] } as const;
  function table(football: Football) {
    const cols = wide ? ["Platz", "", "Verein", "Sp.", "S", "U", "N", "Tore", "Diff.", "Pkt.", "Zuletzt"] : ["Platz", "", "Verein", "Sp.", "Diff.", "Pkt."], one = h("table", "gz-tabelle"), line = h("tr", "");
    cols.forEach((name, n) => { const cell = h("th", n === 2 ? "verein" : n === 10 ? "form" : "", n < 2 ? spoken(n ? "Veränderung" : name) : name); cell.scope = "col"; line.append(cell); }); one.append(h("thead", "", line));
    const cells = ({ club, rank, moved, played, won, drawn, lost, home, away, points, live, form }: Row) => {
      const diff = home - away, mine = club.id === choice.club, pick = button("", { verein: String(club.id) }, h("span", "", wide ? club.name : club.short), mine && sign(footballSign("club"))); pick.setAttribute("aria-pressed", String(mine)); pick.setAttribute("aria-label", `${club.name}${mine ? ", dein Verein" : ", als deinen Verein merken"}`);
      const row = h("tr", mine ? "gz-mein" : "", h("td", "platz", String(rank)), h("td", "weg", moved !== 0 && sign(footballSign(moved > 0 ? "up" : "down")), moved !== 0 && String(Math.abs(moved)), moved !== 0 && spoken(moved > 0 ? " hinauf" : " hinunter")), h("td", "verein", pick), h("td", "", String(played)));
      if (wide) row.append(h("td", "", String(won)), h("td", "", String(drawn)), h("td", "", String(lost)), h("td", "", `${home}:${away}`));
      row.append(h("td", "", diff > 0 ? `+${diff}` : diff < 0 ? `−${-diff}` : "0"), h("td", "punkte", live ? h("span", "gz-spielt", String(points), spoken(", spielt gerade")) : String(points)));
      if (wide) row.append(h("td", "form", ...[...form].map((result) => { const [name, word] = FORM[result as keyof typeof FORM] ?? FORM.U, tile = h("span", "", sign(footballSign(name)), spoken(`${word} `)); tile.title = word; return tile; })));
      return row;
    };
    for (const { zone, rows } of zonesOf(football.table)) {
      const body = h("tbody", zone ?? "mitte");
      if (zone) { const title = h("th", "", sign(footballSign(ZONE_SIGNS[zone])), ZONES[zone]); title.colSpan = cols.length; title.scope = "rowgroup"; body.append(h("tr", "gz-zone", title)); }
      body.append(...rows.map(cells)); one.append(body);
    }
    return one;
  }
  const source = (live: boolean) => h("p", "gz-leise", `${live ? "Gelb: spielt gerade, der Zwischenstand zählt mit. " : ""}Daten: OpenLigaDB. Tore kommen manchmal ein paar Minuten später an.`);

  // --- Die Seiten ---
  function footballPage(): Leaves {
    const { football } = edition, stories = byKey("fussball"), club = own(), about = club ? aboutClub(stories, namesOf(club)) : [], news = [...about, ...stories.filter((one) => !about.includes(one))];
    const top = head("fussball", "Bundesliga", h("span", "gz-zeile", h("span", "", football ? `${football.round}. Spieltag, Saison ${football.season}` : "Spieltag und Tabelle"), (fails.football || (wide && !football?.live)) && stand(edition.footballAt, fails.football)), 7);
    if (!football) { const none: HTMLElement[] = [nothing(fails.football ? "Die Ergebnisse kommen gerade nicht an. Ich versuch es gleich noch einmal." : "Moment, ich hol die Ergebnisse."), ...news.map((one) => story(one))]; return wide ? { left: [top, none[0]], right: none.slice(1) } : { right: [top, ...none] }; }
    if (wide) return { left: [top, clubBox(football), ...round(football, { withGoals: football.live }), h("h3", "gz-tag gz-trenner", sign(pageSign("titel")), "Meldungen"), ...news.slice(0, 8).map((one) => story(one, { text: false }))], right: [h("h3", "gz-tabellenkopf", sign(footballSign("table")), football.live ? "Tabelle, wenn es so bliebe" : "Tabelle"), table(football), source(football.live)] };
    const tab = (key: Part, mark: Mark, name: string) => { const one = button("", { teil: key }, sign(mark), name); one.setAttribute("aria-pressed", String(section === key)); return one; }, chooser = h("div", "gz-teile", tab("spieltag", roundSign(football.round), "Spieltag"), tab("tabelle", footballSign("table"), "Tabelle"), tab("meldungen", pageSign("titel"), "News"));
    return { right: [top, chooser, ...(section === "tabelle" ? [...(club ? [] : [clubBox(football)]), table(football), source(football.live)] : section === "meldungen" ? news.map((one) => story(one)) : [clubBox(football), ...round(football, { withGoals: football.live }), source(false)])] };
  }
  function frontSheet(): Leaves {
    const { paper } = edition, top = head("titel", "Nachrichten", h("span", "gz-zeile", h("span", "", formatDay(host.today())), stand(edition.at, fails.paper)), 4); if (!paper) return { left: [top, loadingText()], right: wide ? [] : [top, loadingText()] };
    const { football } = edition, box = football && choice.club !== null ? clubBox(football, true) : null;
    // Ein Blatt hat zwei Spalten für die Rubriken; schmal stehen sie untereinander.
    const front = frontPage({ ...paper, sections: orderSections(choice).flatMap((key) => paper.sections.filter((one) => one.key === key)) }, box || !wide ? 4 : 5, wide ? 2 : 1), [first, ...others] = front.lead;
    const shorts = front.sections.map(({ key, stories }) => short(key, stories)), lead = first ? story(first, { lead: true }) : null;
    if (!wide) return { right: [top, ...(lead ? [lead] : []), ...(box ? [box] : []), ...others.map((one) => story(one, { text: false })), ...shorts] };
    return { left: [top, ...(lead ? [lead] : []), h("div", "gz-spalten", ...others.map((one) => story(one)), box)], right: [h("div", "gz-spalten gz-raster", ...shorts)] };
  }
  function sheetOf(name: PageName): Leaves {
    if (name === "titel") return frontSheet(); if (name === "fussball") return footballPage();
    const stories = byKey(name), top = head(name, SECTIONS[name].label, h("span", "gz-zeile", h("span", "", formatDay(host.today())), stand(edition.at, fails.paper)), 9), [first, ...rest] = stories;
    if (!first) return { left: [top, edition.paper ? nothing("Hier gibt es gerade nichts Neues.") : loadingText()], right: wide ? [] : [top, edition.paper ? nothing("Hier gibt es gerade nichts Neues.") : loadingText()] };
    const main = [top, story(first, { lead: true })]; return wide ? { left: [...main, ...rest.slice(0, 3).map((one) => story(one))], right: rest.slice(3).map((one) => story(one)) } : { right: [...main, ...rest.map((one) => story(one))] };
  }
  /** Unten auf der Seite: wohin es weitergeht. */
  function foot(name: PageName, side: -1 | 1) {
    const all = order(), at = all.indexOf(name), to = (by: -1 | 1) => { const goal = all[at + by]; return goal && button(`gz-${by < 0 ? "zurueck" : "weiter"}`, { seite: goal }, by < 0 && sign(toolSign("back")), sign(pageSign(goal)), h("span", "", pageLabel(goal)), by > 0 && sign(toolSign("next")), spoken(by < 0 ? ", zurückblättern" : ", weiterblättern")); };
    return h("footer", "gz-fuss", wide ? side < 0 && to(-1) : to(-1), h("span", ""), wide ? side > 0 && to(1) : to(1));
  }
  /** Eine fertige Seite, so wie sie im Buch liegt. */
  const papered = (content: Node[], name: PageName, side: -1 | 1) => [h("div", "gz-papier"), h("div", "gz-innen", h("div", "gz-satz", ...content)), foot(name, side)];
  function fill(name: PageName, onLeft: HTMLElement | null, onRight: HTMLElement) { const { left: l, right: r } = sheetOf(name); onLeft?.replaceChildren(...papered(l ?? [], name, -1)); onRight.replaceChildren(...papered(r, name, 1)); for (const one of [onLeft, onRight]) if (one) one.dataset.seite = name; }
  function paintTabs() {
    // Ist ein Blatt unterwegs und kommt an, gilt schon das neue Register.
    const now = turning?.goal === 1 ? turning.to : page, { football } = edition, live = football?.live ? football.matches.find((match) => match.state === "live" && isOwn(match, choice.club)) : undefined, held = tabs.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.seite : undefined;
    tabs.replaceChildren(...order().map((name) => {
      const counts = name === "fussball" && live?.score, loved = name !== "titel" && choice.sections.includes(name), one = button(`${name === now ? "an" : ""}${loved ? " lieb" : ""}${counts ? " laeuft" : ""}`, { seite: name }, sign(counts ? footballSign("live") : pageSign(name)), h("span", "", counts ? `${wide ? "Fußball " : ""}${live!.score!.home}:${live!.score!.away}` : wide ? pageLabel(name) : tabLabel(name)), loved && !counts && sign(toolSign("star"), "gz-kleinstern"));
      if (name === now) one.setAttribute("aria-current", "page"); one.setAttribute("aria-label", `${pageLabel(name)}${counts ? `, ${live!.home.short} gegen ${live!.away.short} steht ${live!.score!.home} zu ${live!.score!.away}` : ""}${loved ? ", Lieblingsrubrik" : ""}`); return one;
    }));
    if (held) tabs.querySelector<HTMLElement>(`[data-seite="${held}"]`)?.focus({ preventScroll: true });
    // Liegt ein Telefon quer, passen nicht alle Register auf einmal hin.
    if (tabs.scrollHeight > tabs.clientHeight) tabs.querySelector(".an")?.scrollIntoView({ block: "nearest" });
  }
  const scrollers = () => [left, right].map((side) => side.querySelector<HTMLElement>(".gz-innen"));
  /** Neu setzen, ohne dass jemand die Stelle verliert, an der er liest. */
  function refresh() {
    if (turning || moving) { pending = true; return; } pending = false;
    const at = scrollers().map((one) => one?.scrollTop ?? 0), focused = document.activeElement instanceof HTMLElement && box.contains(document.activeElement) ? document.activeElement : null, mark = focused && Object.entries(focused.dataset)[0], inside = focused?.closest(".gz-register, .gz-links, .gz-rechts")?.classList[0];
    fill(page, wide ? left : null, right); paintTabs(); scrollers().forEach((one, n) => { if (one) one.scrollTop = at[n]; });
    if (mark && inside) box.querySelector<HTMLElement>(`.${inside} [data-${mark[0]}="${CSS.escape(mark[1] ?? "")}"]`)?.focus({ preventScroll: true }); else if (focused && !focused.isConnected) box.focus({ preventScroll: true });
  }
  function measure() { const { clientWidth: w, clientHeight: t } = root, now = w >= 1240 && t >= 520 && w / t > 1.15; if (now !== wide || !box.dataset.form) { wide = now; box.dataset.form = wide ? "quer" : "schmal"; if (!wide) left.replaceChildren(); return true; } return false; }

  // --- Blättern ---
  let turning: { leaf: Turning; to: PageName; way: 1 | -1; t: number; v: number; goal: 0 | 1 | null; cover: HTMLElement | null; width: number } | null = null, raf = 0, last = 0;
  type Place = { left: number; top: number; width: number; height: number };
  const place = (one: HTMLElement): Place => ({ left: one.offsetLeft, top: one.offsetTop, width: one.offsetWidth, height: one.offsetHeight }), lays = (one: HTMLElement, { left: l, top: t, width: w, height: t2 }: Place) => { one.style.cssText = `left:${l}px;top:${t}px;width:${w}px;height:${t2}px`; };
  /** Eine Seite, auf der nur graue Zeilen stehen: die Rückseite am Telefon, und aussen die zusammengelegte Zeitung. Sie bleibt liegen, bis sich die Grösse ändert. */
  const blanks = new Map<string, HTMLCanvasElement>();
  function blank(where: Place, title = ""): HTMLCanvasElement {
    const key = `${where.width} ${where.height} ${title} ${sharpness()}`, old = blanks.get(key); if (old) return old; if (blanks.size > 3) blanks.clear();
    const one = h("div", "gz-seite gz-rueck", h("div", "gz-papier"), h("div", "gz-innen", title && h("p", "gz-deckel", sign(pageSign("titel")), title), h("div", "gz-grau", ...Array.from({ length: title && wide ? 4 : 3 }, () => h("div", "gz-zeilen"))))); lays(one, where); book.append(one);
    const made = photograph(one); one.remove(); blanks.set(key, made); return made;
  }
  /** Legt das Blatt bereit: Es zeigt vorn die alte Seite und hinten die neue, und darunter liegt schon, was danach kommt. */
  function lift(to: PageName): void {
    const all = order(), way = all.indexOf(to) > all.indexOf(page) ? 1 : -1, where = place(right), oldRight = photograph(right), oldLeft = wide ? photograph(left) : null;
    fill(to, wide ? left : null, right); for (const one of scrollers()) if (one) one.scrollTop = 0;
    // Nach vorn hebt sich die rechte Seite und wird zur neuen linken; bis sie dort liegt, ist links noch die alte zu sehen. Zurück ist es umgekehrt.
    // Auf einer einzelnen Seite fällt das Blatt nach vorn aus dem Bild, und zurück deckt es die alte zu.
    const front = way > 0 ? oldRight : photograph(right), back = !wide ? blank(where) : way > 0 ? photograph(left) : oldLeft!, cover = way < 0 ? oldRight : oldLeft;
    if (cover) { lays(cover, way < 0 ? where : place(left)); cover.className = "gz-noch"; book.append(cover); }
    const leaf = createLeaf(book, { axis: "quer", ...where, count: wide ? STRIPS.quer : STRIPS.schmal, front, back });
    turning = { leaf, to, way, t: !wide && way < 0 ? OUTSIDE : 0, v: 0, goal: null, cover, width: where.width }; book.classList.add("blaettert"); shows();
  }
  function shows() { if (!turning) return; const { leaf, way, t } = turning, angle = way > 0 ? t : 1 - t; leaf.set(angle); const over = Math.sin(angle * Math.PI); shadow.style.opacity = (0.16 * over).toFixed(3); shadow.style.transform = `scaleX(${(Math.cos(angle * Math.PI) * (wide ? 1 : Math.max(0, Math.sign(0.5 - angle)))).toFixed(3)})`; }
  function lands(over: boolean) {
    if (!turning) return; const { leaf, to, cover } = turning; turning = null; leaf.remove(); cover?.remove(); book.classList.remove("blaettert"); shadow.style.opacity = "0";
    if (over) { page = to; tells(pageLabel(page)); } else fill(page, wide ? left : null, right);
    paintTabs(); if (pending) refresh();
  }
  function turnTo(to: PageName) {
    if (!open || to === page && !turning) return; if (turning) { lands(turning.goal !== 0); if (to === page) return; }
    if (host.calm()) { page = to; fill(page, wide ? left : null, right); for (const one of scrollers()) if (one) one.scrollTop = 0; paintTabs(); tells(pageLabel(page)); return; }
    const focused = document.activeElement?.closest(".gz-register") !== null && document.activeElement !== null; lift(to); turning!.goal = 1; paintTabs(); starts(); if (focused) tabs.querySelector<HTMLElement>(`[data-seite="${to}"]`)?.focus({ preventScroll: true }); else if (!box.contains(document.activeElement)) box.focus({ preventScroll: true });
  }
  const turnBy = (by: -1 | 1) => { const all = order(), goal = all[all.indexOf(turning?.goal === 1 ? turning.to : page) + by]; if (goal) turnTo(goal); };

  // --- Auf und zu ---
  let moving: { way: 1 | -1; t: number; leaf: Turning | null } | null = null;
  function flies(t: number) {
    // `t` läuft von 0 bis 1. Erst kommt sie, dabei klappt die untere Hälfte herunter.
    const { transform, opacity } = standsAt(t, book.clientHeight); book.style.transform = transform; book.style.opacity = opacity;
    moving?.leaf?.set(1 - opensBy(t)); dark.style.opacity = part(t, 0.1, 0.9).toFixed(3); fold.style.opacity = tabs.style.opacity = part(t, 0.72, 1).toFixed(3); out = t;
  }
  /** Zusammengelegt ist sie halb so hoch: Die untere Hälfte beider Seiten hängt als ein Blatt am Knick in der Mitte. */
  function unfolding(): Turning {
    const r = place(right), l = wide ? place(left) : r, width = r.left + r.width - l.left, high = r.height / 2, middle = l.left + width / 2, sharp = sharpness(), [low, c] = canvasOf(width, high, sharp);
    for (const [side, at] of wide ? [[left, l], [right, r]] as const : [[right, r]] as const) c.drawImage(photograph(side), Math.round((at.left - l.left) * sharp), -Math.round(high * sharp));
    book.style.transformOrigin = `${middle}px 50%`; book.style.perspectiveOrigin = `${middle}px 50%`; book.classList.add("faltet");
    return createLeaf(book, { axis: "laengs", left: l.left, top: r.top + high, width, height: high, count: 5, front: low, back: blank({ left: l.left, top: r.top, width, height: high }, "Nachrichten") });
  }
  function starts() { if (raf) return; last = performance.now(); raf = requestAnimationFrame(beat); }
  function beat(now: number) {
    const dt = clamp((now - last) / 1000, 0.001, 0.04); last = now; raf = 0;
    if (moving) {
      moving.t = clamp(moving.t + (moving.way * dt) / (moving.way > 0 ? TIMES.open : TIMES.close), 0, 1); flies(moving.t);
      if (moving.t === (moving.way > 0 ? 1 : 0)) arrives();
    }
    if (turning && turning.goal !== null) {
      // Eine Feder statt einer Uhr: So geht es mit dem Schwung weiter, den der Finger hatte.
      const force = 6.4 / TIMES.turn[wide ? "quer" : "schmal"]; turning.v += ((turning.goal - turning.t) * force * force - 2 * force * turning.v) * dt; turning.t = clamp(turning.t + turning.v * dt, 0, 1); shows();
      if (Math.abs(turning.goal - turning.t) < 0.006 || (!wide && turning.goal === 1 && turning.way > 0 && turning.t > 0.86)) lands(turning.goal === 1);
    }
    if (moving || (turning && turning.goal !== null)) starts();
  }
  function arrives() {
    const { way, leaf } = moving!; moving = null; leaf?.remove(); book.classList.remove("faltet"); book.style.transform = book.style.transformOrigin = book.style.perspectiveOrigin = book.style.opacity = ""; dark.style.opacity = fold.style.opacity = tabs.style.opacity = "";
    if (way < 0) { out = 0; box.hidden = true; left.replaceChildren(); right.replaceChildren(); host.onClose?.(); return; }
    out = 1; if (pending) refresh();
  }
  function opens(at: PageName = "titel") {
    if (open) return turnTo(at); open = true; wayBack.enter(); before = document.activeElement;
    // Ist sie gerade erst auf dem Weg zurück, dreht sie einfach um.
    if (moving && at === page) { moving.way = 1; takesOver(); return; } if (moving) arrives();
    page = order().includes(at) ? at : "titel"; section = "spieltag"; box.hidden = false; measure(); fill(page, wide ? left : null, right); paintTabs(); takesOver();
    if (host.calm()) out = 1; else { moving = { way: 1, t: 0, leaf: unfolding() }; flies(0); starts(); }
  }
  /** Ab jetzt gehören Tasten und Finger der Zeitung, und was dahinter liegt, ist für Vorlesehilfen nicht da. */
  function takesOver() { behind = [...root.children].filter((one): one is HTMLElement => one instanceof HTMLElement && one !== box && !one.inert); for (const one of behind) one.inert = true; box.focus({ preventScroll: true }); tells(pageLabel(page)); host.onOpen?.(); void load(); }
  function closes() {
    if (!open) return; open = false; wayBack.leave(); clearTimeout(asking); if (turning) lands(turning.goal !== 0);
    for (const one of behind) one.inert = false; behind = []; if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    if (host.calm()) { moving = { way: -1, t: 0, leaf: null }; arrives(); return; }
    if (moving) moving.way = -1; else { moving = { way: -1, t: 1, leaf: unfolding() }; flies(1); } starts();
  }

  const wayBack = createWayBack("zeitung", (inside) => (inside ? opens(page) : closes()), signal);

  // --- Was man tun kann ---
  let drag: { id: number; x0: number; y0: number; x: number; at: number; v: number; on: boolean } | null = null, dragged = -1e9;
  box.addEventListener("click", (event) => {
    if (performance.now() - dragged < 350) { event.preventDefault(); return; } const target = event.target as Element; 
    // Wer zweimal tippt, um sie zu öffnen, soll sie mit dem zweiten Mal nicht gleich wieder schliessen.
    if (target === dark || target === box) { if (!moving) closes(); return; }
    const pressed = target.closest<HTMLButtonElement>("button"); if (!pressed || !box.contains(pressed)) return; const { tu, seite, stern, verein, teil } = pressed.dataset;
    if (tu === "zu") closes(); else if (seite) turnTo(seite as PageName);
    else if (stern) { chooses(toggleSection(choice, stern as SectionKey)); refresh(); tells(choice.sections.includes(stern as SectionKey) ? `${SECTIONS[stern as SectionKey].label} steht jetzt vorn.` : `${SECTIONS[stern as SectionKey].label} steht wieder weiter hinten.`); }
    else if (verein) { const id = Number(verein); chooses({ ...choice, club: choice.club === id ? null : id }); refresh(); const club = own(); tells(club ? `${club.name} ist jetzt dein Verein.` : "Kein Verein gemerkt."); }
    else if (teil) { section = teil as Part; refresh(); const [, inner] = scrollers(); if (inner) inner.scrollTop = 0; }
  }, { signal });
  book.addEventListener("pointerdown", (event) => { if (event.pointerType === "mouse" || !event.isPrimary || moving) return; if (turning?.goal !== undefined && turning?.goal !== null) return; drag = { id: event.pointerId, x0: event.clientX, y0: event.clientY, x: event.clientX, at: performance.now(), v: 0, on: false }; }, { signal });
  box.addEventListener("pointermove", (event) => {
    if (!drag || drag.id !== event.pointerId) return; const dx = event.clientX - drag.x0, dy = event.clientY - drag.y0, now = performance.now(), dt = Math.max(1, now - drag.at);
    drag.v += ((event.clientX - drag.x) / dt - drag.v) * 0.45; drag.x = event.clientX; drag.at = now;
    if (!drag.on) { if (Math.hypot(dx, dy) < 9) return; if (Math.abs(dx) < Math.abs(dy) * 1.15) { drag = null; return; } const all = order(), to = all[all.indexOf(page) + (dx < 0 ? 1 : -1)]; if (!to || host.calm()) { if (to) { dragged = now; turnTo(to); } drag = null; return; } drag.on = true; drag.x0 = event.clientX; box.setPointerCapture(event.pointerId); lift(to); return; }
    if (turning) { const from = !wide && turning.way < 0 ? OUTSIDE : 0; turning.t = clamp(from + ((1 - from) * (-dx * turning.way)) / (turning.width * 0.95), 0, 1); shows(); }
  }, { signal });
  const lets = (event: PointerEvent) => { if (!drag || drag.id !== event.pointerId) return; const { on, v, at } = drag; drag = null; if (!on || !turning) return; dragged = performance.now(); const speed = performance.now() - at > 90 ? 0 : (-v * turning.way * 1000) / turning.width; turning.v = speed; turning.goal = event.type !== "pointercancel" && fallsOver(turning.t, speed) ? 1 : 0; paintTabs(); starts(); };
  box.addEventListener("pointerup", lets, { signal }); box.addEventListener("pointercancel", lets, { signal });
  let wheel = 0; box.addEventListener("wheel", (event) => { event.stopPropagation(); if (Math.abs(event.deltaX) < 24 || Math.abs(event.deltaX) < Math.abs(event.deltaY) * 1.5) return; event.preventDefault(); const now = performance.now(); if (now - wheel < 700) return; wheel = now; turnBy(event.deltaX > 0 ? 1 : -1); }, { signal, passive: false });
  // Vor allen anderen: Solange sie offen ist, gehören die Tasten ihr und nicht dem Zimmer dahinter.
  addEventListener("keydown", (event) => {
    if (!open || event.altKey || event.metaKey || event.ctrlKey) return; const { key } = event, side = { ArrowLeft: -1, ArrowRight: 1, PageUp: 0, PageDown: 0 }[key] as -1 | 0 | 1 | undefined, scroll = { ArrowUp: -70, ArrowDown: 70, PageUp: -0.85, PageDown: 0.85 }[key];
    if (key === "Escape") closes(); else if (side) turnBy(side); else if (scroll) { const over = document.activeElement?.closest(".gz-links") ? 0 : wide && !document.activeElement?.closest(".gz-rechts") ? 0 : 1, inner = scrollers()[over] ?? scrollers()[1]; inner?.scrollBy({ top: Math.abs(scroll) < 1 ? scroll * inner.clientHeight : scroll, behavior: host.calm() ? "auto" : "smooth" }); }
    else if (key === "Tab") { const stops = [...box.querySelectorAll<HTMLElement>("button, a[href]")].filter((one) => one.offsetParent !== null), edge = event.shiftKey ? stops[0] : stops[stops.length - 1]; if (document.activeElement === edge || document.activeElement === box && event.shiftKey) { event.preventDefault(); (event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus(); } event.stopImmediatePropagation(); return; }
    else { if (key.length === 1 && key !== " ") event.stopImmediatePropagation(); return; }
    event.preventDefault(); event.stopImmediatePropagation();
  }, { signal, capture: true });
  addEventListener("resize", () => { if (!open && !moving) return; if (turning) lands(turning.goal !== 0); if (measure()) refresh(); }, { signal });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && open) void load(); }, { signal }); addEventListener("online", () => { if (open) void load(); }, { signal });

  return {
    open: opens, close: closes, warm() { const now = performance.now(); if (open || now - warmed < PAPER_MINUTES * 60_000) return; warmed = now; void load(); },
    get isOpen() { return open; }, get wanted() { return !open && wayBack.here; }, get out() { return out; }, get moves() { return moving !== null || turning !== null; },
    stop() { life.abort(); clearTimeout(asking); cancelAnimationFrame(raf); box.remove(); },
  };
}
