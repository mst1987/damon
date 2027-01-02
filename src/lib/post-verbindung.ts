import "server-only";

import { Readable } from "node:stream";

import type { FetchMessageObject, ImapFlow, MessageStructureObject } from "imapflow";

import { probeAllowed, type ProviderName } from "@/lib/post-anbieter";
import type { Attachment } from "@/lib/post-regeln";
import { ADDRESS, oneLine } from "@/lib/post-text";

/**
 * Die Leitung zu den Postfächern (IMAP und SMTP). Die Server stehen hier fest
 * und sind nirgends einstellbar; das Zertifikat wird immer geprüft.
 *
 * Gelesen wird nur mit „EXAMINE“: Das Postfach ist dabei schreibgeschützt, und
 * nichts kann aus Versehen als gelesen gelten. Endgültig gelöscht wird nie, dafür
 * gibt es hier gar keinen Weg, nur Verschieben.
 *
 * Die beiden Pakete lädt Damon erst, wenn wirklich jemand ein Postfach hat.
 *
 * Fehler kommen als `PostError` mit einer Sorte heraus. Was der Server oder die
 * Bibliothek wörtlich gesagt hat, bleibt hier: Darin stehen Adressen und Betreffe.
 */

export type Trouble =
  /** Adresse oder Passwort stimmt nicht, oder IMAP ist ausgeschaltet. */
  | "anmeldung"
  | "netz"
  /** Die Mail liegt nicht mehr dort. */
  | "weg"
  /** Das Postfach kann das nicht, oder ein Ordner fehlt. */
  | "geht-nicht"
  /** Beim Versand: sicher nicht angenommen. */
  | "abgelehnt"
  /** Beim Versand: abgebrochen, als sie schon unterwegs sein konnte. */
  | "unklar";

export class PostError extends Error {
  constructor(readonly trouble: Trouble) {
    super(`Post: ${trouble}`);
    this.name = "PostError";
  }
}
export const troubleOf = (error: unknown): Trouble => (error instanceof PostError ? error.trouble : "netz");

export type Access = { provider: ProviderName; address: string; password: string };
export type Spot = { place: string; uid: number | null; messageId: string | null };

/** Der Inhalt einer Mail als Text und HTML. `complete` ist falsch, wenn etwas fehlt oder zu gross war. */
export type Body = { plain: string; html: string; complete: boolean };
export type Arrived = {
  uid: number;
  messageId: string | null;
  references: string | null;
  from: { name: string; address: string };
  replyTo: string | null;
  subject: string;
  at: Date;
  seen: boolean;
  answered: boolean;
  headers: Record<string, string>;
  attachments: Attachment[];
  body: Body;
};
export type Inbox = {
  validity: string;
  fresh: Arrived[];
  /** Was vom Bekannten noch im Eingang liegt. Der Rest wurde anderswo erledigt. */
  present: { uid: number; seen: boolean; answered: boolean }[];
  /** Es gibt noch mehr Neues, als auf einmal geholt wurde. */
  more: boolean;
};
export type Letter = { to: string; subject: string; text: string; messageId: string; inReplyTo: string | null; references: string | null };

/** Was Damon von einem Postfach braucht. Die Tests können etwas anderes hineingeben. */
export type Carrier = {
  check: (access: Access) => Promise<void>;
  inbox: (access: Access, query: { since: Date; known: readonly number[]; validity: string | null; limit: number }) => Promise<Inbox>;
  contacts: (access: Access, since: Date) => Promise<string[]>;
  body: (access: Access, spot: Spot) => Promise<Body>;
  move: (access: Access, spot: Spot, to: "archiv" | "papierkorb" | "eingang") => Promise<{ place: string; uid: number | null }>;
  send: (access: Access, letter: Letter) => Promise<void>;
  /** Danach: eine Kopie unter „Gesendet“ und der Vermerk „beantwortet“. */
  file: (access: Access, letter: Letter, answered: Spot) => Promise<void>;
};

export const INBOX = "INBOX";
const ARCHIVE_NAME = "Archiv";
/** Mehr Text liest Damon nicht. Längere Mails gelten als nicht ganz geprüft. */
const MAX_PART = 400_000;
const MAX_PARTS = 6;
const LIMIT_MS = 90_000;
const KEEP_MS = 45_000;

type Line = { host: string; port: number; secure: boolean };
type Servers = { imap: Line; smtp: Line; keepsSent: boolean };

