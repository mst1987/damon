/**
 * Aus einer Mail wird Text, und nur Text: kein HTML, das jemand ausführt, keine
 * Bilder, keine Zählpixel. Ein Link zeigt immer, wohin er wirklich führt. Alles
 * hier ist rein und läuft in einem Zug über den Inhalt, denn er kommt von Fremden
 * und soll den Server nicht aufhalten können.
 */

/** Ein Stück Text. Mit `href` ist es ein Link, `host` ist sein wirkliches Ziel. */
export type Piece = {
  text: string;
  href?: string;
  host?: string;
  /** Der Text nennt eine andere Adresse als die, zu der er führt. */
  misleading?: true;
};

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", shy: "", zwnj: "", zwj: "", ensp: " ", emsp: " ", thinsp: " ",
  auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", euro: "€", pound: "£", cent: "¢", sect: "§", deg: "°",
  ndash: "–", mdash: "—", hellip: "…", laquo: "«", raquo: "»", bdquo: "„", ldquo: "“", rdquo: "”", sbquo: "‚", lsquo: "‘", rsquo: "’",
  lsaquo: "‹", rsaquo: "›", middot: "·", bull: "•", copy: "©", reg: "®", trade: "™", times: "×", eacute: "é", egrave: "è", agrave: "à",
  ccedil: "ç", ecirc: "ê", ocirc: "ô", ntilde: "ñ", oslash: "ø", aring: "å", iexcl: "¡", iquest: "¿", rarr: "→", larr: "←",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]{2,8}));/gi, (whole, hex?: string, number?: string, name?: string) => {
    if (name) return ENTITIES[name] ?? ENTITIES[name.toLowerCase()] ?? whole;
    const code = hex ? parseInt(hex, 16) : Number(number);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "";
  });
}

/**
 * Nimmt heraus, was man nicht sieht: Steuerzeichen, Trennzeichen ohne Breite und
 * die Zeichen, mit denen sich die Schreibrichtung umdrehen lässt.
 */
export const visible = (text: string): string =>
  text
    .replace(/\r\n?|[\u2028\u2029]/g, "\n")
    .replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, " ")
    .replace(/[^\P{C}\n\t]|\u034f|\u115f|\u1160|\u17b4|\u17b5|\u3164|\uffa0/gu, "");

/** Eine Zeile ohne Umbrüche, für Betreff und Namen. Hier endet auch jeder Versuch, Kopfzeilen einzuschleusen. */
export const oneLine = (text: string, max: number): string => shorten(visible(text).replace(/\s+/g, " ").trim(), max);

/** Kürzt an einer Wortgrenze. */
export function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

// --- Links -------------------------------------------------------------------

const baseOf = (host: string) => host.toLowerCase().replace(/^www\./, "").split(".").slice(-2).join(".");

