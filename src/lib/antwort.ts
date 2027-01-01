/**
 * Zerlegt Damons Antwort in Absätze, Listen und Entwürfe. Mehr Gestaltung gibt
 * es im Gespräch nicht. Funktioniert auch mitten im Satz, während sie noch
 * entsteht.
 */

export type Block =
  | { kind: "absatz"; text: string }
  | { kind: "liste"; ordered: boolean; items: string[] }
  /** Ein fertiger Text zum Verschicken. `open`: Er wird gerade noch geschrieben. */
  | { kind: "entwurf"; text: string; open: boolean };

const BULLET = /^\s*[-•*]\s+(.*)$/;
const NUMBER = /^\s*\d{1,2}[.)]\s+(.*)$/;

function plainBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let gap = true;
  for (const line of text.split("\n")) {
    if (!line.trim()) {
      gap = true;
      continue;
    }
    const bullet = line.match(BULLET);
    const item = bullet ?? line.match(NUMBER);
    const last = blocks.at(-1);
    if (item) {
      const ordered = bullet === null;
      if (last?.kind === "liste" && last.ordered === ordered) last.items.push(item[1]);
      else blocks.push({ kind: "liste", ordered, items: [item[1]] });
    } else if (!gap && last?.kind === "absatz") last.text += `\n${line}`;
    else if (!gap && last?.kind === "liste") last.items[last.items.length - 1] += `\n${line.trim()}`;
    else blocks.push({ kind: "absatz", text: line });
    gap = false;
  }
  return blocks;
}

export function parseAnswer(text: string): Block[] {
  const blocks: Block[] = [];
  // Ein halb geschriebenes `<entw` am Ende soll nicht aufblitzen.
  let rest = text.replace(/<\/?[a-z]*$/i, "");
  for (;;) {
    const start = rest.search(/<entwurf>/i);
    if (start < 0) break;
    blocks.push(...plainBlocks(rest.slice(0, start)));
    const inner = rest.slice(start + "<entwurf>".length);
    const end = inner.search(/<\/entwurf>/i);
    blocks.push({ kind: "entwurf", text: (end < 0 ? inner : inner.slice(0, end)).trim(), open: end < 0 });
    if (end < 0) return blocks;
    rest = inner.slice(end + "</entwurf>".length);
  }
  return [...blocks, ...plainBlocks(rest)];
}

/**
 * Dieselbe Antwort zum Sprechen: für Damons Blase in der Wohnung. Die kennt keine Zeilen, deshalb wird aus
 * jedem Listenpunkt ein Satz. Der letzte bleibt ohne Punkt, denn vielleicht entsteht er gerade noch.
 */
export const plainAnswer = (text: string): string =>
  parseAnswer(text)
    .map((block) =>
      block.kind === "liste"
        ? block.items.map((item, index) => (block.ordered ? `${index + 1}. ${plain(item)}` : plain(item))).reduce(nextSentence)
        : plain(block.text)
    )
    .reduce(nextSentence, "");

const nextSentence = (before: string, next: string) => {
  const spoken = before.trimEnd();
  return spoken ? `${spoken}${/[.!?:;,…]["“”»)]?$/.test(spoken) ? "" : "."} ${next}` : next;
};

/** Steht etwas darin, das eine Sprechblase nicht kann: ein Link oder ein Text zum Kopieren? */
export const needsPage = (text: string): boolean =>
  parseAnswer(text).some((block) => block.kind === "entwurf") || pieces(text).some(({ href }) => href);

const plain = (text: string) => pieces(text).map((piece) => piece.text).join("");

export type Piece = { text: string; href?: string };

const LINK = /\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>")]+[^\s<>").,;:!?])/g;

/** Trennt Adressen vom Text. Andere Auszeichnung fällt weg, statt als Sternchen dazustehen. */
export function pieces(text: string): Piece[] {
  const clean = text.replace(/\*\*(.+?)\*\*/g, "$1");
  const found: Piece[] = [];
  let at = 0;
  for (const match of clean.matchAll(LINK)) {
    if (match.index > at) found.push({ text: clean.slice(at, match.index) });
    const href = match[2] ?? match[3];
    found.push({ text: match[1] ?? href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), href });
    at = match.index + match[0].length;
  }
  if (at < clean.length) found.push({ text: clean.slice(at) });
  return found;
}