const SERVERS: Record<Exclude<ProviderName, "probe">, Servers> = {
  webde: {
    imap: { host: "imap.web.de", port: 993, secure: true },
    smtp: { host: "smtp.web.de", port: 587, secure: false },
    keepsSent: false,
  },
  gmail: {
    imap: { host: "imap.gmail.com", port: 993, secure: true },
    smtp: { host: "smtp.gmail.com", port: 465, secure: true },
    keepsSent: true,
  },
};

/** Für die Probe ohne Verschlüsselung, dafür nur am eigenen Rechner und nie in der fertigen App. */
function serversOf(provider: ProviderName): Servers {
  if (provider !== "probe") return SERVERS[provider];
  if (!probeAllowed()) throw new PostError("geht-nicht");
  const line = (port: number): Line => ({ host: "127.0.0.1", port, secure: false });
  return { imap: line(Number(process.env.POST_PROBE_IMAP) || 3213), smtp: line(Number(process.env.POST_PROBE_SMTP) || 3214), keepsSent: false };
}

const TLS = { rejectUnauthorized: true, minVersion: "TLSv1.2" } as const;

function translate(error: unknown): PostError {
  if (error instanceof PostError) return error;
  const { authenticationFailed, code } = (error ?? {}) as { authenticationFailed?: boolean; code?: string };
  return new PostError(authenticationFailed || code === "EAUTH" ? "anmeldung" : "netz");
}

// --- IMAP --------------------------------------------------------------------

type Slot = { queue: Promise<unknown>; client?: ImapFlow; password?: string; timer?: NodeJS.Timeout };
const shared = globalThis as unknown as { damonPost?: Map<string, Slot> };
const slots = (shared.damonPost ??= new Map());

function hangUp(slot: Slot): void {
  clearTimeout(slot.timer);
  slot.client?.close();
  slot.client = undefined;
  slot.password = undefined;
}

/** Beim Entfernen eines Postfachs: Leitung zu, Passwort aus dem Speicher. */
export function forgetLine({ provider, address }: Pick<Access, "provider" | "address">): void {
  const slot = slots.get(`${provider}:${address}`);
  if (slot) hangUp(slot);
  slots.delete(`${provider}:${address}`);
}

async function connect({ provider, address, password }: Access): Promise<ImapFlow> {
  const { imap } = serversOf(provider);
  const { ImapFlow: Client } = await import("imapflow");
  const client = new Client({
    ...imap,
    ...(imap.secure ? { tls: TLS } : { doSTARTTLS: false }),
    auth: { user: address, pass: password },
    // Die Bibliothek schriebe sonst jeden Befehl samt Betreffen ins Protokoll.
    logger: false,
    disableAutoIdle: true,
    clientInfo: { name: "Damon" },
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 60_000,
    maxLiteralSize: 20_000_000,
  });
  // Bricht die Leitung in der Pause ab, ist das kein Absturz: Beim nächsten Mal wird neu gewählt.
  client.on("error", () => {});
  await client.connect();
  return client;
}

/**
 * Ein Schritt am Postfach. Je Postfach läuft immer nur einer, und die Leitung
 * bleibt danach kurz offen: Wer zehn Mails wegtippt, soll sich nicht zehnmal anmelden.
 */
function withLine<T>(access: Access, run: (client: ImapFlow) => Promise<T>): Promise<T> {
  const key = `${access.provider}:${access.address}`;
  const slot: Slot = slots.get(key) ?? { queue: Promise.resolve() };
  slots.set(key, slot);
  const turn = slot.queue.then(async () => {
    clearTimeout(slot.timer);
    let limit: NodeJS.Timeout | undefined;
    try {
      if (!slot.client?.usable || slot.password !== access.password) {
        hangUp(slot);
        slot.client = await connect(access);
        slot.password = access.password;
      }
      const tooLong = new Promise<never>((_, reject) => {
        limit = setTimeout(() => reject(new PostError("netz")), LIMIT_MS);
      });
      const result = await Promise.race([run(slot.client), tooLong]);
      slot.timer = setTimeout(() => hangUp(slot), KEEP_MS);
      slot.timer.unref();
      return result;
    } catch (error) {
      const known = translate(error);
      // „Die Mail ist weg“ ist eine Auskunft, dafür muss niemand auflegen.
      if (known.trouble === "weg" || known.trouble === "geht-nicht") {
        slot.timer = setTimeout(() => hangUp(slot), KEEP_MS);
        slot.timer.unref();
      } else hangUp(slot);
      throw known;
    } finally {
      clearTimeout(limit);
    }
  });
  slot.queue = turn.catch(() => {});
  return turn;
}