/** Wohin eine Adresse wirklich führt. Alles ausser Webseiten und Mailadressen ist hier kein Link. */
export function linkTarget(raw: string): { href: string; host: string } | null {
  if (!/^\s*(?:https?|mailto):/i.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol === "mailto:") {
    const address = safeDecode(url.pathname);
    return ADDRESS.test(address) ? { href: `mailto:${address}`, host: address } : null;
  }
  return url.protocol === "https:" || url.protocol === "http:" ? { href: url.href, host: url.host } : null;
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Eine einzelne Mailadresse, ohne Anführungszeichen, Kommas oder Umbrüche. */
export const ADDRESS = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/i;

function linkPiece(text: string, raw: string): Piece {
  const target = linkTarget(raw);
  if (!target) return { text };
  const named = /(?:^|[\s/@(])((?:[a-z0-9-]{1,63}\.){1,6}[a-z]{2,24})(?:[\s/:?#)]|$)/i.exec(text.slice(0, 300))?.[1];
  const ends = target.href.startsWith("mailto:") ? target.host.split("@")[1] : target.host.split(":")[0];
  return { text, ...target, ...(named && baseOf(named) !== baseOf(ends) && { misleading: true as const }) };
}

/** Reiner Text: Adressen darin werden zu Links, sonst bleibt er, wie er ist. */
export function readPlain(source: string): Piece[] {
  const text = visible(source).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const pieces: Piece[] = [];
  let from = 0;
  for (const match of text.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
    const url = match[0].replace(/[.,;:!?)\]]+$/, "");
    if (match.index > from) pieces.push({ text: text.slice(from, match.index) });
    pieces.push(linkPiece(url, url));
    from = match.index + url.length;
  }
  if (from < text.length) pieces.push({ text: text.slice(from) });
  return pieces;
}

// --- HTML --------------------------------------------------------------------

const SKIP = new Set(["script", "style", "head", "title", "template", "svg", "object", "iframe", "noscript", "select", "textarea", "math", "audio", "video", "canvas"]);
const VOID = new Set(["br", "img", "hr", "input", "meta", "link", "area", "base", "col", "embed", "source", "track", "wbr"]);
const BLOCK = new Set(["p", "div", "table", "tr", "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "section", "article", "header", "footer", "center", "pre", "address", "main", "dl", "dt", "dd"]);
const APART = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "table", "ul", "ol", "blockquote"]);
const HIDDEN = /display\s*:\s*none|visibility\s*:\s*hidden|max-height\s*:\s*0(?![.\d]*[1-9])|opacity\s*:\s*0(?![.\d]*[1-9])/i;
/** Schriftgrösse null versteckt nur, bis ein Element darin wieder eine nennt. Viele Vorlagen setzen sie aussen herum. */
const SIZE = /font-size\s*:\s*([.\d]+)/i;
const QUOTED = /gmail_quote|yahoo_quoted|moz-cite-prefix|divRplyFwdMsg|OutlookMessageHeader|protonmail_quote/;
const LONGEST_TAG = 20_000;

/** Wo ein Tag endet. Ein `>` in Anführungszeichen zählt nicht, solange das Tag nicht endlos wird. */
function tagEnd(html: string, from: number): number {
  const plain = html.indexOf(">", from);
  if (plain === -1) return -1;
  let quote = "";
  for (let at = from; at < html.length && at < from + LONGEST_TAG; at += 1) {
    const sign = html[at];
    if (quote) {
      if (sign === quote) quote = "";
    } else if (sign === ">") return at;
    else if ((sign === '"' || sign === "'") && /[=\s]/.test(html[at - 1])) quote = sign;
  }
  return plain;
}

function attributes(tag: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const [, name, double, single, bare] of tag.slice(0, LONGEST_TAG).matchAll(/([a-z][a-z-]{0,30})\s{0,5}=\s{0,5}(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)) {
    found[name.toLowerCase()] ??= decodeEntities(double ?? single ?? bare ?? "");
  }
  return found;
}

export type Read = {
  pieces: Piece[];
  /** Was die Mail versteckt: unsichtbare Absätze und Bildtexte. Nur zum Prüfen, nie zum Zeigen oder Weitergeben. */
  hidden: string;
  /** Ab hier beginnt laut Auszeichnung der alte Verlauf. */
  quotedFrom: number | null;
};

export function readHtml(html: string): Read {
  const pieces: Piece[] = [];
  const hidden: string[] = [];
  const open: { name: string; hides: boolean; tiny: boolean }[] = [];
  /** Übersprungene Elemente ohne Ende. Einmal gesucht genügt. */
  const endless = new Set<string>();
  let depth = 0;
  const hiding = () => depth > 0 || open.at(-1)?.tiny === true;
  let length = 0;
  let quotedFrom: number | null = null;
  /** So viele Umbrüche stehen gerade am Ende; am Anfang der Mail braucht es keine. */
  let breaks = 2;
  let gap = false;
  let link: { href: string; text: string } | null = null;

  const push = (piece: Piece) => {
    const last = pieces.at(-1);
    length += piece.text.length;
    if (last && !last.href && !piece.href) last.text += piece.text;
    else if (piece.text) pieces.push(piece);
  };
  const write = (raw: string) => {
    const text = visible(raw).replace(/\s+/g, " ");
    if (!text) return;
    if (hiding()) return void hidden.push(text);
    if (link) return void (link.text += text);
    const body = text.trim();
    if (body) push({ text: `${(gap || text[0] === " ") && breaks === 0 ? " " : ""}${body}` });
    if (body) breaks = 0;
    gap = text.endsWith(" ") || (!body && gap) || !body;
  };
  const line = (count: number) => {
    if (hiding()) return;
    if (link) return void (link.text += " ");
    if (breaks < count) push({ text: "\n".repeat(count - breaks) });
    breaks = Math.max(breaks, count);
    gap = false;
  };
  const endLink = () => {
    if (!link) return;
    const { href, text } = link;
    link = null;
    const label = text.replace(/\s+/g, " ").trim();
    const target = linkTarget(href);
    // Ein Link ohne Text ist meist ein Zählpixel. Gezeigt wird er nicht, geprüft schon.
    if (!label) return void (target && hidden.push(target.host));
    if (breaks === 0 && (gap || text[0] === " ")) push({ text: " " });
    push(linkPiece(label, href));
    breaks = 0;
    gap = text.endsWith(" ");
  };
  const close = (name: string) => {
    for (let at = open.length - 1; at >= 0 && at > open.length - 100; at -= 1) {
      if (open[at].name !== name) continue;
      for (const entry of open.splice(at)) if (entry.hides) depth -= 1;
      return;
    }
  };

  let at = 0;
  const lastTag = html.lastIndexOf(">");
  while (at < html.length) {
    const next = html.indexOf("<", at);
    // Hinter dem letzten „>“ kann kein Tag mehr stehen, nur noch Text.
    if (next === -1 || (next > lastTag && !html.startsWith("<!--", next))) {
      write(decodeEntities(html.slice(at)));
      break;
    }
    if (next > at) write(decodeEntities(html.slice(at, next)));
    if (html.startsWith("<!--", next)) {
      const end = html.indexOf("-->", next + 4);
      // Ein Kommentar ohne Ende: Den Rest sieht niemand, geprüft wird er trotzdem.
      if (end === -1) {
        hidden.push(visible(html.slice(next + 4)));
        break;
      }
      at = end + 3;
      continue;
    }
    const name = /^<\/?([a-z][a-z0-9:-]{0,30})/i.exec(html.slice(next, next + 34))?.[1].toLowerCase();
    const end = name || /^<[!?]/.test(html.slice(next, next + 2)) ? tagEnd(html, next + 1) : -1;
    if (end === -1) {
      write("<");
      at = next + 1;
      continue;
    }
    at = end + 1;
    if (!name) continue;
    if (html[next + 1] === "/") {
      if (name === "a") endLink();
      close(name);
      if (BLOCK.has(name)) line(APART.has(name) ? 2 : 1);
      continue;
    }
    if (SKIP.has(name)) {
      const closing = new RegExp(`</${name}[\\s>]`, "gi");
      closing.lastIndex = at;
      const found = endless.has(name) ? null : closing.exec(html);
      if (found) at = tagEnd(html, found.index + 1) + 1;
      // Ohne Ende gilt nur das Tag selbst als übersprungen, sonst verschwände der Rest der Mail.
      else endless.add(name);
      continue;
    }
    const tag = html.slice(next, end);
    const needs = name === "a" || name === "img" || /style|hidden|class|type|id=/i.test(tag);
    const given = needs ? attributes(tag) : {};
    const hides = HIDDEN.test(given.style ?? "") || /\shidden(?:[\s=/]|$)/i.test(tag.replace(/"[^"]*"|'[^']*'/g, ""));
    if (name === "br") line(breaks + 1 > 2 ? 2 : breaks + 1);
    else if (name === "hr") line(2);
    else if (name === "img") {
      const label = given.alt?.trim();
      if (label && link && !hiding()) link.text += ` ${visible(label)} `;
      else if (label) hidden.push(visible(label));
    } else if (BLOCK.has(name)) {
      line(APART.has(name) ? 2 : 1);
      if (name === "li") write("- ");
    } else if (name === "td" || name === "th") gap = true;
    if (quotedFrom === null && (QUOTED.test(`${given.class ?? ""} ${given.id ?? ""}`) || (name === "blockquote" && given.type === "cite"))) quotedFrom = length;
    if (name === "a") {
      endLink();
      if (given.href && !hiding() && !hides) link = { href: given.href, text: "" };
    }
    if (!VOID.has(name) && !tag.endsWith("/")) {
      const size = SIZE.exec(given.style ?? "")?.[1];
      open.push({ name, hides, tiny: size === undefined ? open.at(-1)?.tiny === true : Number(size) === 0 });
      if (hides) depth += 1;
    }
  }
  endLink();
  return { pieces: trimPieces(pieces), hidden: hidden.join("\n"), quotedFrom };
}

function trimPieces(pieces: Piece[]): Piece[] {
  const kept = pieces.filter(({ text }) => text);
  const last = kept.at(-1);
  if (last && !last.href) last.text = last.text.trimEnd();
  return kept.filter(({ text }) => text);
}

export const textOf = (pieces: readonly Piece[]): string => pieces.map(({ text }) => text).join("");
export const hostsOf = (pieces: readonly Piece[]): string[] => [...new Set(pieces.flatMap(({ host }) => (host ? [host] : [])))];

// --- Alter Verlauf -----------------------------------------------------------

const LINE = /^-{2,}\s{0,3}(?:Urspr(?:ü|ue)ngliche (?:Nachricht|E-?Mail)|Original(?:-| )?(?:Nachricht|Message))/i;
const FROM = /^(?:Von|From): /i;
const SENT = /^(?:Gesendet|Sent): /i;
const HEAD = /^(?:Gesendet|Datum|Sent|Date|An|To|Betreff|Subject): /i;

/** Die Stelle, an der ein Programm den alten Verlauf angehängt hat, oder `null`. */
function historyStart(text: string): number | null {
  const lines = text.split("\n");
  let at = 0;
  for (const [index, line] of lines.entries()) {
    const after = lines.slice(index + 1, index + 5);
    const wrote = /^(?:Am|On) /i.test(line) && `${line} ${after[0] ?? ""}`.slice(0, 400);
    if (
      LINE.test(line) ||
      (wrote && (/(?:schrieb|wrote)\b.*:\s*$/i.test(line.slice(0, 400)) || (line.length < 200 && /(?:schrieb|wrote)\b.*:\s*$/i.test(wrote)))) ||
      (FROM.test(line) && after.some((next) => HEAD.test(next))) ||
      (SENT.test(line) && FROM.test(after[0] ?? "")) ||
      (line.startsWith(">") && after[0]?.startsWith(">") && after[1]?.startsWith(">"))
    ) return at;
    at += line.length + 1;
  }
  return null;
}

const FORWARD = /^(?:(?:re|aw|antw)\s*:\s*)?(?:wg|fw|fwd|weitergeleitet|weiterleitung)\s*:/i;
const FORWARD_MARK = /(?:Forwarded message|Weitergeleitete (?:Nachricht|E-?Mail)|weitergeleiteten (?:Nachricht|E-?Mail))/i;

/**
 * Trennt, was jetzt geschrieben wurde, vom Verlauf darunter. Bei einer
 * Weiterleitung ist das Alte gerade der Inhalt, dort bleibt alles zusammen.
 */
export function splitHistory(pieces: readonly Piece[], subject: string, hint: number | null = null): { fresh: Piece[]; old: Piece[] } {
  const text = textOf(pieces);
  const at = Math.min(historyStart(text) ?? Infinity, hint ?? Infinity);
  const whole = { fresh: [...pieces], old: [] };
  if (!Number.isFinite(at) || !text.slice(0, at).trim()) return whole;
  if (FORWARD.test(subject.trim()) || FORWARD_MARK.test(text.slice(Math.max(0, at - 120), at + 200))) return whole;
  const fresh: Piece[] = [];
  const old: Piece[] = [];
  let seen = 0;
  for (const piece of pieces) {
    const split = at - seen;
    seen += piece.text.length;
    if (split >= piece.text.length) fresh.push({ ...piece });
    else if (split <= 0) old.push({ ...piece });
    else if (piece.href) fresh.push({ ...piece });
    else {
      fresh.push({ text: piece.text.slice(0, split).trimEnd() });
      old.push({ text: piece.text.slice(split) });
    }
  }
  return { fresh: trimPieces(fresh), old: trimPieces(old) };
}

// --- Auszug ------------------------------------------------------------------

/** Die ersten Worte für die Liste. Anrede und lange Adressen sagen dort nichts. */
export function excerptOf(pieces: readonly Piece[], max = 200): string {
  const text = pieces
    .map((piece) => (piece.href && /^https?:/i.test(piece.text) ? ` ${piece.host} ` : piece.text))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  const greeting = /^(?:Hallo|Hi|Hey|Moin|Liebe[rs]?|Guten (?:Tag|Morgen|Abend)|Sehr geehrte[rs]?)\b[^,!]{0,60}[,!]\s+/i.exec(text)?.[0].length ?? 0;
  return shorten(text.length - greeting > 20 ? text.slice(greeting) : text, max);
}

// --- Die ganze Mail ----------------------------------------------------------

export type Content = {
  /** Was jetzt geschrieben wurde. Nur das wird vorgelesen und, auf Tipp, weitergegeben. */
  fresh: Piece[];
  old: Piece[];
  /** Alles zum Prüfen: beide Fassungen, Verlauf und Verstecktes. */
  all: string;
  hosts: string[];
  complete: boolean;
};

/**
 * Eine Mail kommt oft doppelt, als Text und als HTML. Gezeigt wird der Text, ausser
 * er ist nur ein „Bitte öffne das im Browser“. Geprüft wird immer beides.
 */
export function readMail({ plain, html, complete }: { plain: string; html: string; complete: boolean }, subject: string): Content {
  const flat = readPlain(plain);
  const rich = html.trim() ? readHtml(html) : null;
  const richText = rich ? textOf(rich.pieces) : "";
  const useRich = rich !== null && textOf(flat).length < richText.length * 0.5;
  return {
    ...splitHistory(useRich ? rich.pieces : flat, subject, useRich ? rich.quotedFrom : null),
    all: [textOf(flat), richText, rich?.hidden ?? ""].join("\n"),
    hosts: hostsOf([...flat, ...(rich?.pieces ?? [])]),
    complete,
  };
}
