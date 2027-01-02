"use client";

import "@/app/stil/post-zimmer.css";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { takeBack } from "@/aktionen";
import { OFFLINE, pause, perform } from "@/components/laeuft";
import {
  adviceFor, awayPiles, backNow, deskPiles, cameAt, factOf, familyQuestion, fateOf, greeting, hasGap, isOnItsWay, isUrgent, laterChoices, laterFor, marked, NEUTRAL_TITLE, NEUTRAL_YET, onDesk, opens, questionsLeft, secondsLeft, stays, whenWords,
  type Deed, type Filed, type When,
} from "@/components/post-ablauf";
import { Edge, redStrokes, Sign, Stamp, type SignName } from "@/components/post-zeichen";
import type { Outcome } from "@/lib/handeln";
import type { PostBox, PostCard, PostLetter, PostOut, PostState } from "@/lib/post";
import { NONE, QUESTIONS, type Topic } from "@/lib/post-fragen";
import { formatDay, nowLocal, type Now } from "@/lib/zeit";
import { leavesOf, tabsOf, type Pile } from "@/lib/zettel";
import type { Undo } from "@/lib/zurueck";
import { alwaysImportant, answerFamily, answerQuestion, bringBackMail, dismissReply, fetchPost, laterMail, neverImportant, protectMail, putMail, saveReplyDraft, sendReply, settleMail, taskFromMail, trashMail } from "@/post-aktionen";
import type { PostScene, PostView } from "@/wohnung/posttisch";
import { createWayBack } from "@/wohnung/ruecktaste";

/**
 * Das Postzimmer, das über der gezeichneten Wohnung liegt: unten die Briefe im
 * Ständer, aufgemacht ein Blatt Papier und darunter Damons Fächer. Damon
 * sortiert und rät, getan wird nur, was angetippt oder gewischt ist, und alles
 * davon lässt sich zurückholen. Eine Aufgabe entsteht erst, wenn ihr Titel
 * gesehen und bestätigt ist.
 *
 * Was in einem Brief steht, ist Text von Fremden: Es wird nie als HTML gezeigt,
 * lädt nichts nach und löst nichts aus. Zu Claude geht ein Brief nur mit dem
 * Tipp in `Ask`. Betreff und Absender bleiben hier, sie stehen weder in der
 * Adresse noch im Seitentitel.
 */
type Wish = "antwort" | "kurz";
type View = { at: "ruhe" } | { at: "ablage" } | { at: "brief" | "antwort"; id: string } | { at: "aufgabe"; id: string; from: "ruhe" | "brief" } | { at: "haus"; id: string; wish: Wish } | { at: "fragen"; id: string; from: "brief" | "antwort" };
/** Was Claude gesagt hat. `open`: Damon muss vorher noch etwas wissen. */
type Answer = { ok: true; text: string } | { ok: false; error: string; open?: boolean };
type Button = { sign: SignName; label: string } & ({ run: () => void } | { href: string });
type Said = { text: string; buttons?: readonly Button[]; /** Was er dazu wissen möchte. Steht darunter und hält nichts auf. */ ask?: { text: string; /** Kleiner darunter. */ small?: string; buttons: readonly Button[] } };
type Letter = { state: "holt" } | { state: "da"; letter: PostLetter } | { state: "fehlt"; error: string };
/** Was Claude in dieser Sitzung zu einem Brief gesagt hat. Gemerkt wird davon nur der Entwurf, auf dem Server. */
type Heard = { at: string; kurz?: string; draft?: string };

const REST: View = { at: "ruhe" };
const NAMES: Record<Deed, string> = { aufgabe: "Aufgabe", antwort: "Antwort", spaeter: "Später", erledigt: "Erledigt", papierkorb: "Papierkorb", lesen: "Lesen" };
const PAPERS = ["#fffdf6", "#f6ecd8", "#e4eef2", "#fffdf6", "#f8e9bf", "#fffdf6", "#eadbc0"];
const NOTES: Partial<Record<Deed, string>> = { aufgabe: "#fff3c4", antwort: "#fff3c4", spaeter: "#dbe7f3" };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const nameOf = ({ from }: PostCard) => from.name || from.address || "Unbekannt";
/** Stammt zu einer Zahl immer dieselbe Kante und denselben Strich: So wackelt beim Neuzeichnen nichts. */
const seedOf = (id: string) => [...id].reduce((sum, sign) => (sum * 31 + sign.charCodeAt(0)) % 997, 7);

/** Der einzige Weg, etwas auszulösen. Gemeldet wird hier nichts, das sagt Damon selbst. */
async function act(run: () => Promise<Outcome>, celebrate = false): Promise<Outcome> {
  let outcome: Outcome = { ok: false, error: OFFLINE };
  await perform(async () => (outcome = await run()), { silent: true, celebrate });
  return outcome;
}

// --- Der Stand ---------------------------------------------------------------