type Parts = { plain: string[]; html: string[]; attachments: Attachment[]; complete: boolean; single: boolean };

/** Geht den Bauplan einer Mail durch. Geholt werden nur die Textteile, Anhänge werden nur genannt. */
function partsOf(root: MessageStructureObject | undefined): Parts {
  const found: Parts = { plain: [], html: [], attachments: [], complete: root !== undefined, single: !root?.childNodes };
  const walk = (node: MessageStructureObject, depth: number): void => {
    if (depth > 12) return void (found.complete = false);
    const kind = node.type.toLowerCase();
    if (node.childNodes && kind.startsWith("multipart/")) {
      // Verschlüsselt: Was darin steht, weiss Damon nicht.
      if (kind === "multipart/encrypted") found.complete = false;
      return node.childNodes.forEach((child) => walk(child, depth + 1));
    }
    const name = node.dispositionParameters?.filename ?? node.parameters?.name ?? "";
    const text = kind === "text/plain" || kind === "text/html";
    if (text && node.disposition !== "attachment" && !name) {
      const list = kind === "text/plain" ? found.plain : found.html;
      if (list.length >= MAX_PARTS || (node.size ?? 0) > MAX_PART) found.complete = false;
      if (list.length < MAX_PARTS) list.push(node.part ?? "1");
      return;
    }
    if (/pkcs7-mime|pgp-encrypted/.test(kind)) found.complete = false;
    // Bilder im Text sind Schmuck, keine Anhänge.
    if (kind.startsWith("image/") && node.disposition !== "attachment") return;
    if (/^application\/(?:pgp-signature|pkcs7-signature|x-pkcs7-signature)$/.test(kind)) return;
    const title = name || (kind === "message/rfc822" ? node.envelope?.subject || "Weitergeleitete Mail" : "Anhang");
    found.attachments.push({ name: oneLine(title, 120), kind, size: node.size ?? 0 });
  };
  if (root) walk(root, 0);
  return found;
}

/** Zeichen, die Damon sicher lesen kann. Bei allem anderen wäre die Prüfung geraten. */
const READABLE = /^(?:utf-?8|us-?ascii|ascii)$/i;

async function readBody(client: ImapFlow, uid: number, { single, ...parts }: Parts): Promise<Body> {
  const wanted = [...parts.plain, ...parts.html];
  const options = { uid: true, maxBytes: MAX_PART };
  const found = new Map<string, string>();
  let { complete } = parts;
  const take = (part: string, content: Buffer | null | undefined, charset: string | undefined) => {
    if (!content || (charset && !READABLE.test(charset))) complete = false;
    if (content) found.set(part, content.toString("utf8"));
  };
  if (single && wanted.length > 0) {
    // Eine Mail aus einem Stück hat keine Teile mit eigenem Kopf. Das kann nur der einfache Weg.
    const { content, meta } = await client.download(String(uid), "1", options);
    const chunks: Buffer[] = [];
    for await (const chunk of content ?? []) chunks.push(Buffer.from(chunk as Buffer));
    take(wanted[0], content ? Buffer.concat(chunks) : null, meta?.charset);
  } else if (wanted.length > 0) {
    const answer = await client.downloadMany(String(uid), wanted, { ...options, decodeText: true });
    for (const part of wanted) take(part, answer[part]?.content, answer[part]?.meta.charset);
  }
  const join = (list: string[], between: string) => list.flatMap((part) => found.get(part) ?? []).join(between);
  return { plain: join(parts.plain, "\n\n"), html: join(parts.html, "\n"), complete };
}

/** Kopfzeilen als Namen und Werte. Umgebrochene Zeilen gehören zusammen. */
export function parseHeaders(raw: Buffer | undefined): Record<string, string> {
  const found: Record<string, string> = {};
  for (const line of (raw?.toString("utf8") ?? "").slice(0, 60_000).replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/)) {
    const at = line.indexOf(":");
    if (at > 0) found[line.slice(0, at).trim().toLowerCase()] ??= line.slice(at + 1).trim();
  }
  return found;
}

const MESSAGE_ID = /<[^<>\s]{1,400}>/g;
/** Nur, was wie eine Kennung aussieht. Sie kommt später in die Kopfzeilen der Antwort. */
const idsIn = (text: string | undefined, max: number): string | null => text?.match(MESSAGE_ID)?.slice(-max).join(" ") ?? null;
const WANTED = ["list-unsubscribe", "list-id", "precedence", "auto-submitted", "x-auto-response-suppress", "references"];

