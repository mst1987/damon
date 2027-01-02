import "@/app/stil/post.css";

import type { Metadata } from "next";
import Link from "next/link";

import { Icon, type IconName } from "@/components/icon";
import { MailboxForm, NamesForm, ProtectForm } from "@/components/postfaecher";
import { Act } from "@/components/tun";
import { requireLogin } from "@/lib/auth";
import { learned, loadPost, type PostBox } from "@/lib/post";
import { familyNames, LEARNS_AT, type Rule } from "@/lib/post-ablage";
import { TURNS_PER_DAY } from "@/lib/post-claude";
import { NONE, QUESTIONS, type Topic } from "@/lib/post-fragen";
import { FOLDER_NAMES } from "@/lib/post-regeln";
import { nowLocal, relativeDay } from "@/lib/zeit";
import { answerFamily, answerQuestion, fetchPost, forgetRule, removeMailbox } from "@/post-aktionen";

export const metadata: Metadata = { title: "Postfächer" };
export const dynamic = "force-dynamic";

function Group({ icon, title, children }: { icon: IconName; title: string; children: React.ReactNode }) {
  return (
    <section className="gruppe">
      <h2><Icon name={icon} />{title}</h2>
      <div>{children}</div>
    </section>
  );
}

const DOT: Record<PostBox["state"], string> = { neu: "aus", ok: "an", anmeldung: "stoerung", netz: "stoerung", schluessel: "stoerung" };

function checked({ state, checkedAt }: PostBox, today: string): string {
  if (checkedAt === null) return state === "neu" ? "Ich sehe gerade zum ersten Mal nach." : "Ich war noch nicht drin.";
  const { day, time } = nowLocal(new Date(checkedAt));
  return `Zuletzt nachgesehen ${day === today ? "" : `${relativeDay(day, today)} `}um ${time}.`;
}

const senderText = (sender: string) => (sender.startsWith("@") ? `Alles von ${sender.slice(1)}` : sender);

function ruleText({ sender, kind, folder }: Rule): string {
  if (kind === "immer") return `${sender} liegt immer vorn`;
  if (kind === "nie") return `${sender} ist nicht wichtig`;
  return `${sender} kommt nach „${folder ? FOLDER_NAMES[folder] : ""}“`;
}

/** Was der Nutzer dazu gesagt hat, mit Knöpfen zum Ändern. */
function Entries({ rules, turn }: { rules: readonly Rule[]; /** Aus Familie keine machen, oder umgekehrt. */ turn?: { text: string; yes: boolean } }) {
  if (rules.length === 0) return null;
  return (
    <ul className="postregeln">
      {rules.map(({ id, sender }) => (
        <li key={id}>
          <span>{senderText(sender)}</span>
          {turn && !sender.startsWith("@") && <Act action={answerFamily.bind(null, sender, turn.yes)} className="textknopf">{turn.text}</Act>}
          <Act action={forgetRule.bind(null, id)} className="textknopf" label={`${senderText(sender)} vergessen`}>Vergessen</Act>
        </li>
      ))}
    </ul>
  );
}

/** Eine der drei Fragen um ihr Feld herum: noch offen, mit „Gibt es nicht“ beantwortet, oder mit einem Eintrag. */
function Question({ topic, open, rules, children }: { topic: Topic; open: readonly Topic[]; rules: readonly Rule[]; children: React.ReactNode }) {
  const { label, question } = QUESTIONS[topic];
  const none = rules.find(({ kind, sender }) => kind === "ohne" && sender === topic);
  const asks = open.includes(topic);
  return (
    <>
      {asks && <p className="offen">Noch offen. {question}</p>}
      {none && <ul className="postregeln"><li><span>{NONE}</span><Act action={forgetRule.bind(null, none.id)} className="textknopf" label={`${label}: „${NONE}“ vergessen`}>Vergessen</Act></li></ul>}
      {children}
      {asks && <Act action={answerQuestion.bind(null, topic, null)} className="knopf klein leise keine" label={`${label}: ${NONE}`}>{NONE}</Act>}
    </>
  );
}

