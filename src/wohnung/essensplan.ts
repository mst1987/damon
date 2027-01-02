import { mealAt, type MealBook, type StockItem } from "@/lib/essen";
import { dishOf } from "@/lib/essen-antworten";
import type { MealStep } from "@/lib/essen-daten";
import { mealWish } from "@/lib/essen-verstehen";
import { wareFor } from "@/lib/ware";
import type { Now } from "@/lib/zeit";
import { fillOf, picture, type Shown } from "@/wohnung/essensplan-bilder";
import {
  aboutAvoided, aboutIngredient, aboutStock, aheadOf, askAt, avoidedPicture, broken, canMove, canTake, foresee, haveStep, ideaCards, isDeep, proposals, readField, recipeOf, restCard, shopTile, shortDay, stockOf, stockTile, talkAt, weekCards, zonesOf,
  type DayCard, type PlanPlace, type Recipe, type Zone,
} from "@/wohnung/essensplan-stand";
import { createWayBack } from "@/wohnung/ruecktaste";
import type { Call, MealPlace, Said } from "@/wohnung/vertrag";
import type { Answer, Talk } from "@/wohnung/worte";

/**
 * Der Essensplan: Aus der Küche hebt sich die Arbeitsplatte zu uns, darauf liegen
 * die Karten der Woche. Ein Gericht geht als Rezept auf, der Kühlschrank zeigt, was
 * dafür da sein muss. Es ist echter Text über der Leinwand, Damon bleibt darüber zu
 * sehen und spricht wie immer. Bewegt wird die Platte nur von unten herauf, nie zur
 * Seite; nur eine Karte, die man in der Hand hat, geht mit dem Finger mit.
 */

export type MealPlanHost = {
  calm: () => boolean; wide: () => boolean; now: () => Now;
  load: () => Promise<MealBook | null>;
  run: (call: Call) => Promise<Said>;
  says: (talk: Talk) => void;
  /** Der Zettel, mit dem diese Sache auf der Einkaufsliste hängt. */ listed: (name: string) => string | null;
  /** Zur Einkaufsliste. */ shopping: () => void;
  /** Was im Feld steht, solange es leer ist, hat sich geändert. */ onAsk?: () => void;
  onOpen?: () => void; onClose?: () => void;
};
export type MealPlan = {
  open: (place?: MealPlace) => void; close: () => void; /** Eine Ebene zurück: vom Rezept zur Woche, von dort ins Zimmer. */ back: () => void;
  /** Sagt wieder, was zu dem gehört, was man gerade sieht. */ speak: () => void;
  /** Führt etwas aus, solange der Plan offen ist, und zeigt danach den neuen Stand. */ take: (call: Call) => void;
  /** Ein getippter Satz. `false`: Damit hat der Plan nichts zu tun. */ submit: (text: string) => boolean;
  /** Ein Gericht an einen anderen Tag. */ moves: () => void;
  refresh: () => void;
  readonly placeholder: string; readonly isOpen: boolean; readonly place: PlanPlace;
  /** Steht der Plan in der Adresse? */ readonly wanted: boolean;
  stop: () => void;
};

const KEY = "damon.essen", HOLD = 260, SORRY = "Das hat nicht geklappt. Versuch es gleich noch einmal.", GOOD: Answer = { label: "Gut", close: true };
type Inside = Node | string | null | false | undefined;
const h = <T extends keyof HTMLElementTagNameMap>(name: T, look = "", ...inside: readonly Inside[]): HTMLElementTagNameMap[T] => { const one = document.createElement(name); if (look) one.className = look; one.append(...inside.filter((part): part is Node | string => part !== null && part !== false && part !== undefined && part !== "")); return one; };
const text = (what: string, look: string) => what !== "" && h("span", look, what);