async function open(client: ImapFlow, place: string, readOnly: boolean): Promise<string> {
  try {
    return String((await client.mailboxOpen(place, { readOnly })).uidValidity);
  } catch (error) {
    if (!client.usable) throw error;
    throw new PostError(place === INBOX ? "netz" : "weg");
  }
}

/**
 * Sucht die Mail im geöffneten Ordner. Die Nummer allein genügt nicht: Zählt das
 * Postfach neu, gehört sie auf einmal zu einer anderen. Verschoben wird nur, was
 * nachweislich die gemeinte Mail ist.
 */
async function locate(client: ImapFlow, { uid, messageId }: Spot): Promise<number> {
  if (uid !== null) {
    const found = await client.fetchOne(String(uid), { uid: true, envelope: true }, { uid: true });
    if (found && (messageId === null || found.envelope?.messageId === messageId)) return uid;
  }
  const hits = messageId ? await client.search({ header: { "message-id": messageId } }, { uid: true }) : [];
  const last = hits ? hits.at(-1) : undefined;
  if (last === undefined) throw new PostError("weg");
  return last;
}

async function folder(client: ImapFlow, kind: "archiv" | "papierkorb" | "gesendet"): Promise<string> {
  const folders = await client.list();
  const marked = (flag: string) => folders.find(({ specialUse }) => specialUse === flag)?.path;
  if (kind === "papierkorb" || kind === "gesendet") {
    const path = marked(kind === "papierkorb" ? "\\Trash" : "\\Sent");
    if (!path) throw new PostError("geht-nicht");
    return path;
  }
  // Bei Gmail heisst Archivieren: Es liegt nur noch unter „Alle Nachrichten“.
  const path = marked("\\Archive") ?? marked("\\All") ?? folders.find(({ name }) => /^archive?$/i.test(name))?.path;
  return path ?? (await client.mailboxCreate(ARCHIVE_NAME)).path;
}

async function compose(from: string, { to, subject, text, messageId, inReplyTo, references }: Letter): Promise<Buffer> {
  const { default: MailComposer } = await import("nodemailer/lib/mail-composer");
  return new MailComposer({
    from: { name: "", address: from },
    to: { name: "", address: to },
    subject: oneLine(subject, 250),
    text,
    messageId,
    ...(inReplyTo && { inReplyTo }),
    ...(references && { references }),
    disableFileAccess: true,
    disableUrlAccess: true,
    newline: "win",
  })
    .compile()
    .build();
}