export default async function MailboxesPage() {
  await requireLogin();
  const { boxes, family, open } = loadPost();
  const { day } = nowLocal();
  const all = learned();
  const of = (kind: Rule["kind"]) => all.filter((rule) => rule.kind === kind);
  // Was erst einmal vorkam, ist noch keine Regel.
  const rules = all.filter(({ kind, count }) => kind === "immer" || kind === "nie" || (kind === "fach" && count >= LEARNS_AT));
  const strangers = of("fremd");
  return (
    <div className="seite mehr postfaecher">
      <header className="seitenkopf"><h1>Postfächer</h1><Link className="knopf klein leise" href="/verbindungen">Zurück</Link></header>

      {boxes.length > 0 && (
        <Group icon="stecker" title="Angemeldet">
          {boxes.map((box) => (
            <div key={box.id} className="verbindung">
              <h3><i className={DOT[box.state]} aria-hidden="true" />{box.address}<small>{box.label}</small></h3>
              <p>{box.trouble ? `${box.trouble} ` : ""}{checked(box, day)}</p>
              <details>
                <summary>Entfernen</summary>
                <p>Zugang, Entwürfe und alles, was ich mir von dort gemerkt habe, sind danach weg. Geschützte Absender bleiben geschützt, und in deinem Postfach selbst ändert sich nichts.</p>
                <Act action={removeMailbox.bind(null, box.id)} className="knopf klein leise">Endgültig entfernen</Act>
              </details>
            </div>
          ))}
          <Act action={fetchPost} className="knopf klein leise">Jetzt nachsehen</Act>
        </Group>
      )}

      <Group icon="plus" title={boxes.length > 0 ? "Noch ein Postfach" : "Postfach anmelden"}>
        <p className="gedaempft">WEB.DE oder Gmail. Das Passwort bewahre ich verschlossen auf und zeige es nie wieder an.</p>
        <MailboxForm />
        <div>
          <details>
            <summary>So geht es bei WEB.DE</summary>
            <ol>
              <li>Auf web.de anmelden, oben auf deine Initialen tippen und die E-Mail-Einstellungen öffnen.</li>
              <li>Dort unter „E-Mail empfangen“ den Punkt „POP3/IMAP“ wählen und den Zugriff erlauben. Anfangs ist er ausgeschaltet.</li>
              <li>Mit Zwei-Faktor-Anmeldung: In den Sicherheitseinstellungen ein anwendungsspezifisches Passwort anlegen und hier eintragen.</li>
              <li>Ohne sie nimmt WEB.DE nur dein gewöhnliches Passwort. Besser ist es, sie vorher einzuschalten.</li>
            </ol>
            <p>Nutzt es lange niemand, schaltet WEB.DE den Zugriff wieder ab.</p>
          </details>
          <details>
            <summary>So geht es bei Gmail</summary>
            <ol>
              <li>In deinem Google-Konto unter „Sicherheit“ die Bestätigung in zwei Schritten einschalten. Ohne sie gibt es keine App-Passwörter.</li>
              <li>Auf <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener noreferrer">myaccount.google.com/apppasswords</a> eines für Damon anlegen.</li>
              <li>Die 16 Buchstaben hier eintragen. Die Leerzeichen sind egal.</li>
            </ol>
            <p>Änderst du dein Google-Passwort, gilt das App-Passwort nicht mehr.</p>
          </details>
        </div>
      </Group>

      <Group icon="hilfe" title="Was an Claude geht">
        <p>Ich sortiere deine Post selbst, auf deinem eigenen Server. Dabei geht nichts hinaus.</p>
        <p>
          Claude bekommt nur die eine Mail, bei der du „Antwort vorschlagen“ oder „Zusammenfassen“ antippst: Betreff und Text, ohne Anhänge und
          ohne den alten Verlauf. Höchstens {TURNS_PER_DAY}-mal am Tag.
        </p>
        <p className="gedaempft">Machst du aus einer Mail eine Aufgabe, kann Claude deren Titel lesen, wie bei jeder Aufgabe.</p>
      </Group>

      <Group icon="haus" title="Bleibt immer im Haus">
        <div className="verbindung">
          <h3>Fest eingebaut</h3>
          <ul className="postfest"><li>Bank und Versicherung</li><li>Arzt und Krankenkasse</li><li>Ämter und Behörden</li><li>Anmeldecodes und Passwörter</li></ul>
          <p>Das geht nie an Claude, auch nicht, wenn du darauf tippst. Bin ich unsicher, bleibt die Mail auch hier. Für Arbeit, Schule und Familie gilt dasselbe, dabei kannst du mir helfen.</p>
          {open.length > 0 && <p><strong>Solange unten noch etwas offen ist, zeige ich Claude gar keine Mail.</strong></p>}
        </div>
        <div className="verbindung">
          <h3>Arbeit</h3>
          <p>Dienstplan, Gehalt oder Bewerbung erkenne ich selbst. Trag deine Firma ein, dann bleibt alles von dort hier.</p>
          <Question topic="arbeit" open={open} rules={all}>
            <Entries rules={of("arbeit")} />
            <ProtectForm kind="arbeit" label={QUESTIONS.arbeit.label} button="Firma eintragen" placeholder={QUESTIONS.arbeit.placeholder} />
          </Question>
        </div>
        <div className="verbindung">
          <h3>Schule</h3>
          <p>Schulen, Kitas, Hochschulen und Ausbildung erkenne ich meist selbst. Fehlt eine, trag sie ein.</p>
          <Question topic="schule" open={open} rules={all}>
            <Entries rules={of("schule")} />
            <ProtectForm kind="schule" label={QUESTIONS.schule.label} button="Schule eintragen" placeholder={QUESTIONS.schule.placeholder} />
          </Question>
        </div>
        <div className="verbindung">
          <h3>Familie</h3>
          <p>Schreibt jemand von einer privaten Adresse, bleibt die Mail hier, bis du mir gesagt hast, wer das ist.</p>
          {family.length > 0 && (
            <details>
              <summary>{family.length === 1 ? "Einen Absender kenne ich noch nicht" : `${family.length} Absender kenne ich noch nicht`}</summary>
              <ul className="postregeln fragen">
                {family.map(({ address, name }) => (
                  <li key={address}>
                    <span>Gehört {name ? `${name} (${address})` : address} zur Familie?</span>
                    <Act action={answerFamily.bind(null, address, true)} className="knopf klein leise">Ja, bleibt im Haus</Act>
                    <Act action={answerFamily.bind(null, address, false)} className="knopf klein leise">Nein</Act>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <Entries rules={of("familie")} turn={{ text: "Keine Familie", yes: false }} />
          <ProtectForm kind="familie" label="Adresse aus der Familie" button="Adresse eintragen" placeholder="die ganze Adresse" />
          <Question topic="familie" open={open} rules={all}>
            <NamesForm key={familyNames().join()} names={familyNames().join(", ")} />
          </Question>
          <p>Wer so heißt, bleibt auch im Haus.</p>
          {strangers.length > 0 && (
            <details>
              <summary>Keine Familie ({strangers.length})</summary>
              <Entries rules={strangers} turn={{ text: "Doch Familie", yes: true }} />
              <p>Nach dem Vergessen frage ich noch einmal.</p>
            </details>
          )}
        </div>
        <div className="verbindung">
          <h3>Andere Absender</h3>
          <Entries rules={of("schutz")} />
          <ProtectForm kind="schutz" label="Absender schützen" button="Schützen" placeholder="eine Adresse oder @firma.de" />
        </div>
      </Group>

      {rules.length > 0 && (
        <Group icon="idee" title="Das habe ich mir gemerkt">
          <ul className="postregeln">
            {rules.map((rule) => (
              <li key={rule.id}><span>{ruleText(rule)}</span><Act action={forgetRule.bind(null, rule.id)} className="textknopf">Vergessen</Act></li>
            ))}
          </ul>
        </Group>
      )}
    </div>
  );
}