/** Nachgesehen wird nur, solange wir davor stehen. */
function usePost(on: boolean) {
  const [state, setState] = useState<PostState | null>(null);
  const [failed, setFailed] = useState(false);
  const turn = useRef(0);
  const load = useCallback(async (): Promise<PostState | null> => {
    const mine = (turn.current += 1);
    try {
      const response = await fetch("/api/post", { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const next = (await response.json()) as PostState;
      // Eine langsame ältere Antwort darf die neuere nicht überschreiben.
      if (mine === turn.current) { setState(next); setFailed(false); }
      return next;
    } catch {
      if (mine === turn.current) setFailed(true);
      return null;
    }
  }, []);
  useEffect(() => {
    if (!on) return;
    const look = () => { if (document.visibilityState === "visible") void load(); };
    look();
    const timer = setInterval(look, 60_000);
    document.addEventListener("visibilitychange", look);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", look); };
  }, [load, on]);
  return { state, failed, load };
}

/** Zählt mit, solange etwas wartet. */
function useClock(runs: boolean): number {
  const [at, setAt] = useState(() => Date.now());
  useEffect(() => {
    if (!runs) return;
    const tick = () => setAt(Date.now());
    const first = setTimeout(tick, 0), timer = setInterval(tick, 500);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [runs]);
  return at;
}

// --- Das Zimmer --------------------------------------------------------------

export function PostRoom({ view: room, onScene }: { view: PostView; onScene: (scene: PostScene) => void }) {
  const { here } = room;
  const { state, failed, load } = usePost(here);
  const [view, setView] = useState<View>(REST);
  const [said, setSaid] = useState<Said | null>(null);
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [letters, setLetters] = useState<Record<string, Letter>>({});
  const [heard, setHeard] = useState<Record<string, Heard>>({});
  const root = useRef<HTMLDivElement>(null);
  const wayBack = useRef<ReturnType<typeof createWayBack> | null>(null);

  const flying = state?.outgoing.find(isOnItsWay) ?? null;
  const clock = useClock(flying !== null);
  const now: Now = state?.now ?? nowLocal();
  const boxes = state?.boxes ?? [];
  const desk = state ? onDesk(state, gone) : [];
  /** Welcher Reiter vorn liegt. Hier gemerkt, damit man nach einem Brief wieder dort ist, wo man war. */
  const [front, setFront] = useState("");
  const away = state ? [...state.later, ...state.recent] : [];
  const shownId = "id" in view ? view.id : null;
  const entry = shownId === null ? undefined : letters[shownId];
  const card = shownId === null ? null : ([...(state?.mails ?? []), ...away].find(({ id }) => id === shownId) ?? (entry?.state === "da" ? entry.letter : null));
  /** Liegt der Brief nicht mehr da, etwa weil er anderswo weggeräumt wurde, sieht man wieder den Ständer. */
  const at = shownId !== null && !card ? "ruhe" : view.at;
  const close = at !== "ruhe" && at !== "ablage";
  /** Im offenen Brief zählt, was darin steht: Ist er weitergeleitet, weiss die Karte noch nichts davon. */
  const shield = entry?.state === "da" ? entry.letter.shield : (card?.shield ?? null);
  const empty = state !== null && boxes.length > 0 && desk.length === 0 && !flying;

  const hide = (id: string, hidden: boolean) => setGone((all) => { const next = new Set(all); if (hidden) next.add(id); else next.delete(id); return next; });
  const go = useCallback((to: View, says: Said | null = null) => { setView(to); setSaid(says); }, []);

  const read = useCallback(async (id: string, quiet = false): Promise<Letter> => {
    if (!quiet) setLetters((all) => ({ ...all, [id]: { state: "holt" } }));
    let found: Letter = { state: "fehlt", error: OFFLINE };
    try {
      const response = await fetch(`/api/post/brief?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      const answer = (await response.json()) as { ok: true; letter: PostLetter } | { ok: false; error?: string };
      found = answer.ok ? { state: "da", letter: answer.letter } : { state: "fehlt", error: answer.error ?? OFFLINE };
    } catch { /* Kein Empfang: Der Satz steht schon bereit. */ }
    setLetters((all) => ({ ...all, [id]: found }));
    return found;
  }, []);
  const needs = (id: string) => { if (letters[id]?.state !== "da") void read(id); };

  // --- Weglegen und zurückholen ---

  /** Erst ist der Brief weg, dann fragt Damon das Postfach. Geht es dort nicht, liegt er wieder da. */
  function put(one: PostCard, run: () => Promise<Outcome>, text: string, { more = [], also, kept }: { more?: readonly Button[]; /** Was mit zurückgenommen wird. */ also?: Undo; /** Was trotz eines Fehlers gilt. */ kept?: string } = {}) {
    let recalled = false;
    hide(one.id, true);
    const running = act(run);
    const back = async () => {
      recalled = true;
      setSaid({ text: "Moment, ich hole ihn." });
      const outcome = await running;
      const undone = [...(outcome.ok && outcome.undo ? [await act(() => takeBack(outcome.undo))] : []), ...(also ? [await act(() => takeBack(also))] : [])];
      await load();
      hide(one.id, false);
      const problem = undone.find((step) => !step.ok);
      setSaid({ text: problem && !problem.ok ? problem.error : `Hab ich. ${nameOf(one)} liegt wieder vorn.` });
    };
    go(REST, { text, buttons: [{ sign: "zurueckholen", label: "Zurückholen", run: () => void back() }, ...more] });
    void running.then(async (outcome) => {
      if (recalled) return;
      if (!outcome.ok) setSaid({ text: kept ? `${kept} ${outcome.error}` : outcome.error });
      await load();
      hide(one.id, false);
    });
  }

  const wait = (one: PostCard, when: When) => put(one, () => laterMail(one.id, when), `Liegt ${whenWords(when, now)} wieder hier.`, {
    more: [{ sign: "tag", label: "Anderer Tag", run: () => setSaid({ text: "Wann soll er wiederkommen?", buttons: laterChoices(now).map(({ label, when: other }) => ({ sign: other.time < "12:00" ? "tag" : "spaeter", label, run: () => wait(one, other) })) }) }],
  });

  function deed(one: PostCard, what: Deed, from: "ruhe" | "brief" = "ruhe") {
    const { id } = one;
    if (what === "erledigt") return put(one, () => settleMail(id), "Erledigt. Ich habe ihn abgelegt.");
    if (what === "papierkorb") return put(one, () => trashMail(id), "Liegt im Papierkorb. Zwei Wochen lang hole ich ihn dir zurück.");
    if (what === "spaeter") return wait(one, laterFor(one, now));
    needs(id);
    go(what === "aufgabe" ? { at: "aufgabe", id, from } : { at: what === "antwort" ? "antwort" : "brief", id });
  }

  /** Erst mit diesem Tipp gibt es die Aufgabe, mit genau dem Titel, der im Feld steht. */
  async function makeTask(one: PostCard, fields: { title: string; day: string; time: string }): Promise<string | null> {
    const made = await act(() => taskFromMail(one.id, fields), true);
    if (!made.ok) return made.error;
    const when = fields.day ? `, ${whenWords({ day: fields.day, time: fields.time || "00:00" }, now).replace(/,? um .*$/, "")}${fields.time ? ` um ${fields.time}` : ""}` : "";
    put(one, () => settleMail(one.id), `Steht in deinen Aufgaben: ${fields.title.trim()}${when}.`, { also: made.undo, kept: "Die Aufgabe steht. Nur den Brief konnte ich nicht ablegen:" });
    return null;
  }

  async function bringBack(one: PostCard) {
    setSaid({ text: "Moment, ich hole ihn." });
    const outcome = await act(() => (one.state === "da" ? takeBack(backNow(one)) : bringBackMail(one.id)));
    await load();
    setSaid({ text: outcome.ok ? `${nameOf(one)} liegt wieder vorn.` : outcome.error });
  }

  // --- Umsortieren und schützen ---

  async function learn(one: PostCard, run: () => Promise<Outcome>, text: string, to?: View) {
    const outcome = await act(run);
    const undo = outcome.ok ? outcome.undo : undefined;
    await load();
    if (letters[one.id]?.state === "da") void read(one.id, true);
    const back = async () => { const undone = await act(() => takeBack(undo)); await load(); void read(one.id, true); setSaid({ text: undone.ok ? "Gut, wie vorher." : undone.error }); };
    go(to ?? { at: "brief", id: one.id }, outcome.ok ? { text, buttons: undo ? [{ sign: "zurueckholen", label: "Zurücknehmen", run: () => void back() }] : [] } : { text: outcome.error });
  }
  const reason = (one: PostCard): Said => {
    const family = familyQuestion(shield?.ask, one.from, state?.family ?? []), says = (yes: boolean) => () => void learn(one, () => answerFamily(family!.address, yes), yes ? `Gut. Von ${family!.who} geht nie etwas an Claude.` : `Gut, ${family!.who} ist keine Familie.`);
    const { id } = one, ad = one.folder === "werbung", ask = (text: string, only: () => void, all: () => void): Said => ({ text, buttons: [{ sign: "lesen", label: "Nur dieser", run: only }, { sign: "immer", label: "Immer", run: all }] });
    return {
      text: one.reason,
      buttons: [
        ad
          ? { sign: "stern", label: "Doch wichtig", run: () => setSaid(ask("Oh. Nur dieser, oder alle von dort?", () => void learn(one, () => putMail(id, "wichtig"), "Gut, dieser eine ist wichtig."), () => void learn(one, () => alwaysImportant(id), "Gemerkt. Der Absender liegt ab jetzt vorn."))) }
          : { sign: "nicht", label: "Nicht wichtig", run: () => setSaid(ask("Gut. Nur dieser, oder immer von dort?", () => void learn(one, () => putMail(id, "lesen"), "Gut, er liegt jetzt bei Lesen.", REST), () => void learn(one, () => neverImportant(id), "Gemerkt. Der Absender kommt ab jetzt zu Lesen.", REST))) },
        ...(shield ? [] : [{ sign: "schloss" as const, label: "Absender schützen", run: () => void learn(one, () => protectMail(id), "Gemerkt. Von diesem Absender geht nie etwas an Claude.") }]),
      ],
      ...(family && { ask: { text: family.text, small: family.address, buttons: [{ sign: "schloss", label: "Ja, bleibt im Haus", run: says(true) }, { sign: "nicht", label: "Nein", run: says(false) }] } }),
    };
  };

  // --- Claude und Abschicken ---

  /** Zu Claude geht es erst, wenn Damon weiss, was er davor verbergen muss. Sonst fragt er danach. */
  const asks = (one: PostCard, wish: Wish, from: "brief" | "antwort") => go((state?.open.length ?? 0) > 0 ? { at: "fragen", id: one.id, from } : { at: "haus", id: one.id, wish });
  /** Nach der letzten Antwort kann der Brief selbst einer sein, der im Haus bleibt. Von allein geht es nie weiter zu Claude. */
  async function answered(one: PostCard, from: "brief" | "antwort", topic: Topic, text: string | null): Promise<string | null> {
    const outcome = await act(() => answerQuestion(topic, text));
    if (!outcome.ok) return outcome.error;
    const next = await load();
    if (!next || next.open.length > 0) return null;
    const again = await read(one.id, true), home = again.state === "da" && !again.letter.claude;
    go({ at: from, id: one.id }, { text: home ? "Gemerkt. Und dieser Brief bleibt auch im Haus." : "Gemerkt. Tipp noch einmal, dann frage ich Claude." });
    return null;
  }

  async function ask(one: PostCard, wish: Wish): Promise<Answer> {
    try {
      const response = await fetch("/api/post/claude", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: one.id, wish }) });
      const answer = (await response.json()) as { ok: true; text: string } | { ok: false; error?: string; open?: Topic[] };
      if (!answer.ok) { if (answer.open?.length) await load(); return { ok: false, error: answer.error ?? OFFLINE, open: !!answer.open?.length }; }
      setHeard((all) => ({ ...all, [one.id]: { ...all[one.id], at: nowLocal().time, ...(wish === "kurz" ? { kurz: answer.text } : { draft: answer.text }) } }));
      return answer;
    } catch {
      return { ok: false, error: OFFLINE };
    }
  }
  const askedDone = (one: PostCard, wish: Wish, error: string | null, open = false) => {
    if (open) return go({ at: "fragen", id: one.id, from: wish === "kurz" ? "brief" : "antwort" });
    if (error) return go({ at: wish === "kurz" ? "brief" : "antwort", id: one.id }, { text: error });
    go({ at: wish === "kurz" ? "brief" : "antwort", id: one.id }, { text: wish === "kurz" ? "Hier, das Wichtigste." : "Ein Vorschlag. Abschicken musst du." });
  };

  async function send(one: PostCard, to: string, text: string): Promise<string | null> {
    const outcome = await act(() => sendReply(one.id, { to, text }));
    if (!outcome.ok) return outcome.error;
    setLetters((all) => { const known = all[one.id]; return known?.state === "da" ? { ...all, [one.id]: { state: "da", letter: { ...known.letter, draft: text } } } : all; });
    hide(one.id, true);
    await load();
    hide(one.id, false);
    go(REST);
    return null;
  }
  const recalled = useRef(new Set<string>());
  async function recall(out: PostOut) {
    recalled.current.add(out.id);
    const outcome = await act(() => takeBack({ was: "post-versand", id: out.id }));
    await load();
    go(REST, outcome.ok ? { text: "Zurückgeholt. Es ist nichts hinausgegangen.", buttons: [{ sign: "antwort", label: "Text ansehen", run: () => { needs(out.mailId); go({ at: "antwort", id: out.mailId }); } }] } : { text: outcome.error });
  }

  // Ist eine Antwort hinaus, kommt der Brief in die Ablage. So steht es auch über dem Knopf.
  const before = useRef<PostState | null>(null);
  const sent = useRef<(one: PostCard) => void>(() => {});
  useEffect(() => {
    sent.current = (one) => put(one, async () => { await pause(3000); return settleMail(one.id); }, "Ist raus. Eine Kopie liegt in deinem Postfach.");
  });
  useEffect(() => {
    if (!state) return;
    const was = before.current;
    before.current = state;
    for (const out of was?.outgoing.filter(isOnItsWay) ?? []) {
      if (state.outgoing.some(({ id }) => id === out.id) || recalled.current.has(out.id)) continue;
      const mine = state.mails.find(({ id }) => id === out.mailId);
      if (mine) sent.current(mine);
    }
  }, [state]);
  // Kurz nach der Frist nachsehen, ob sie wirklich draussen ist.
  const due = flying?.sendAt ?? null;
  useEffect(() => {
    if (due === null) return;
    const timers = [1500, 4000, 9000, 20_000].map((after) => setTimeout(() => void load(), Math.min(30_000, Math.max(0, due - Date.now())) + after));
    return () => timers.forEach(clearTimeout);
  }, [due, load]);

  // --- Zurück: Taste, Escape, Fokus ---

  const inside = at !== "ruhe";
  useEffect(() => {
    const end = new AbortController();
    const way = createWayBack("brief", (into) => { if (!into) go(REST); }, end.signal);
    wayBack.current = way;
    // Neu geladen wird immer vor dem Ständer.
    if (way.here) { way.enter(); way.leave(); }
    return () => end.abort();
  }, [go]);
  useEffect(() => { if (inside) wayBack.current?.enter(); else wayBack.current?.leave(); }, [inside]);

  const moved = useRef(at), keys = useRef(false), last = useRef<string | null>(null);
  useEffect(() => { if (shownId !== null) last.current = shownId; }, [shownId]);
  useEffect(() => {
    if (moved.current === at) return;
    moved.current = at;
    if (!keys.current) return;
    // Wer mit der Tastatur da ist, landet auf dem Knopf, der zurückführt, und danach wieder auf seinem Brief. Ist der abgelegt, auf dem ersten.
    const letters = [...(root.current?.querySelectorAll<HTMLElement>("[data-brief]") ?? [])], back = root.current?.querySelector<HTMLElement>("[data-fokus]");
    if (back) back.focus({ preventScroll: true }); else (letters.find(({ dataset }) => dataset.brief === last.current) ?? letters[0])?.focus();
  }, [at]);
  useLayoutEffect(() => redStrokes().forEach((url, n) => root.current!.style.setProperty(`--strich${n + 1}`, url)), []);

  const up = (): View => (view.at === "fragen" ? { at: view.from, id: view.id } : view.at === "antwort" || view.at === "haus" || (view.at === "aufgabe" && view.from === "brief") ? { at: "brief", id: view.id } : REST);

  // --- Was er sagt ---

  const stuck = state?.outgoing.find(({ trouble }) => trouble !== null) ?? null;
  const ill = boxes.find(({ trouble }) => trouble !== null) ?? null;
  const urgent = desk.filter((one) => isUrgent(one, now)).length;
  const idle = (): Said => {
    if (!state) return failed ? { text: "Ich komme gerade nicht an die Post.", buttons: [{ sign: "immer", label: "Noch einmal", run: () => void load() }] } : { text: "Ich sehe gleich nach." };
    if (boxes.length === 0) return { text: "Hier sortiere ich dir deine Post. Dafür brauche ich erst dein Postfach.", buttons: [{ sign: "postfach", label: "Postfach einrichten", href: "/postfaecher" }] };
    if (stuck) return { text: stuck.trouble!, buttons: [{ sign: "antwort", label: "Text ansehen", run: () => { needs(stuck.mailId); go({ at: "antwort", id: stuck.mailId }); } }, { sign: "ja", label: "Verstanden", run: () => void act(() => dismissReply(stuck.id)).then(load) }] };
    if (ill) return { text: `${ill.label}: ${ill.trouble}`, buttons: ill.state === "netz" ? [] : [{ sign: "postfach", label: "Postfächer", href: "/postfaecher" }] };
    if (flying) return { text: "" };
    return { text: desk.length === 0 ? (room.plant ? "Alles weg. Ich gieße die Blumen." : "Alles weg.") : greeting(desk, now) };
  };
  // Hat er über dem Brief nur etwas gesagt, bleiben die Knöpfe, mit denen man ihn umsortiert.
  const says: Said = said ? (at === "brief" && card && !said.buttons?.length ? { text: said.text, buttons: reason(card).buttons } : said) : (at === "ablage"
    ? { text: away.length > 0 ? "Alles noch da. Tipp an, was wieder nach vorn soll." : "Hier liegt noch nichts. Was du weglegst, findest du hier wieder." }
    : at === "ruhe" || !card ? idle()
      : at === "brief" ? reason(card)
        : at === "fragen" ? { text: "Das muss ich einmal wissen. Dann bleibt im Haus, was ins Haus gehört." }
        : at === "aufgabe" ? { text: "Mein Vorschlag. Eingetragen ist noch nichts." }
          : at === "antwort" ? { text: shield ? (shield.ask ? "Schreib du, ich bringe ihn raus. Claude sieht ihn nicht." : "Den zeige ich Claude nie. Schreib du, ich bringe ihn raus.") : "Schreib selbst, oder lass dir etwas vorschlagen." }
            : { text: "" });

  // --- Was das Zimmer davon weiss ---

  const count = state && boxes.length > 0 ? desk.length : null, note = count === null ? "" : count === 0 ? "alles erledigt" : urgent ? `${urgent} ${urgent === 1 ? "ist" : "sind"} eilig` : "nichts eilig";
  const spoken = [says.text, says.ask?.text ?? ""].join(" ").trim(), told = useRef({ n: 0, text: "" });
  useEffect(() => {
    if (told.current.text !== spoken) told.current = { n: told.current.n + 1, text: spoken };
    onScene({ count, note, empty, open: close, says: { n: told.current.n, long: spoken.length } });
  }, [onScene, count, note, empty, close, spoken]);
  // Die Fächer an der Wand führen zur Ablage. Tippt man ihn selbst an, sagt er noch einmal, was ansteht. Und wer geht, findet später den Ständer wieder.
  const [asked, setAsked] = useState({ shelves: room.shelves, taps: room.taps, here });
  if (asked.shelves !== room.shelves || asked.taps !== room.taps || asked.here !== here) {
    setAsked({ shelves: room.shelves, taps: room.taps, here });
    if (!here) go(REST);
    else if (asked.shelves !== room.shelves && count !== null && !close) go({ at: "ablage" });
    else if (asked.taps !== room.taps) setSaid(null);
  }

  const inBrief = card && close;
  return (
    <div ref={root} className="pz" hidden={!here} data-sicht={at} data-nah={close || undefined} data-leer={room.plant || undefined} data-fern={!room.stands || undefined} data-stumm={(room.talks && !close) || undefined} onPointerDownCapture={() => { keys.current = false; }} onKeyDown={(event) => { keys.current = true; if (event.key === "Escape" && inside) { event.preventDefault(); go(up()); } }}>
      {at !== "haus" && <Bubble key={close ? "nah" : "fern"} said={says} out={flying} left={flying ? secondsLeft(flying.sendAt, clock) : 0} onRecall={recall} />}
      <div className="pz-vorn" key={`${at} ${shownId ?? ""}`}>
        {inBrief && <div className="pz-heim"><Ink sign="zurueck" label={view.at === "antwort" || view.at === "haus" || (view.at === "fragen" && view.from === "brief") ? "Zurück zum Brief" : view.at === "fragen" ? "Zurück zur Antwort" : "Zurück in den Ständer"} focus run={() => go(up())} /></div>}
        {at === "ruhe" && desk.length > 0 && (
          <Rack name="Briefe" cards={desk} piles={deskPiles(desk, now)} front={front} onFront={setFront} filed={away.length} onFiled={() => go({ at: "ablage" })}>
            {(one, n) => <Entry key={one.id} card={one} n={n} now={now} boxes={boxes} onDeed={(what) => deed(one, what)} onOpen={() => deed(one, "lesen")} />}
          </Rack>
        )}
        {at === "ruhe" && empty && <Nothing boxes={boxes} now={now} filed={away.length} onFiled={() => go({ at: "ablage" })} onLook={async () => { setSaid({ text: "Ich sehe nach." }); const outcome = await act(fetchPost); await load(); setSaid(outcome.ok ? null : { text: outcome.error }); }} />}
        {at === "ablage" && away.length === 0 && <div className="pz-leerschild" data-deckt><Edge seed={31} /><Ink sign="zurueck" label="Zurück" focus run={() => go(REST)} /></div>}
        {at === "ablage" && away.length > 0 && (
          <Rack name="Ablage" cards={away} piles={awayPiles(away)} front={front} onFront={setFront} onBack={() => go(REST)}>
            {(one, n) => <Entry key={one.id} card={one} n={n} now={now} boxes={boxes} fate={fateOf(one, now)} onDeed={() => void bringBack(one)} onOpen={() => void bringBack(one)} />}
          </Rack>
        )}
        {inBrief && view.at === "brief" && <Opened card={card} entry={entry} boxes={boxes} now={now} heard={heard[card.id]} onRetry={() => void read(card.id)} onDeed={(what) => deed(card, what, "brief")} onAsk={(wish) => asks(card, wish, "brief")} />}
        {inBrief && view.at === "aufgabe" && <TaskSheet key={entry?.state ?? "holt"} card={card} entry={entry} onRetry={() => void read(card.id)} onMake={(fields) => makeTask(card, fields)} onCancel={() => go(up())} />}
        {inBrief && view.at === "antwort" && <Reply key={`${entry?.state ?? "holt"} ${heard[card.id]?.at ?? ""}`} card={card} entry={entry} heard={heard[card.id]} onRetry={() => void read(card.id)} onAsk={() => asks(card, "antwort", "antwort")} onKeep={(text) => setLetters((all) => { const known = all[card.id]; return known?.state === "da" ? { ...all, [card.id]: { state: "da", letter: { ...known.letter, draft: text } } } : all; })} onSend={(to, text) => send(card, to, text)} onSay={(text) => setSaid({ text })} />}
        {inBrief && view.at === "haus" && <Outside card={card} boxes={boxes} rest={Math.max(0, desk.length - 1)} wish={view.wish} ask={() => ask(card, view.wish)} onDone={(error, open) => askedDone(card, view.wish, error, open)} />}
        {inBrief && view.at === "fragen" && state && state.open.length > 0 && <Question key={state.open[0]} topic={state.open[0]} left={state.open.length} onAnswer={(topic, text) => answered(card, view.from, topic, text)} />}
      </div>
    </div>
  );
}

// --- Kleine Teile ------------------------------------------------------------

function Ink({ sign, label, run, focus, paper, strong, disabled }: { sign: SignName; label: string; run: () => void; focus?: boolean; paper?: string; strong?: boolean; disabled?: boolean }) {
  return <button type="button" className={`pz-knopf ${strong ? "pz-stark" : ""}`} onClick={run} disabled={disabled} data-fokus={focus || undefined}><Edge paper={paper ?? (strong ? "#ffd23f" : undefined)} seed={label.length * 5} /><Sign name={sign} /><span>{label}</span></button>;
}

function Choices({ of }: { of: readonly Button[] }) {
  if (of.length === 0) return null;
  return (
    <div className="pz-reihe">
      {of.map((one) => "href" in one
        ? <Link key={one.label} className="pz-knopf" href={one.href} prefetch={false}><Edge seed={one.label.length * 5} /><Sign name={one.sign} /><span>{one.label}</span></Link>
        : <Ink key={one.label} sign={one.sign} label={one.label} run={one.run} />)}
    </div>
  );
}

function Bubble({ said: { text, buttons = [], ask }, out, left, onRecall }: { said: Said; out: PostOut | null; left: number; onRecall: (out: PostOut) => Promise<void> }) {
  if (!text && !out) return null;
  // Auf kleinen Telefonen bleibt der Gruss weg, damit die Blase neben ihn passt.
  const [, hello, rest] = /^((?:Guten Morgen|Guten Abend|Hallo)\. )?([^]*)$/.exec(text)!;
  return (
    <div className="pz-luft"><div className="pz-blase" data-deckt>
      <div aria-live="polite">{text && <p>{hello && <span className="pz-gruss">{hello}</span>}{rest}</p>}</div>
      <Choices of={buttons} />
      {ask && <div className="pz-frage"><p>{ask.text}{ask.small && <small>{ask.small.split("@").map((part, n) => <Fragment key={n}>{n > 0 && <>@<wbr /></>}{part}</Fragment>)}</small>}</p><Choices of={ask.buttons} /></div>}
      {out && (
        <div className="pz-wartet" data-dazu={text ? true : undefined}>
          {/* Die Sekunden liest niemand vor: Sonst redete die Vorlesehilfe dreissig Mal dazwischen. */}
          <p role="timer" aria-live="off">{left > 0 ? <>Deine Antwort geht in <b>{left}</b> {left === 1 ? "Sekunde" : "Sekunden"} raus.</> : "Deine Antwort geht gerade raus."}</p>
          {left > 0 && <div className="pz-reihe"><Ink sign="zurueckholen" label="Zurückholen" run={() => void onRecall(out)} /></div>}
        </div>
      )}
      <i className="pz-zipfel" />
    </div></div>
  );
}

// --- Der Ständer -------------------------------------------------------------

/** So breit ist ein Brief am PC samt Lücke, so hoch eine Zeile am Telefon, und was der Ständer ringsum selbst braucht (`post-zimmer.css`). */
const CARD = 196, LINE = 41, SIDES = 76, LEAST = 620;
/** Wie viele Briefe ganz in den Ständer passen, und wie viel Platz die Reiter darüber haben. */
function useRoom() {
  const run = useRef<HTMLDivElement>(null), [room, setRoom] = useState({ most: 99, width: 320 });
  useLayoutEffect(() => {
    const look = () => {
      const style = getComputedStyle(run.current!), beside = style.display === "flex", wide = innerWidth - SIDES;
      // Am PC ist die Schrift auf den Reitern anderthalbmal so gross.
      const next = beside ? { most: Math.max(1, Math.floor((wide + 7) / CARD)), width: Math.max(LEAST, wide) / 1.5 } : { most: Math.max(1, Math.floor((parseFloat(style.maxHeight) || 249) / LINE)), width: innerWidth - 36 };
      setRoom((now) => (now.most === next.most && now.width === next.width ? now : next));
    };
    look();
    addEventListener("resize", look);
    return () => removeEventListener("resize", look);
  }, []);
  return { run, ...room };
}

/** Der Ständer. Passen nicht alle Briefe ganz hinein, liegen sie hinter Reitern: Geschoben wird nicht. */
function Rack({ name, cards, piles, front, onFront, children, filed = 0, onFiled, onBack }: { name: string; cards: readonly PostCard[]; piles: readonly Pile<Filed>[]; /** Welcher Reiter vorn liegt. */ front: string; onFront: (key: string) => void; children: (card: PostCard, n: number) => React.ReactNode; filed?: number; onFiled?: () => void; onBack?: () => void }) {
  const { run, most, width } = useRoom(), all = cards.length <= most, leaves = all ? [] : leavesOf(piles, most), at = Math.max(0, leaves.findIndex(({ key }) => key === front)), shown = all ? cards : leaves[at].slips.map(({ card }) => card);
  return (
    <div className="pz-staender" data-deckt>
      {!all && <div className="pz-reiter" role="group" aria-label={name}>
        {tabsOf(leaves, at, width).map(({ key, name, count, label, to, on }, n) => (
          <button key={key} type="button" aria-pressed={on} aria-label={label} onClick={() => onFront(leaves[to].key)}><Edge paper={on ? "#fffdf6" : name === "Eilig" ? "#ffe08a" : "#e6c494"} seed={n * 7 + 3} />{name && <b>{name}</b>}{count && <small>{count}</small>}</button>
        ))}
      </div>}
      <div className="pz-schilder">
        {onFiled && filed > 0 && <button type="button" onClick={onFiled}><Edge seed={13} /><Sign name="ablage" />{filed} abgelegt</button>}
        {onBack && <button type="button" onClick={onBack} data-fokus><Edge seed={17} /><Sign name="zurueck" />Zurück</button>}
      </div>
      <div className="pz-rueck"><Edge paper="#8a6239" seed={21} /></div>
      <div className="pz-lauf" ref={run} role="list">{shown.map(children)}</div>
      <div className="pz-leiste"><Edge paper="#d9a468" seed={23} /></div>
    </div>
  );
}

/** Ein Brief im Ständer. Das Bild links ist Damons Rat: antippen oder den Brief zur Seite wischen heisst „mach das so“. */
function Entry({ card, n, now, boxes, fate, onDeed, onOpen }: { card: PostCard; n: number; now: Now; boxes: readonly PostBox[]; /** Schon weggelegt: was daraus geworden ist. */ fate?: string; onDeed: (deed: Deed) => void; onOpen: () => void }) {
  const mine = useRef<HTMLDivElement>(null), drag = useRef<{ id: number; x: number; y: number; on: boolean; far: number } | null>(null), dragged = useRef(0);
  const [done, setDone] = useState(false);
  const advice = adviceFor(card, now), fact = factOf(card, now), who = nameOf(card), back = fate !== undefined, seed = seedOf(card.id);
  const pull = (share: number | null) => { const line = mine.current?.querySelector<HTMLElement>(".pz-strich"); if (share === null) line?.style.removeProperty("--zug"); else line?.style.setProperty("--zug", String(share)); };
  const finish = () => {
    if (done) return;
    if (back || opens(advice.deed)) { pull(null); return onDeed(advice.deed); }
    setDone(true);
    navigator.vibrate?.(8);
    setTimeout(() => onDeed(advice.deed), calm() ? 60 : 460);
  };
  const end = (event: React.PointerEvent, kept: boolean) => {
    const now = drag.current;
    if (!now || event.pointerId !== now.id) return;
    drag.current = null;
    if (!now.on) return;
    dragged.current = event.timeStamp;
    mine.current!.removeAttribute("data-zieht");
    if (kept && now.far > 0.42) { pull(opens(advice.deed) ? null : 1); finish(); } else pull(null);
  };
  /** Der Klick, den der Browser nach dem Wischen noch schickt, gilt nicht. */
  const tap = (run: () => void) => (event: React.MouseEvent) => { if (event.timeStamp - dragged.current > 250) run(); };
  const box = boxes.findIndex(({ id }) => id === card.boxId), urgent = !back && isUrgent(card, now), sign = back ? "zurueckholen" : advice.deed;
  return (
    <div
      ref={mine} role="listitem" className="pz-eintrag" data-fertig={done || undefined} data-weg={back || undefined} data-obacht={(!back && card.warning !== null) || undefined} data-neu={(!back && !card.seen) || undefined} style={{ "--n": n } as React.CSSProperties}
      onPointerDown={(event) => { if (!back && !done && event.button === 0) drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, on: false, far: 0 }; }}
      onPointerMove={(event) => {
        const now = drag.current;
        if (!now || event.pointerId !== now.id) return;
        const dx = event.clientX - now.x, dy = event.clientY - now.y;
        if (!now.on) {
          if (Math.hypot(dx, dy) < 8) return;
          if (Math.abs(dy) > Math.abs(dx)) { drag.current = null; return; }
          now.on = true;
          try { mine.current!.setPointerCapture(event.pointerId); } catch { /* Der Finger ist schon weg. */ }
          mine.current!.setAttribute("data-zieht", "");
        }
        now.far = Math.abs(dx) / mine.current!.offsetWidth;
        pull(Math.min(1, now.far * 1.5));
      }}
      onPointerUp={(event) => end(event, true)} onPointerCancel={(event) => end(event, false)}
    >
      <Edge paper={PAPERS[seed % PAPERS.length]} seed={seed} />
      <button type="button" className="pz-haken" onClick={tap(finish)} aria-label={back ? `Zurückholen: ${who}` : `${NAMES[advice.deed]}${opens(advice.deed) ? " öffnen" : ""}: ${who}, ${card.subject}`}>
        <span className="pz-kachel" data-rat={sign}>
          <Sign name={sign} />
          {!back && (opens(advice.deed)
            ? <svg className="pz-pfeil" viewBox="0 0 20 20" aria-hidden><path d="M2 10H16M10.4 3.6L17 10L10.4 16.4" /></svg>
            : <span className="pz-kasten"><svg viewBox="0 0 20 20" aria-hidden><path d="M3.4 9.6L8 15L17.6 2.6" /></svg></span>)}
        </span>
      </button>
      <button type="button" className="pz-worte" data-brief={card.id} onClick={tap(onOpen)} aria-label={back ? undefined : `Öffnen: ${who}, ${card.subject}${urgent ? ", eilig" : ""}`}>
        <span className="pz-zeile"><span className="pz-name">{who}</span><span className="pz-was">{card.subject || "Ohne Betreff"}</span></span>
        <span className="pz-zeile"><span className="pz-zusatz">{fact.strong && (urgent ? <mark>{fact.strong}</mark> : <b>{fact.strong}</b>)}{fact.strong && " "}{fact.rest}</span><i className="pz-punkt" /><span className="pz-bei">{fate ?? advice.words}</span></span>
      </button>
      {card.shield && <span className="pz-zu" title="Bleibt im Haus"><Sign name="schloss" /><span className="nur-vorlesen">bleibt im Haus</span></span>}
      <Stamp label={boxes[box]?.label ?? "?"} nr={box} />
      <i className="pz-strich" style={{ backgroundImage: `var(--strich${(seed % 4) + 1})` }} />
    </div>
  );
}

function Nothing({ boxes, now, filed, onFiled, onLook }: { boxes: readonly PostBox[]; now: Now; filed: number; onFiled: () => void; onLook: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const last = Math.max(0, ...boxes.map(({ checkedAt }) => checkedAt ?? 0)), { day, time } = nowLocal(new Date(last));
  return (
    <div className="pz-leerschild" data-deckt><Edge seed={31} />
      <b>{last ? `Zuletzt nachgesehen: ${day === now.day ? "" : `${formatDay(day)}, `}${time} Uhr` : "Ich war noch nicht im Postfach"}</b>
      <div className="pz-reihe"><Ink sign="postfach" label="Jetzt nachsehen" disabled={busy} run={() => { setBusy(true); void onLook().finally(() => setBusy(false)); }} />{filed > 0 && <Ink sign="ablage" label={`${filed} abgelegt`} run={onFiled} />}</div>
    </div>
  );
}

// --- Ein Brief ---------------------------------------------------------------

/** Das Blatt fliegt in sein Fach. */
async function fly(paper: HTMLElement, slot: HTMLElement | null, from = { x: 0, y: 0 }) {
  if (calm()) return;
  const a = paper.getBoundingClientRect(), b = slot?.getBoundingClientRect();
  if (slot) slot.dataset.nimmt = "";
  const to = b ? `translate(${from.x + b.left + b.width / 2 - a.left - a.width / 2}px, ${from.y + b.top + b.height / 2 - a.top - a.height / 2}px) scale(.16)` : "translateY(60px)";
  await paper.animate([{ transform: paper.style.transform || "none", opacity: 1 }, { opacity: 1, offset: 0.78 }, { transform: to, opacity: 0 }], { duration: 310, easing: "cubic-bezier(.5, 0, .7, .6)", fill: "forwards" }).finished.catch(() => {});
}

function Head({ card, boxes, now, heard }: { card: PostCard; boxes: readonly PostBox[]; now: Now; heard?: Heard }) {
  const nr = boxes.findIndex(({ id }) => id === card.boxId), box = boxes[nr];
  return (
    <>
      <div><h3>{nameOf(card)}</h3><p className="pz-betreff">{card.subject || "Ohne Betreff"}</p></div>
      {heard && <span className="pz-stempel">War bei Claude<br />{heard.at}</span>}
      <Stamp label={box?.label ?? "?"} nr={nr} />
      <p className="pz-woher">{card.from.name && <span>{card.from.address}</span>}{box?.label}, {cameAt(card, now)}</p>
    </>
  );
}

function Pieces({ of, card }: { of: PostLetter["body"]; card?: PostCard }) {
  return of.map((piece, n) => piece.href
    ? <Fragment key={n}><a href={piece.href} target="_blank" rel="noopener noreferrer" data-falsch={piece.misleading}>{piece.text}</a><small className="pz-host"> ({piece.misleading ? "führt woanders hin: " : ""}{piece.host}) </small></Fragment>
    : <Fragment key={n}>{card ? marked(piece.text, card).map(({ text, mark }, k) => (mark ? <mark key={k}>{text}</mark> : text)) : piece.text}</Fragment>);
}

const SLOTS = ["aufgabe", "antwort", "spaeter", "erledigt", "papierkorb"] as const;

function Opened({ card, entry, boxes, now, heard, onRetry, onDeed, onAsk }: { card: PostCard; entry?: Letter; boxes: readonly PostBox[]; now: Now; heard?: Heard; onRetry: () => void; onDeed: (deed: Deed) => void; onAsk: (wish: Wish) => void }) {
  const paper = useRef<HTMLElement>(null), slots = useRef<HTMLDivElement>(null), drag = useRef<{ id: number; x: number; y: number; on: boolean; slot: HTMLElement | null } | null>(null);
  const busy = useRef(false), [whole, setWhole] = useState(false), short = heard?.kurz !== undefined && !whole;
  const letter = entry?.state === "da" ? entry.letter : null, advice = adviceFor({ ...card, seen: true }, now);
  const { run, hidden } = useCut(`${entry?.state} ${short}`);

  const drop = async (deed: Deed, slot: HTMLElement | null, from?: { x: number; y: number }) => {
    if (busy.current) return;
    busy.current = true;
    if (!opens(deed)) await fly(paper.current!, slot, from);
    onDeed(deed);
  };
  const slotAt = (x: number, y: number) => document.elementsFromPoint(x, y).map((one) => one.closest<HTMLElement>("[data-fach]")).find((one) => one && slots.current!.contains(one)) ?? null;
  const release = (event: React.PointerEvent, kept: boolean) => {
    const now = drag.current, mine = paper.current!;
    if (!now || event.pointerId !== now.id) return;
    drag.current = null;
    if (!now.on) return;
    mine.removeAttribute("data-zieht");
    const away = { x: event.clientX - now.x, y: event.clientY - now.y };
    if (kept && now.slot) { const deed = now.slot.dataset.fach as Deed; if (!opens(deed)) return void drop(deed, now.slot, away); mine.style.transform = ""; return void drop(deed, now.slot); }
    mine.animate([{ transform: mine.style.transform }, { transform: "none" }], { duration: calm() ? 0 : 250, easing: "cubic-bezier(.2, .9, .3, 1.2)" });
    mine.style.transform = "";
  };
  return (
    <>
      <article ref={paper} className="pz-blatt" aria-label="Der Brief"><Edge seed={5} thick={5} />
        <header
          className="pz-kopf"
          onPointerDown={(event) => { if (event.button === 0) drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, on: false, slot: null }; }}
          onPointerMove={(event) => {
            const now = drag.current, mine = paper.current!;
            if (!now || event.pointerId !== now.id) return;
            const dx = event.clientX - now.x, dy = event.clientY - now.y;
            if (!now.on) {
              if (Math.hypot(dx, dy) < 8) return;
              now.on = true;
              try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Der Finger ist schon weg. */ }
              mine.setAttribute("data-zieht", "");
            }
            mine.style.transform = `translate(${dx}px, ${dy}px) scale(${Math.max(0.62, 1 - Math.hypot(dx, dy) / 900)}) rotate(${Math.max(-4, Math.min(4, dx / 60))}deg)`;
            now.slot = slotAt(event.clientX, event.clientY);
            for (const one of slots.current!.querySelectorAll<HTMLElement>("[data-fach]")) one.toggleAttribute("data-nimmt", one === now.slot);
          }}
          onPointerUp={(event) => release(event, true)} onPointerCancel={(event) => release(event, false)}
        ><Head card={card} boxes={boxes} now={now} heard={heard} /></header>
        <div className="pz-innen">
          {card.warning && <p className="pz-achtung"><b>Vorsicht.</b> {card.warning} Öffne keine Links darin.</p>}
          {heard?.kurz && <div className="pz-kurz"><b>Kurz gesagt, von Claude</b>{heard.kurz}</div>}
          {short ? <button type="button" className="pz-wort" onClick={() => setWhole(true)}>Ganzen Brief lesen</button> : entry?.state === "fehlt"
            ? <div className="pz-text"><p>{entry.error}</p><div className="pz-reihe"><Ink sign="immer" label="Noch einmal" run={onRetry} /></div></div>
            : (
              <div className="pz-text" ref={run} tabIndex={-1} data-mehr={hidden || undefined}>
                {letter ? <div className="pz-fliess"><Pieces of={letter.body} card={card} />{letter.body.length === 0 && "In diesem Brief steht kein Text."}</div> : <div className="pz-fliess pz-holt" aria-busy>{card.excerpt || "Ich hole den Brief …"}</div>}
                {letter && letter.files.length > 0 && <p className="pz-anhang">{letter.files.length === 1 ? "Anhang" : "Anhänge"}: {letter.files.map(({ name }) => name).join(", ")}. Den öffnest du in deinem Postfach.</p>}
                {letter?.cut && <p className="pz-anhang">Hier fehlt ein Stück. Ganz steht der Brief nur in deinem Postfach.</p>}
                {letter && letter.older.length > 0 && <details><summary>Was davor geschrieben wurde</summary><div className="pz-fliess"><Pieces of={letter.older} /></div></details>}
              </div>
            )}
          {hidden && <button type="button" className="pz-weiter" onClick={() => run.current!.scrollBy({ top: run.current!.clientHeight * 0.8, behavior: calm() ? "auto" : "smooth" })}><Edge paper="#ffd23f" seed={9} />weiterlesen</button>}
          <Enclosed deed={advice.deed} letter={letter} card={card} now={now} />
          {letter && <Ask letter={letter} ad={card.folder === "werbung"} summed={heard?.kurz !== undefined} onAsk={onAsk} />}
        </div>
      </article>
      <div className="pz-faecher" ref={slots} role="group" aria-label="Wohin damit?"><Edge paper="#d9a468" seed={25} thick={6} />
        {SLOTS.filter((one) => one !== "antwort" || !letter || letter.replyTo !== null).map((one) => (
          <button key={one} type="button" className="pz-fach" data-fach={one} data-rat={one === advice.deed || undefined} onClick={(event) => void drop(one, event.currentTarget)}><i className="pz-loch" /><Sign name={one} /><span>{NAMES[one]}</span>{one === advice.deed && <em>Damons Rat</em>}</button>
        ))}
      </div>
    </>
  );
}

/** Ob vom Text unten noch etwas fehlt. */
function useCut(of: string) {
  const run = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(false);
  useLayoutEffect(() => {
    const mine = run.current;
    if (!mine) return;
    const look = () => setHidden(mine.scrollHeight - mine.clientHeight - mine.scrollTop > 12);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(mine);
    mine.addEventListener("scroll", look, { passive: true });
    return () => { watch.disconnect(); mine.removeEventListener("scroll", look); };
  }, [of]);
  return { run, hidden };
}

/** Damons Rat als Zettel auf dem Brief. Er ist nur ein Vorschlag, das steht dabei. */
function Enclosed({ deed, letter, card, now }: { deed: Deed; letter: PostLetter | null; card: PostCard; now: Now }) {
  const task = letter?.task;
  const text = deed === "aufgabe"
    ? (task ? `${task.title}${task.day ? `, ${whenWords({ day: task.day, time: task.time ?? "00:00" }, now).replace(task.time ? "" : /,? um .*$/, "")}` : ""}` : "Ich überlege noch, wie sie heißt.")
    : deed === "spaeter" ? `Liegt ${whenWords(laterFor(card, now), now)} wieder hier` : deed === "antwort" ? "Da wartet jemand auf dich" : deed === "papierkorb" ? "Zwei Wochen lang hole ich ihn dir zurück" : "Ich lege ihn ab, du findest ihn wieder";
  const head: Record<Deed, string> = { aufgabe: "Mein Vorschlag: eine Aufgabe", antwort: "Mein Vorschlag: antworten", spaeter: "Mein Vorschlag: später", erledigt: "Mein Vorschlag: erledigt", papierkorb: "Mein Vorschlag: weg damit", lesen: "Mein Vorschlag: lesen" };
  return <div className="pz-beilage"><Edge paper={NOTES[deed] ?? "#e7e8ea"} seed={15} thick={3} /><Sign name={deed} /><p><b>{head[deed]}</b>{text}</p></div>;
}

/** Der einzige Ort, an dem etwas zu Claude gehen kann, und er sagt es dazu. Bei geschützter Post gibt es den Knopf nicht. */
function Ask({ letter, ad, summed, onAsk }: { letter: PostLetter; ad: boolean; summed: boolean; onAsk: (wish: Wish) => void }) {
  const { shield, unsubscribe, claude, replyTo } = letter;
  return (
    <>
      {shield && <div className="pz-bleibt"><Sign name="schloss" /><p><b>Bleibt im Haus.</b> {stays(shield, shield.ask ? (replyTo ? " Antworten kannst du trotzdem." : "") : ` Diesen Brief zeige ich Claude nie.${replyTo ? " Antworten schreibst du selbst." : ""}`)}</p></div>}
      {!shield && claude && !ad && (replyTo !== null || !summed) && (
        <div className="pz-geht"><div>{replyTo !== null && <Ink sign="hinaus" label="Antwort vorschlagen" run={() => onAsk("antwort")} />}{!summed && <Ink sign="hinaus" label="Zusammenfassen" run={() => onAsk("kurz")} />}</div><p>Dafür geht dieser eine Brief an Claude.</p></div>
      )}
      {unsubscribe && (
        <div className="pz-geht"><div><a className="pz-knopf" href={unsubscribe.href} target="_blank" rel="noopener noreferrer"><Edge seed={27} /><Sign name="abmelden" /><span>Abbestellen</span></a></div><p>Öffnet {unsubscribe.way === "mail" ? `eine Mail an ${unsubscribe.target}` : unsubscribe.target}. Dort klickst du selbst, ich nie.</p></div>
      )}
    </>
  );
}

// --- Drei Fragen vor dem ersten Mal -------------------------------------------

/** Ohne Firma, Schule und Familie weiss Damon nicht, welcher Brief im Haus bleiben muss. Eine nach der anderen, und „Gibt es nicht“ ist auch eine Antwort. */
function Question({ topic, left, onAnswer }: { topic: Topic; left: number; onAnswer: (topic: Topic, text: string | null) => Promise<string | null> }) {
  const [text, setText] = useState(""), [problem, setProblem] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const { question, label, placeholder } = QUESTIONS[topic], field = useRef<HTMLInputElement>(null);
  const answer = (said: string | null) => { if (busy) return; setBusy(true); void onAnswer(topic, said).then((error) => { setBusy(false); setProblem(error); if (error) field.current?.focus({ preventScroll: true }); }); };
  return (
    <form className="pz-blatt pz-aufgabe pz-fragen" aria-label={question} onSubmit={(event) => { event.preventDefault(); if (text.trim()) answer(text); }}><Edge seed={45} thick={5} />
      <header className="pz-kopf"><div><p className="pz-betreff">{questionsLeft(left)}</p><h3>{question}</h3></div><Sign name="schloss" /></header>
      <div className="pz-innen">
        <label><span>{label}</span><input ref={field} type="text" value={text} onChange={(event) => setText(event.target.value)} placeholder={placeholder} maxLength={300} autoComplete="off" autoCapitalize={topic === "familie" ? "words" : "none"} spellCheck={false} enterKeyHint="done" /></label>
        {problem && <p className="pz-achtung" role="alert">{problem}</p>}
        <div className="pz-reihe"><button type="submit" className="pz-knopf pz-stark" disabled={busy || !text.trim()}><Edge paper="#ffd23f" seed={47} /><Sign name="ja" /><span>{busy ? "Ich merke es mir …" : "Merken"}</span></button><Ink sign="nicht" label={NONE} disabled={busy} run={() => answer(null)} /></div>
        <p className="pz-leise">Briefe von dort zeige ich Claude nie. Ändern kannst du das bei den Postfächern.</p>
      </div>
    </form>
  );
}

// --- Aufgabe daraus ----------------------------------------------------------

function TaskSheet({ card, entry, onRetry, onMake, onCancel }: { card: PostCard; entry?: Letter; onRetry: () => void; onMake: (fields: { title: string; day: string; time: string }) => Promise<string | null>; onCancel: () => void }) {
  const task = entry?.state === "da" ? entry.letter.task : null;
  const [fields, setFields] = useState({ title: task?.title ?? "", day: task?.day ?? "", time: task?.time ?? "" });
  const [problem, setProblem] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const change = (name: keyof typeof fields) => (event: React.ChangeEvent<HTMLInputElement>) => setFields((all) => ({ ...all, [name]: event.target.value }));
  const neutral = task?.neutral ?? card.shield !== null, shielded = card.shield !== null || (entry?.state === "da" && entry.letter.shield !== null);
  return (
    <form
      className="pz-blatt pz-aufgabe" aria-label="Aufgabe daraus machen"
      onSubmit={(event) => { event.preventDefault(); if (busy) return; setBusy(true); void onMake(fields).then((error) => { setBusy(false); setProblem(error); }); }}
    ><Edge paper="#fff3c4" seed={33} thick={5} />
      <header className="pz-kopf"><div><h3>Aufgabe daraus machen</h3><p className="pz-betreff">{nameOf(card)}</p></div><Sign name="aufgabe" /></header>
      <div className="pz-innen">
        {entry?.state === "fehlt" && <div className="pz-achtung">{entry.error} Den Titel kannst du trotzdem selbst schreiben. <button type="button" className="pz-wort" onClick={onRetry}>Noch einmal holen</button></div>}
        <label><span>So heißt sie dann</span><input type="text" value={fields.title} onChange={change("title")} maxLength={120} required placeholder={entry?.state === "holt" || !entry ? "Ich überlege mir einen Titel …" : "Titel der Aufgabe"} enterKeyHint="done" /></label>
        {neutral && <p className="pz-grund"><Sign name="schloss" />{shielded ? NEUTRAL_TITLE : NEUTRAL_YET}</p>}
        <div className="pz-wann"><label><span>Tag</span><input type="date" value={fields.day} onChange={change("day")} /></label><label><span>Uhrzeit</span><input type="time" value={fields.time} onChange={change("time")} /></label></div>
        {problem && <p className="pz-achtung" role="alert">{problem}</p>}
        <div className="pz-reihe"><button type="submit" className="pz-knopf pz-stark" disabled={busy || !fields.title.trim()}><Edge paper="#ffd23f" seed={35} /><Sign name="aufgabe" /><span>{busy ? "Ich trage ein …" : "Aufgabe eintragen"}</span></button><Ink sign="nicht" label="Doch nicht" run={onCancel} /></div>
        <p className="pz-leise">Der Brief kommt danach in die Ablage.</p>
      </div>
    </form>
  );
}

// --- Antworten ---------------------------------------------------------------

function Reply({ card, entry, heard, onRetry, onAsk, onKeep, onSend, onSay }: { card: PostCard; entry?: Letter; heard?: Heard; onRetry: () => void; onAsk: () => void; onKeep: (text: string) => void; onSend: (to: string, text: string) => Promise<string | null>; onSay: (text: string) => void }) {
  const letter = entry?.state === "da" ? entry.letter : null, paper = useRef<HTMLElement>(null), slot = useRef<HTMLButtonElement>(null);
  const [text, setText] = useState(letter?.draft ?? heard?.draft ?? ""), [busy, setBusy] = useState(false);
  const saved = useRef(text), latest = useRef(text), keep = useRef(onKeep), { id } = card;
  useEffect(() => { latest.current = text; keep.current = onKeep; });
  // Beim Tippen ab und zu, und noch einmal beim Weggehen.
  const save = useCallback(() => {
    if (latest.current === saved.current) return;
    saved.current = latest.current;
    void saveReplyDraft(id, latest.current).catch(() => { saved.current = ""; });
  }, [id]);
  useEffect(() => { const timer = setTimeout(save, 1500); return () => clearTimeout(timer); }, [text, save]);
  useEffect(() => () => { if (latest.current !== saved.current) { keep.current(latest.current); save(); } }, [save]);

  if (entry?.state === "fehlt") return <article className="pz-blatt pz-antwort"><Edge seed={5} thick={5} /><div className="pz-innen"><p>{entry.error}</p><div className="pz-reihe"><Ink sign="immer" label="Noch einmal" run={onRetry} /></div></div></article>;
  if (!letter) return <article className="pz-blatt pz-antwort"><Edge seed={5} thick={5} /><div className="pz-innen"><p className="pz-holt" aria-busy>Ich hole den Brief …</p></div></article>;
  const { replyTo, otherReply, claude, shield } = letter;
  if (replyTo === null) return <article className="pz-blatt pz-antwort"><Edge seed={5} thick={5} /><div className="pz-innen"><p>An diese Adresse nimmt niemand Antworten an.</p></div></article>;
  const fromClaude = heard?.draft !== undefined && text === heard.draft;
  const post = async () => {
    if (!text.trim()) return onSay("Da steht noch nichts drin.");
    if (hasGap(text)) return onSay("Da ist noch eine Lücke mit […]. Füll sie erst aus.");
    setBusy(true);
    saved.current = text;
    const error = await onSend(replyTo, text);
    if (error) { setBusy(false); onSay(error); }
  };
  return (
    <>
      <article ref={paper} className="pz-blatt pz-antwort" data-fort={busy || undefined}><Edge seed={5} thick={5} />
        <header className="pz-kopf"><div><h3>Antwort an {nameOf(card)}</h3></div>{heard && <span className="pz-stempel">War bei Claude<br />{heard.at}</span>}<p className="pz-woher pz-an">geht an <b>{replyTo}</b></p></header>
        <div className="pz-innen">
          {otherReply && <p className="pz-achtung">In der Mail steht eine andere Adresse für Antworten: {otherReply}. Ich schicke sie trotzdem nur dem Absender.</p>}
          <textarea value={text} onChange={(event) => setText(event.target.value)} onBlur={save} maxLength={20_000} aria-label="Deine Antwort" placeholder="Schreib hier deine Antwort." />
          {fromClaude && <p className="pz-entwurf">Entwurf von Claude. Ändere, was du magst. Abgeschickt ist noch nichts.</p>}
          {shield && <div className="pz-bleibt"><Sign name="schloss" /><p><b>Bleibt im Haus.</b> {shield.ask ? "Das könnte Familie sein." : shield.reason} Hier schreibst du selbst.</p></div>}
          {!text && claude && <div className="pz-geht"><div><Ink sign="hinaus" label="Antwort vorschlagen" run={onAsk} /></div><p>Dafür geht dieser eine Brief an Claude.</p></div>}
        </div>
      </article>
      <button ref={slot} type="button" className="pz-schlitz" disabled={busy} onClick={() => void post()}><Edge paper="#3a435c" seed={37} thick={6} /><i /><span><Sign name="abschicken" />{busy ? "Kommt in den Schlitz …" : "Abschicken"}</span><small>Dreißig Sekunden lang holst du sie zurück. Danach lege ich den Brief ab.</small></button>
    </>
  );
}

// --- Ein Brief verlässt das Haus ---------------------------------------------

/** Nur dieser eine geht zur Tür hinaus, und er kommt mit einem Vorschlag zurück. Gefragt wird erst hier, einmal. */
function Outside({ card, boxes, rest, wish, ask, onDone }: { card: PostCard; boxes: readonly PostBox[]; rest: number; wish: Wish; ask: () => Promise<Answer>; onDone: (error: string | null, open?: boolean) => void }) {
  const [step, setStep] = useState<"drin" | "raus" | "liest" | "zurueck">("drin");
  const first = useRef({ ask, onDone, asked: null as ReturnType<typeof ask> | null });
  useEffect(() => {
    const now = first.current;
    let here = true;
    const quick = calm() ? 0.15 : 1;
    // Im Strict Mode läuft das zweimal. Gefragt wird trotzdem nur einmal.
    now.asked ??= now.ask();
    void (async () => {
      const wait = async (ms: number, next?: typeof step) => { await pause(ms * quick); if (here && next) setStep(next); };
      await wait(450, "raus");
      await wait(1400, "liest");
      const [answer] = await Promise.all([now.asked!, wait(1500)]);
      if (!here) return;
      if (!answer.ok) return now.onDone(answer.error, answer.open);
      setStep("zurueck");
      await wait(1600);
      if (here) now.onDone(null);
    })();
    return () => { here = false; };
  }, []);
  const nr = boxes.findIndex(({ id }) => id === card.boxId);
  const says = { drin: "Nur dieser eine Brief geht hinaus.", raus: "Nur dieser eine Brief geht hinaus.", liest: wish === "kurz" ? "Claude liest ihn und fasst ihn zusammen." : "Claude liest ihn und schreibt einen Vorschlag.", zurueck: "Der Zettel kommt zurück. Abgeschickt ist noch nichts." }[step];
  return (
    <div className="pz-hinaus" data-schritt={step}><Edge seed={39} thick={6} />
      <div className="pz-szene" aria-hidden>
        <div className="pz-drin"><b>Dein Haus</b><div className="pz-bleiben">{Array.from({ length: Math.min(6, rest) }, (_, n) => <i key={n} style={{ "--n": n } as React.CSSProperties} />)}</div><small>{rest} {rest === 1 ? "bleibt" : "bleiben"} hier</small></div>
        <div className="pz-wand"><i /></div>
        <div className="pz-draussen"><b>Draußen</b><div className="pz-claude"><Edge paper="#dbe7f3" seed={41} />Claude</div></div>
        <div className="pz-brief"><Edge paper="#fffdf6" seed={43} thick={3} /><Stamp label={boxes[nr]?.label ?? "?"} nr={nr} /><span>{nameOf(card)}</span></div>
      </div>
      <p className="pz-sagt" aria-live="polite">{says}</p>
    </div>
  );
}