export const carrier: Carrier = {
  check: (access) => withLine(access, async (client) => void (await open(client, INBOX, true))),

  inbox: (access, { since, known, validity, limit }) =>
    withLine(access, async (client) => {
      const current = await open(client, INBOX, true);
      const mine = validity === current ? known : [];
      const found = await client.search({ since }, { uid: true });
      if (!found) throw new PostError("netz");
      const have = new Set(mine);
      const wanted = found.filter((uid) => !have.has(uid)).sort((a, b) => b - a);

      const present: FetchMessageObject[] = [];
      for (let at = 0; at < mine.length; at += 200) present.push(...(await client.fetchAll(mine.slice(at, at + 200).join(","), { uid: true, flags: true }, { uid: true })));
      const fresh: Arrived[] = [];
      const batch = wanted.slice(0, limit);
      const query = { uid: true, flags: true, envelope: true, bodyStructure: true, internalDate: true, headers: WANTED };
      const heads = batch.length > 0 ? await client.fetchAll(batch.join(","), query, { uid: true }) : [];
      for (const head of heads) {
        const parts = partsOf(head.bodyStructure);
        const sender = head.envelope?.from?.find(({ address }) => address) ?? head.envelope?.from?.[0];
        const address = sender?.address?.trim() ?? "";
        const headers = parseHeaders(head.headers);
        const replyTo = head.envelope?.replyTo?.find((entry) => entry.address)?.address?.toLowerCase() ?? null;
        fresh.push({
          uid: head.uid,
          messageId: head.envelope?.messageId ?? null,
          references: idsIn(headers.references, 20),
          from: { name: oneLine(sender?.name ?? "", 100), address: ADDRESS.test(address) ? address.toLowerCase() : "" },
          replyTo: replyTo && ADDRESS.test(replyTo) && replyTo !== address.toLowerCase() ? replyTo : null,
          subject: oneLine(head.envelope?.subject ?? "", 250),
          at: new Date(head.internalDate ?? head.envelope?.date ?? Date.now()),
          seen: head.flags?.has("\\Seen") ?? false,
          answered: head.flags?.has("\\Answered") ?? false,
          headers,
          attachments: parts.attachments,
          body: await readBody(client, head.uid, parts),
        });
      }
      return {
        validity: current,
        fresh,
        present: present.map(({ uid, flags }) => ({ uid, seen: flags?.has("\\Seen") ?? false, answered: flags?.has("\\Answered") ?? false })),
        more: wanted.length > batch.length,
      };
    }),

  contacts: (access, since) =>
    withLine(access, async (client) => {
      await open(client, await folder(client, "gesendet"), true);
      const found = (await client.search({ since }, { uid: true })) || [];
      const recent = found.slice(-400);
      const heads = recent.length > 0 ? await client.fetchAll(recent.join(","), { uid: true, envelope: true }, { uid: true }) : [];
      const people = heads.flatMap(({ envelope }) => [...(envelope?.to ?? []), ...(envelope?.cc ?? [])]);
      return [...new Set(people.flatMap(({ address }) => (address && ADDRESS.test(address) ? [address.toLowerCase()] : [])))];
    }),

  body: (access, spot) =>
    withLine(access, async (client) => {
      await open(client, spot.place, true);
      const uid = await locate(client, spot);
      const head = await client.fetchOne(String(uid), { uid: true, bodyStructure: true }, { uid: true });
      if (!head) throw new PostError("weg");
      return readBody(client, uid, partsOf(head.bodyStructure));
    }),

  move: (access, spot, to) =>
    withLine(access, async (client) => {
      const target = to === "eingang" ? INBOX : await folder(client, to);
      await open(client, spot.place, false);
      const uid = await locate(client, spot);
      if (target === spot.place) return { place: target, uid };
      // Ohne diese beiden räumte das Verschieben auch Mails weg, die ein anderes Programm nur vorgemerkt hat.
      if (!client.capabilities.has("MOVE") && !client.capabilities.has("UIDPLUS")) throw new PostError("geht-nicht");
      const moved = await client.messageMove(String(uid), target, { uid: true });
      if (!moved) throw new PostError("geht-nicht");
      const known = moved.uidMap?.get(uid);
      if (known !== undefined || spot.messageId === null) return { place: target, uid: known ?? null };
      await open(client, target, true);
      return { place: target, uid: await locate(client, { ...spot, uid: null }).catch(() => null) };
    }),

  send: async ({ provider, address, password }, letter) => {
    const { smtp } = serversOf(provider);
    if (!ADDRESS.test(letter.to) || !ADDRESS.test(address)) throw new PostError("abgelehnt");
    const raw = await compose(address, letter);
    const { default: SMTPConnection } = await import("nodemailer/lib/smtp-connection");
    const connection = new SMTPConnection({
      ...smtp,
      ...(provider === "probe" ? { ignoreTLS: true } : { requireTLS: !smtp.secure, tls: TLS }),
      logger: false,
      connectionTimeout: 15_000,
      greetingTimeout: 10_000,
      socketTimeout: 45_000,
    });
    // Der Text wird erst gelesen, wenn der Server ihn haben will. Bis dahin ist sicher nichts hinausgegangen.
    let handed = false;
    const message = new Readable({
      read() {
        handed = true;
        this.push(raw);
        this.push(null);
      },
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const fail = (error?: { code?: string; responseCode?: number } | null) => {
          const refused = (error?.responseCode ?? 0) >= 400;
          if (error?.code === "EAUTH") reject(new PostError("anmeldung"));
          else if (refused || error?.code === "EENVELOPE") reject(new PostError("abgelehnt"));
          else reject(new PostError(handed ? "unklar" : "netz"));
        };
        connection.on("error", fail);
        connection.on("end", () => fail());
        connection.connect((error) => {
          if (error) return fail(error);
          connection.login({ user: address, pass: password }, (refusal) => {
            if (refusal) return fail(refusal);
            connection.send({ from: address, to: [letter.to] }, message, (problem) => (problem ? fail(problem) : resolve()));
          });
        });
      });
      connection.quit();
    } catch (error) {
      connection.close();
      throw error;
    }
  },

  file: (access, letter, answered) =>
    withLine(access, async (client) => {
      if (!serversOf(access.provider).keepsSent) {
        const sent = await folder(client, "gesendet");
        await open(client, sent, true);
        const there = await client.search({ header: { "message-id": letter.messageId } }, { uid: true });
        if (!there || there.length === 0) await client.append(sent, await compose(access.address, letter), ["\\Seen"]);
      }
      await open(client, answered.place, false);
      const uid = await locate(client, answered);
      await client.messageFlagsAdd(String(uid), ["\\Answered"], { uid: true });
    }),
};