/** `before` ist das erste Element, das darüber bleibt: das Feld, und dahinter Damons Blase und die Antworten. */
export function createMealPlan(root: HTMLElement, before: Element | null, host: MealPlanHost): MealPlan {
  const life = new AbortController(), { signal } = life;
  const box = h("section", "we"), above = h("div", "we-drueber"), plate = h("div", "we-platte"), area = h("div", "we-flaeche"), fridge = h("div", "we-schrank"), aloud = h("p", "we-leser");
  box.hidden = true; box.tabIndex = -1; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Essensplan"); aloud.setAttribute("aria-live", "polite");
  plate.append(h("div", "we-holz"), area); box.append(above, plate, fridge, aloud); root.insertBefore(box, before);

  let open = false, place: PlanPlace = { view: "woche" }, shownView = "", round = 0, skipped: string[] = [], drawer = false, behind: HTMLElement[] = [], focused: Element | null = null, closing: ReturnType<typeof setTimeout> | undefined, waiting: ReturnType<typeof setTimeout> | undefined;
  let base: MealBook | null = null, asked = 0, newest = 0; const pending: MealStep[] = [];
  const acts = new Map<string, () => void>();

  // --- Der Stand ---
  const recall = (): MealBook | null => { try { const old = JSON.parse(localStorage.getItem(KEY) ?? "null") as MealBook | null; return old && Array.isArray(old.plan) && Array.isArray(old.avoid) && old.now ? { ...old, now: host.now() } : null; } catch { return null; } };
  const keep = (book: MealBook) => { try { localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* Gesperrter oder voller Speicher: Dann gibt es ohne Netz eben keinen alten Plan. */ } };
  /** Was man sieht: der letzte Stand und alles, was gerade auf dem Weg ist. */
  const book = (): MealBook | null => base && pending.reduce(foresee, base);
  async function fetches(): Promise<void> {
    asked += 1; const mine = asked, fresh = await host.load().catch(() => null);
    if (signal.aborted || mine < newest) return; newest = mine;
    if (fresh) { base = fresh; keep(fresh); } else if (base) base = { ...base, now: host.now(), stuck: true };
  }
  const ideas = (from: MealBook) => (place.view === "vorschlag" ? proposals(from, skipped) : []);

  // --- Bauen ---
  /** Alles zum Antippen hat einen Namen: So findet der Fokus nach dem Neuzeichnen zurück. */
  function button(key: string, look: string, act: () => void, ...inside: readonly Inside[]) { const one = h("button", look, ...inside); one.type = "button"; one.dataset.key = key; acts.set(key, act); return one; }
  const shows = (what: Shown, look = "", fill?: Parameters<typeof picture>[1]) => { const one = picture(what, fill); if (look) one.classList.add(look); return one; };

  function dayCard(one: DayCard, from: MealBook) {
    const { day, look } = one, card = button(`tag-${day}`, "we-karte we-tag", () => tapsDay(one, from), h("span", "we-wann", h("b", "", one.name), one.name !== "Heute" && h("i", "", one.date), text(one.note === "aus dem Haushalt" ? "" : one.note, "we-dazu")), shows(one.picture), h("span", "we-name", broken(one.label)), one.from !== "" && h("span", "we-davon", one.from), one.double && h("span", "we-zwei", "2 Tage"), one.note === "aus dem Haushalt" && shows({ kind: "ding", name: "haus" }, "we-haus"));
    if (one.label.length > 17) card.dataset.lang = ""; card.dataset.look = look; card.setAttribute("aria-label", one.spoken); if (place.view === "ideen" && place.day === day) card.dataset.hier = "";
    if (place.view === "woche" && canMove(from, day) && !from.stuck) card.dataset.zieht = "";
    if (place.view === "umhaengen" && look !== "ziel" && look !== "gewaehlt") card.disabled = true;
    return h("li", "", card);
  }
  function tile(key: string, look: string, what: Shown, name: string, line: string, more: Inside, act: () => void) { return h("li", look, button(key, "we-karte we-kachel", act, shows(what), h("span", "we-worte", h("b", "", name), h("span", "we-zeile", line), more))); }
  function week(from: MealBook) {
    const list = h("ol", "we-woche", ...weekCards(from, place, ideas(from)).map((one) => dayCard(one, from))), stock = stockTile(from), shop = shopTile(from); list.setAttribute("aria-label", "Die nächsten sieben Tage");
    if (place.view === "ideen") return list;
    const fridgeTile = tile("kachel-schrank", "we-kuehl", { kind: "ding", name: "kuehlschrank" }, "Kühlschrank", stock.text, stock.missing > 0 && h("span", "we-was", stock.names), () => goes({ view: "schrank" })); if (stock.missing > 0) fridgeTile.dataset.fehlt = "";
    list.append(fridgeTile, tile("kachel-liste", "we-korb", { kind: "ding", name: "korb" }, "Einkauf", shop.text, shop.names.length > 0 && h("span", "we-was we-sachen", ...shop.names.map((name) => shows({ kind: "ware", name: wareFor(name) }))), shops));
    return list;
  }
  function choice(from: MealBook, day: string) {
    const cards = ideaCards(from, day).map((one, n) => h("li", "", button(`idee-${n}`, "we-karte we-idee", () => void performs(one.call), shows(one.picture), h("span", "we-worte", h("b", "", broken(one.title)), h("span", "we-grund", one.reason), h("span", "we-zeile", [one.minutes, one.note].filter(Boolean).join(", "))))));
    const rest = restCard(from, day); if (rest) cards.push(h("li", "we-rest", button("reste", "we-karte we-idee", () => void performs(rest.call), shows(rest.picture), h("span", "we-worte", h("b", "", rest.label), h("span", "we-grund", "Ist schon gekocht.")))));
    const list = h("ul", "we-ideen", ...cards); list.setAttribute("aria-label", "Vorschläge"); return list;
  }
  function check(key: string, label: string, on: boolean, unsure: boolean, act: () => void) { const one = button(key, "we-haken", act, on && shows({ kind: "ding", name: "haken" }), !on && unsure && "?"); one.setAttribute("role", "checkbox"); one.setAttribute("aria-checked", String(on)); one.setAttribute("aria-label", label); return one; }
  function sheet(recipe: Recipe, from: MealBook) {
    const { day, meal, dish, rows, twice } = recipe, steps = dish.steps.length > 0 && !meal.leftover, name = h("h2", "", meal.leftover ? "Reste" : broken(meal.title)), facts = h("p", "we-daten", ...recipe.facts.map((fact) => h("span", "", fact))); let days: HTMLElement | null = null;
    const top = h("header", "we-kopf", shows(recipe.picture), h("div", "", name, meal.leftover && meal.title !== "Reste" && h("p", "we-wovon", meal.title), facts, meal.note && h("p", "we-notiz", meal.note), dish.id !== null && !meal.leftover && h("p", "we-buch", "aus eurem Rezeptbuch"), recipe.fixed && !from.stuck && h("p", "we-buch", "aus dem Haushalt")));
    if (twice) {
      const pick = (on: boolean) => { const one = button(on ? "zwei-tage" : "ein-tag", "", () => { if (twice.on !== on && twice.call) void performs(twice.call); }, on ? "2 Tage" : "1 Tag"); one.setAttribute("aria-pressed", String(twice.on === on)); one.disabled = !twice.call && twice.on !== on; return one; };
      days = h("div", "we-tage-wahl", h("span", "", "Reicht für"), pick(false), pick(true), text(twice.why, "we-warum")); days.setAttribute("role", "group"); days.setAttribute("aria-label", "Für wie viele Tage kochen?");
      if (host.wide()) top.append(days);
    }
    const inner = h("div", "we-rezept-innen"), one = h("article", `we-rezept${steps ? " we-mit-schritten" : ""}${rows.length === 0 ? " we-klein" : ""}`, top, inner); one.setAttribute("aria-label", `${meal.title}, Rezept`);
    if (rows.length > 0) {
      const list = h("ul", "we-zutaten", ...rows.map((row) => {
        const on = row.state === "liste" || row.state === "wagen", item = h("li", "", button(`zutat-${row.name}`, "we-zutat", () => host.says(aboutIngredient(from, meal, row)), shows({ kind: "ware", name: wareFor(row.name) }, "", fillOf(row.state)), h("span", "", h("b", "", row.name), h("span", "", row.about))),
          check(`da-${row.name}`, `${row.name}: hab ich`, row.state === "da", row.state === "vielleicht", () => void performs(haveStep(row), true)), check(`liste-${row.name}`, `${row.name}: auf die Liste`, on, false, () => lists(row.name, row.amount, on)));
        item.dataset.state = row.state; return item;
      }));
      const ingredients = h("div", "we-teil we-rollt", h("div", "we-spalten", !host.wide() && days, h("span", "", "hab ich"), h("span", "", "Liste")), list); ingredients.dataset.rollt = "zutaten"; inner.append(ingredients);
      const { missing } = recipe; if (missing) inner.append(button("alle", "we-alle", () => void performs(missing), shows({ kind: "ding", name: "korb" }), recipe.count === 1 ? "Was fehlt, auf die Liste" : `Alle ${recipe.count} fehlenden auf die Liste`));
    } else inner.append(h("p", "we-teil we-ohne", meal.leftover ? "Reste brauchen keine Zutaten. Aufwärmen genügt." : "Hier stehen noch keine Zutaten."));
    if (steps) {
      const how = h("div", "we-teil we-schritte", h("h3", "", "So geht es"), h("ol", "", ...dish.steps.map((line) => h("li", "", line)))); inner.append(how); how.classList.add("we-rollt"); how.dataset.rollt = "schritte";
      if (dish.photo && dish.id) { const photo = h("img", "we-foto"); photo.alt = `${meal.title}, Foto aus eurem Rezeptbuch`; photo.loading = "lazy"; photo.addEventListener("error", () => photo.remove()); photo.src = `/api/essen/bild?gericht=${encodeURIComponent(dish.id)}`; how.append(photo); }
    }
    one.dataset.day = day; return one;
  }
  function never(from: MealBook) {
    const list = h("ul", "we-nie", ...from.avoid.map(({ name, strict }) => { return h("li", "", button(`nie-${name}`, "we-zutat", () => host.says(aboutAvoided(name, strict)), shows(avoidedPicture(name)), h("span", "", h("b", "", name), strict && h("span", "we-streng", "vertragt ihr nicht"))), shows({ kind: "ding", name: "verbot" }, "we-verbot")); }));
    return h("article", "we-rezept we-liste", h("header", "we-kopf", h("div", "", h("h2", "", "Essen wir nicht"), h("p", "we-daten", h("span", "", from.avoid.length === 0 ? "noch nichts gelernt" : `${from.avoid.length} ${from.avoid.length === 1 ? "Eintrag" : "Einträge"}`)))), h("div", "we-rezept-innen", from.avoid.length > 0 ? Object.assign(list, { tabIndex: -1 }) : h("p", "we-teil we-ohne", "Sag zum Beispiel: Wir essen keine Pilze.")));
  }

  // --- Der Kühlschrank ---
  function ware(item: StockItem, from: MealBook) {
    const { name, state, amount, uses } = item, today = from.now.day, on = state === "liste" || state === "wagen";
    const one = button(`ware-${name}`, "we-ware", () => host.says(aboutStock(from, item)), h("span", "we-stelle", shows({ kind: "ware", name: wareFor(name) }, "", fillOf(state)), state === "vielleicht" && h("i", "", "?"), on && shows({ kind: "ding", name: "korb" }, "we-gelistet")), h("b", "", broken(name)), h("span", "we-menge", on ? (state === "wagen" ? "im Wagen" : "auf der Liste") : amount ? `${amount}${/^[\d½¼¾⅓]+$/.test(amount) ? " Stück" : ""}` : state === "fehlt" ? "fehlt wohl" : ""), h("span", "we-wofuer", ...uses.slice(0, 3).flatMap(({ day, title }) => [shows(dishOf(title)), h("i", "", shortDay(day, today).slice(0, 2).replace("He", "Heute"))])));
    one.dataset.state = state; one.dataset.viele = String(Math.min(3, uses.length)); return h("li", "", one);
  }
  function zone({ place: at, name, items, note, missing }: Zone, from: MealBook, wide: boolean) {
    const shut = !wide && (at === "vorrat") !== drawer, label = h("span", "we-fachname", h("b", "", name), h("span", missing ? "we-fehlt" : "", note));
    const part = h("section", "we-fach"); part.dataset.fach = at; part.setAttribute("aria-label", name); part.style.setProperty("--reihen", String(Math.max(1, Math.ceil(items.length / 3)))); if (shut) part.dataset.zu = "";
    if (!shut) { const list = h("ul", "we-waren we-rollt", ...items.map((item) => ware(item, from))); list.dataset.rollt = at; part.append(items.length > 0 ? list : h("p", "we-leer", note ? "Hierfür ist nichts geplant." : "Hier ist noch nichts bekannt.")); }
    // Am Telefon ist immer nur eines offen: oben die Kühlung oder unten die Schublade.
    if (!wide && (at === "vorrat" || shut)) { const pull = button(`fach-${at}`, "we-griff", () => { drawer = at === "vorrat" ? !drawer : false; render(); }, label, h("i", "we-auf")); pull.setAttribute("aria-expanded", String(!shut)); part.append(pull); } else part.append(label);
    return part;
  }
  function cupboard(from: MealBook) {
    const wide = host.wide(), stock = stockOf(from), zones = zonesOf(stock, aheadOf(from).bare.length > 0), count = from.shopping.length;
    const body = h("div", "we-koerper", ...zones.map((one) => zone(one, from, wide)));
    const note = button("zettel", "we-zettel", shops, wide ? h("b", "", "Einkauf") : shows({ kind: "ding", name: "korb" }), ...(wide ? [h("span", "we-punkte", ...(count > 0 ? from.shopping.slice(0, 9).map(({ name }) => h("span", "", shows({ kind: "ware", name: wareFor(name) }), name)) : [h("span", "", "Nichts zu holen")]), count > 9 && h("span", "", `und ${count - 9} weitere`))] : [h("b", "", String(count))])); note.setAttribute("aria-label", `Einkaufsliste, ${shopTile(from).text}`);
    return [body, h("div", "we-tuer", note)];
  }

  // --- Zeichnen ---
  function render() {
    if (!open) return; const from = book(), wide = host.wide(), view = place.view, active = document.activeElement?.closest<HTMLElement>("[data-key]")?.dataset.key, scrolled = new Map([...box.querySelectorAll<HTMLElement>("[data-rollt]")].map((one) => [one.dataset.rollt, one.scrollTop]));
    acts.clear(); drag = null; box.dataset.view = view; box.classList.toggle("we-quer", wide); box.classList.toggle("we-frisch", shownView !== view); box.classList.toggle("we-steht", view === "schrank");
    if (!from) { area.replaceChildren(); fridge.replaceChildren(); return; }
    if (view === "schrank") { fridge.replaceChildren(...cupboard(from)); if (area.childElementCount === 0) area.replaceChildren(week(from)); }
    else {
      const recipe = place.view === "gericht" ? recipeOf(from, place.day) : null, parts: HTMLElement[] = [];
      if (wide || view === "woche" || view === "vorschlag" || view === "umhaengen") parts.push(week(from)); else if (view === "gericht" && !recipe) parts.push(week(from));
      if (place.view === "ideen") parts.push(choice(from, place.day)); if (recipe) parts.push(sheet(recipe, from)); if (view === "nicht") parts.push(never(from));
      // Hinter dem Rezept liegt die Woche nur noch als Bild.
      if (parts.length > 1 && (recipe || view === "nicht")) parts[0].inert = true;
      area.replaceChildren(...parts);
    }
    for (const one of box.querySelectorAll<HTMLElement>("[data-rollt]")) one.scrollTop = shownView === view ? (scrolled.get(one.dataset.rollt) ?? 0) : 0;
    shownView = view; if (active) box.querySelector<HTMLElement>(`[data-key="${CSS.escape(active)}"]`)?.focus({ preventScroll: true });
  }
  function speak() { const from = book(); if (!open || !from) return; host.says(talkAt(from, place, { ideas: ideas(from), round, wide: host.wide() })); }

  // --- Wohin ---
  function goes(next: PlanPlace, silent = false) {
    if (next.view !== "vorschlag") skipped = []; round = 0; if (next.view === "schrank") drawer = false; place = next; if (isDeep(next)) inner.enter(); else inner.leave();
    render(); host.onAsk?.(); if (!silent) speak();
  }
  function back() { if (!open) return; if (place.view === "umhaengen") goes({ view: "gericht", day: place.day }); else if (isDeep(place)) goes({ view: "woche" }); else closes(); }
  function shops() { closes(); host.shopping(); }
  function opens(next: PlanPlace = { view: "woche" }) {
    if (open) return goes(next);
    open = true; clearTimeout(closing); base = base ? { ...base, now: host.now() } : recall(); focused = document.activeElement; shownView = ""; place = next; round = 0; skipped = []; drawer = false; outer.enter(); if (isDeep(next)) inner.enter();
    box.hidden = false; render(); void box.offsetHeight; box.classList.add("we-da"); root.classList.add("we-offen");
    // Blase, Antworten und Feld gehören dazu. Alles andere ist so lange nicht da, auch nicht für Vorlesehilfen.
    behind = [...root.children].slice(0, [...root.children].indexOf(box)).filter((one): one is HTMLElement => one instanceof HTMLElement && !one.inert); for (const one of behind) one.inert = true; box.focus({ preventScroll: true });
    host.onOpen?.(); host.onAsk?.(); const had = base !== null; if (had) speak(); else waiting = setTimeout(() => { if (!base && open) host.says({ text: "Moment, ich sehe nach.", answers: [] }); }, 500);
    void fetches().then(() => { clearTimeout(waiting); if (!open || signal.aborted) return; if (!base) { host.says({ text: "Ich komme gerade nicht an den Plan. Versuch es gleich noch einmal.", answers: [{ label: "Zurück", then: { act: "back" } }] }); return; } if (place.view === "gericht" && !mealAt(base.plan, place.day)) place = { view: "ideen", day: place.day }; render(); host.onAsk?.(); speak(); });
  }
  function closes(byKey = false) {
    if (!open) return; open = false; clearTimeout(waiting); root.classList.remove("we-offen"); box.classList.remove("we-da");
    for (const one of behind) one.inert = false; behind = []; if (focused instanceof HTMLElement && focused.isConnected) focused.focus({ preventScroll: true });
    // Zwei Einträge im Verlauf: Der äussere geht erst, wenn der innere weg ist, sonst nähme ein Schritt nur den oberen mit.
    if (!byKey) { if (isDeep(place) && inner.here) { addEventListener("popstate", () => outer.leave(), { signal, once: true }); inner.leave(); } else outer.leave(); }
    closing = setTimeout(() => { if (!open) { box.hidden = true; area.replaceChildren(); fridge.replaceChildren(); acts.clear(); } }, host.calm() ? 0 : 420); host.onClose?.();
  }
  /** Das Rezept liegt auf der Woche. Für die Woche gilt auch diese Adresse als „offen“, sonst ginge sie darunter zu. */
  const outer = createWayBack("essen", (inside) => (inside ? opens() : closes(true)), signal, { history, location: { get pathname() { return location.pathname; }, get search() { return location.search.replace("ort=essen-tag", "ort=essen"); } }, addEventListener: (name, run, options) => addEventListener(name, run, options) });
  let lastDeep: PlanPlace = { view: "schrank" };
  const inner = createWayBack("essen-tag", (inside) => { if (inside) { if (open) goes(lastDeep); } else if (open && isDeep(place)) { lastDeep = place; goes({ view: "woche" }); } }, signal);

  // Wurde mit offenem Rezept neu geladen, fängt es wieder bei der Woche an.
  if (inner.here) history.replaceState(null, "", `${location.pathname}${location.search.replace("ort=essen-tag", "ort=essen")}`);

  // --- Was man tun kann ---
  async function performs(step: MealStep, quiet = false) {
    pending.push(step); const { kind } = step;
    if (kind === "week" || kind === "leftover" || kind === "clear" || kind === "swap" || (kind === "set" && place.view !== "gericht")) goes({ view: "woche" }, true); else { if (kind === "no") round += 1; render(); }
    const said = await host.run({ do: "meal", step }).catch((): Said => ({ ok: false, text: SORRY }));
    await tells(said, quiet || kind === "no", step);
  }
  async function tells(said: Said, quiet: boolean, step?: MealStep) {
    if (signal.aborted) return; await fetches(); if (step) pending.splice(pending.indexOf(step), 1); if (!open) return; render();
    const more = said.replies ?? [], undo: Answer[] = said.undo && more.length < 3 ? [{ label: "Rückgängig", call: { do: "undo", undo: said.undo } }] : [];
    if (said.ok && quiet && more.length === 0) return speak();
    host.says({ text: said.text, answers: more.length > 0 ? [...more, ...undo] : [...undo, GOOD] });
  }
  function lists(name: string, amount: string | null, on: boolean) {
    if (!on) return void performs({ kind: "list", items: [{ name, amount }] }, true);
    const id = host.listed(name); if (id) void host.run({ do: "remove", id }).then((said) => tells(said, false)); else host.says({ text: `${name} steht auf der Einkaufsliste. Dort nimmst du es auch wieder herunter.`, answers: [GOOD] });
  }
  function tapsDay({ day, look }: DayCard, from: MealBook) {
    if (place.view === "umhaengen") return look === "ziel" ? void performs({ kind: "swap", from: place.day, to: day, seen: { [place.day]: mealAt(from.plan, place.day)?.title ?? null, [day]: mealAt(from.plan, day)?.title ?? null } }) : back();
    if (look === "idee") { const one = ideas(from).find((idea) => idea.day === day); if (one) { skipped.push(one.key); render(); speak(); } return; }
    goes(mealAt(from.plan, day) ? { view: "gericht", day } : { view: "ideen", day });
  }

  // Eine Karte in die Hand nehmen: mit der Maus gleich, mit dem Finger nach kurzem Halten.
  type Drag = { id: number; day: string; card: HTMLElement; x: number; y: number; on: boolean; timer: ReturnType<typeof setTimeout> | undefined; spots: { day: string; card: HTMLElement; rect: DOMRect }[]; over: string | null };
  let drag: Drag | null = null, dropped = -1e9;
  function lifts(one: Drag) { const from = book(); if (!from || drag !== one) return; one.on = true; box.setPointerCapture(one.id); box.classList.add("we-zieht"); one.card.classList.add("we-hand"); one.spots = [...area.querySelectorAll<HTMLElement>(".we-tag")].flatMap((card) => { const day = card.dataset.key!.slice(4); return day !== one.day && canTake(from, day) ? [{ day, card, rect: card.getBoundingClientRect() }] : []; }); for (const { card } of one.spots) card.dataset.nimmt = ""; navigator.vibrate?.(8); follows(one, 0, 0); }
  function follows(one: Drag, x: number, y: number) { one.card.style.transform = `translate(${x}px, ${y}px) rotate(2.5deg) scale(1.05)`; const at = one.spots.find(({ rect }) => one.x + x > rect.left && one.x + x < rect.right && one.y + y > rect.top && one.y + y < rect.bottom) ?? null; if (at?.day === one.over) return; one.over = at?.day ?? null; for (const spot of one.spots) spot.card.toggleAttribute("data-hierhin", spot === at); }
  function drops(keep: boolean) {
    const one = drag; drag = null; if (!one) return; clearTimeout(one.timer); if (!one.on) return; dropped = performance.now(); box.classList.remove("we-zieht"); one.card.classList.remove("we-hand"); one.card.style.transform = ""; for (const { card } of one.spots) { card.removeAttribute("data-nimmt"); card.removeAttribute("data-hierhin"); }
    const from = book(); if (keep && one.over && from) void performs({ kind: "swap", from: one.day, to: one.over, seen: { [one.day]: mealAt(from.plan, one.day)?.title ?? null, [one.over]: mealAt(from.plan, one.over)?.title ?? null } });
  }
  area.addEventListener("pointerdown", (event) => { const card = (event.target as Element).closest<HTMLElement>("[data-zieht]"); if (!card || !event.isPrimary || event.button !== 0) return; const one: Drag = { id: event.pointerId, day: card.dataset.key!.slice(4), card, x: event.clientX, y: event.clientY, on: false, timer: undefined, spots: [], over: null }; drag = one; if (event.pointerType !== "mouse") one.timer = setTimeout(() => lifts(one), HOLD); }, { signal });
  box.addEventListener("pointermove", (event) => { if (!drag || drag.id !== event.pointerId) return; const x = event.clientX - drag.x, y = event.clientY - drag.y; if (drag.on) follows(drag, x, y); else if (Math.hypot(x, y) > 7) { if (event.pointerType === "mouse") { lifts(drag); if (drag?.on) follows(drag, x, y); } else { clearTimeout(drag.timer); drag = null; } } }, { signal });
  box.addEventListener("pointerup", (event) => { if (drag?.id === event.pointerId) drops(true); }, { signal }); box.addEventListener("pointercancel", (event) => { if (drag?.id === event.pointerId) drops(false); }, { signal });
  box.addEventListener("contextmenu", (event) => event.preventDefault(), { signal }); box.addEventListener("wheel", (event) => event.stopPropagation(), { signal, passive: true });
  box.addEventListener("click", (event) => { const target = event.target as Element; if (performance.now() - dropped < 350) { event.preventDefault(); return; } if (target === above) return back(); const key = target.closest<HTMLButtonElement>("[data-key]")?.dataset.key; if (key) acts.get(key)?.(); }, { signal });
  // Vor dem Zimmer: Solange der Plan offen ist, gehören ihm die Pfeiltasten. Getippt wird weiter ins Feld.
  addEventListener("keydown", (event) => {
    if (!open || event.altKey || event.metaKey || event.ctrlKey) return; const { key } = event, typing = document.activeElement instanceof HTMLInputElement;
    if (key === "Escape") { if (typing) (document.activeElement as HTMLElement).blur(); else back(); event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (typing || !/^(Arrow|Page|Home|End)/.test(key)) return; event.stopImmediatePropagation();
    const row = [...area.querySelectorAll<HTMLButtonElement>(".we-woche .we-karte:not(:disabled), .we-ideen .we-karte")].filter((one) => !one.closest("[inert]")), at = row.indexOf(document.activeElement as HTMLButtonElement), way = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: host.wide() ? -7 : -3, ArrowDown: host.wide() ? 7 : 3 }[key];
    if (way === undefined || row.length === 0) return; event.preventDefault(); row[at < 0 ? 0 : Math.min(row.length - 1, Math.max(0, at + way))].focus({ preventScroll: true });
  }, { signal, capture: true });
  addEventListener("resize", () => { if (open) render(); }, { signal });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && open) void fetches().then(render); }, { signal });

  // Beim ersten Mal liegt noch nichts bereit: Dann holt er den Plan schon, bevor ihn jemand aufklappt.
  const early = setTimeout(() => { if (!base && !open) void fetches(); }, 2500);

  return {
    open: opens, close: () => closes(), back, speak,
    take(call) { if (call.do === "meal") return void performs(call.step); void host.run(call).catch((): Said => ({ ok: false, text: SORRY })).then((said) => tells(said, call.do === "undo")); },
    submit(said) {
      const from = book(), wish = mealWish(said, host.now()); if (!from) return false; if (wish?.kind === "plan") { goes({ view: wish.view }); return true; }
      const steps = readField(said, from, place); if (!steps || steps.length === 0) return false;
      if (wish && (wish.kind === "setzen" || wish.kind === "reste") && isDeep(place)) goes({ view: "woche" }, true); if (wish?.kind === "nicht" && place.view === "woche") goes({ view: "nicht" }, true);
      for (const [n, step] of steps.entries()) void performs(step, n < steps.length - 1); return true;
    },
    moves() { if (place.view === "gericht") goes({ view: "umhaengen", day: place.day }); }, refresh() { if (open) void fetches().then(render); },
    get placeholder() { return askAt(place); }, get isOpen() { return open; }, get place() { return place; }, get wanted() { return !open && (outer.here || inner.here); },
    stop() { life.abort(); clearTimeout(early); clearTimeout(closing); clearTimeout(waiting); box.remove(); root.classList.remove("we-offen"); },
  };
}
