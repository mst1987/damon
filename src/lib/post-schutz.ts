/**
 * Welche Mail Claude **nie** sehen darf: Bank, Gesundheit, Behörden, Anmeldecodes,
 * Arbeit, Schule, Familie und jeder Absender, den der Nutzer selbst geschützt hat.
 * Familie lässt sich am Text nicht erkennen. Deshalb gilt jede private Adresse als
 * Familie, bis der Nutzer einmal gesagt hat, dass es keine ist. Im Zweifel geschützt:
 * Zu viel gesperrt heisst nur, dass er selbst schreibt. Zu wenig wäre nicht
 * zurückzuholen.
 *
 * Gelesen werden Adresse, Name, Betreff, der ganze Text samt altem Verlauf und
 * Verstecktem, Links und die Namen der Anhänge. Gefragt wird an genau einer
 * Stelle, in `post-claude.ts`, direkt vor dem Aufruf.
 */

export type ShieldKind = "bank" | "gesundheit" | "behoerde" | "code" | "arbeit" | "schule" | "familie" | "eigene" | "unklar";
export type Shield = {
  kind: ShieldKind;
  reason: string;
  /** Nur vermutet: Diese private Adresse kennt Damon noch nicht. Ein „Nein, keine Familie“ hebt genau das auf und sonst nichts. */
  ask?: string;
};

export const SHIELD_REASONS: Record<ShieldKind, string> = {
  bank: "Da geht es um Bank oder Konto.",
  gesundheit: "Da geht es um Gesundheit.",
  behoerde: "Das sieht nach Post vom Amt aus.",
  code: "Darin steht etwas zum Anmelden.",
  arbeit: "Da geht es um deine Arbeit.",
  schule: "Da geht es um Schule oder Ausbildung.",
  familie: "Da geht es um Familie.",
  eigene: "Diesen Absender hast du geschützt.",
  unklar: "Ich kann sie nicht ganz prüfen.",
};
export const shield = (kind: ShieldKind): Shield => ({ kind, reason: SHIELD_REASONS[kind] });

export type Checkable = {
  from: { name: string; address: string };
  replyTo?: string | null;
  subject: string;
  /** Alles, was in der Mail steht, auch Verlauf und Verstecktes. */
  text: string;
  /** Wohin ihre Links wirklich führen. */
  hosts?: readonly string[];
  attachments?: readonly string[];
  /** `false`, wenn ein Teil fehlt oder unlesbar ist. */
  complete?: boolean;
};

/** Was der Nutzer selbst gesagt hat. */
export type OwnKind = "eigene" | "arbeit" | "schule" | "familie";
export type House = {
  /** Eine Adresse oder, mit „@“ vorn, alles von dort. */
  entries: readonly { sender: string; kind: OwnKind }[];
  /** Private Adressen, zu denen er gesagt hat: keine Familie. */
  strangers: readonly string[];
  /** Familiennamen, freiwillig. */
  names: readonly string[];
  /** Seine eigenen Postfächer. Wer er selbst ist, muss Damon nicht fragen. */
  me: readonly string[];
};
export const NOBODY: House = { entries: [], strangers: [], names: [], me: [] };

// --- Gleich machen, was gleich aussieht --------------------------------------

const TWINS: Record<string, string> = {
  а: "a", в: "b", е: "e", ѕ: "s", і: "i", ј: "j", к: "k", м: "m", н: "h", о: "o", р: "p", с: "c", т: "t", у: "y", х: "x", ԁ: "d", ո: "n", ɡ: "g",
  α: "a", β: "b", ε: "e", ι: "i", κ: "k", ν: "v", ο: "o", ρ: "p", τ: "t", υ: "u", χ: "x",
};

/**
 * Kleinschreibung, Umlaute als zwei Buchstaben, ohne unsichtbare Zeichen und mit
 * lateinischen statt gleich aussehenden fremden Buchstaben.
 */
export function fold(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[^\P{C}\n\t]|\u034f/gu, "")
    .toLowerCase()
    .replace(/[äöüß]/g, (sign) => ({ ä: "ae", ö: "oe", ü: "ue", ß: "ss" })[sign]!)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[а-яѕіјԁոɡα-ω]/g, (sign) => TWINS[sign] ?? sign)
    .replace(/[^\S\n]+/g, " ");
}

// --- Absender ----------------------------------------------------------------

/** Ganze Teile einer Adresse: `ing` in „news.ing.de“, aber nicht in „training.de“. */
const part = (names: string) => new RegExp(`(?:^|[.@_-])(?:${names})(?=$|[.@_-])`);

const BANK_PARTS = part(
  "ing|dkb|vr|vrbank|rb|raiba|spk|ksk|kskkoeln|sskm|n26|bunq|gls|wise|visa|klarna|paypal|amex|revolut|monzo|diba|bic|iban|konto|kredit|bausparen|lbs|bhw|huk|huk24|ergo|axa|allianz|devk|lvm|wgv|cosmosdirekt|wuestenrot|debeka|signal-iduna|traderepublic|scalable|flatex|coinbase|bitpanda|binance|kraken|schufa|creditreform|boniversum|inkasso"
);
const BANK_WORDS = /bank(?!ett)|sparkasse|kreditkarte|mastercard|americanexpress|barclay|unicredit|comdirect|santander|raiffeisen|bausparkasse|schwaebisch-hall|versicherung|insurance|finanz(?!amt)|trade-?republic|inkasso/;
const HEALTH_PARTS = part("tk|dak|aok|ikk|bkk|hkk|hek|kkh|sbk|mhplus|knappschaft|barmer|debeka|mvz|med|labor|dr|drmed|doctolib|jameda|samedi|doctena|teleclinic|zava|ada|ukk|uniklinik|drk|praxis");
const HEALTH_WORDS = /arzt(?!ee)|aerzt|praxis|klinik|clinic|hospital|krankenhaus|krankenkasse|zahn|dental|medizin|medical|therap|apothek|radiolog|gesundheit|health|hebamme|pflegedienst|psych|orthopaed|gynaekolog|dermatolog|urolog|kardiolog|doctor|pharma|(?:^|[.@])uk-[a-z]/;
const STATE_HOSTS =
  /(?:^|[.@])(?:bund|bayern|nrw|niedersachsen|hessen|sachsen|berlin|hamburg|bremen|brandenburg|thueringen|saarland|rlp|sachsen-anhalt|baden-wuerttemberg|bwl?|schleswig-holstein|mecklenburg-vorpommern|landsh|fh-hessen|justiz|polizei)\.de$|\.gov(?:\.[a-z]{2})?$|\.gv\.at$|(?:^|[.@])admin\.ch$|\.europa\.eu$/;
const STATE_PARTS = part("stadt|landkreis|lkr|kreis|gemeinde|rathaus|elster|zoll|gez|bafa|kba|bva|bamf|drv|lra|justiz|gericht|polizei|stadt-?[a-z]{3,20}|landkreis-?[a-z]{3,20}|kreis-?[a-z]{3,20}|gemeinde-?[a-z]{3,20}");
const STATE_WORDS = /finanzamt|buergeramt|ordnungsamt|standesamt|jugendamt|sozialamt|landratsamt|arbeitsagentur|jobcenter|rentenversicherung|rundfunkbeitrag|familienkasse|ministerium|behoerde|amtsgericht|landgericht|staatsanwalt|stadtverwaltung|kreisverwaltung|bundes(?!liga|weit)[a-z]/;
/** Diese fangen so an und sind kein Amt. */
const NOT_STATE = /stadtwerk|stadtbibliothek|stadtbuecherei|stadtmagazin|stadtteil|stadtrad|kreisklasse|kreisliga|gemeindebrief/;
/** „Schulz“, „Schulte“, „Schuler“ und „Schulenburg“ sind Menschen, „Schuld“ und „Schulter“ etwas anderes. „Schulzeit“ und „Schultag“ zählen. */
const SCHOOL = "schul(?!z(?!ei|eu|ent)|t(?!a|u|o|r|ermin|est|eam)|d(?!i[er]|at)|en(?:burg|berg)|er(?![a-z]))|schueler";
const SCHOOL_APPS =
  "iserv|sdui|untis|foxeducation|edupage|moodle|stud-?ip|logineo|itslearning|antolin|mebis|bettermarks|kikom|stay-?informed|leandoo|famly|kita-?(?:info|plus|app)|webkita|sofatutor|classdojo";
const SCHOOL_PARTS = part("uni|tu|fh|th|hs|ph|fu|hu|tum|lmu|rwth|kit|edu|ac|ilias|fakultaet|ihk|hwk");
const SCHOOL_WORDS = new RegExp(
  [
    SCHOOL, SCHOOL_APPS, "(?:^|[.@_-])(?:kita|kitas|kiga|hort|krippe|vhs|ogs|azubis?)(?=$|[.@_-])",
    "gymnasi|kindergarten|kindertages|elternbeirat|elternrat|elternportal|eltern-?(?:nachricht|post|brief|info|app)|klassenlehr",
    "campus|universit|college|school|akademie|academy|berufskolleg|ausbildung",
  ].join("|")
);
const WORK_PARTS = part("hr|personal|recruiting|recruitment|karriere|career|careers|job|jobs|payroll|lohn|gehalt|lohnbuero|dienstplan|schichtplan|betriebsrat|xing|indeed");
const WORK_WORDS = /(?<!wett)bewerbung|personal(?:abteilung|buero|wesen|service|dienst|planung)|lohnbuchhaltung|zeitarbeit|zeiterfassung|stepstone|linkedin|personio|workwise|softgarden|kununu|arbeitgeber|human-?resources/;

/** In einem Anzeigenamen zählen nur Namen, die eindeutig sind: „Ing.“ und „Wise“ heissen auch Menschen. */
const NAME_PARTS: readonly [ShieldKind, RegExp][] = [
  ["bank", part("paypal|klarna|n26|dkb|visa|amex|revolut|schufa|huk|huk24|allianz|ing-diba|ing-deutschland|ing-bank|bausparen|inkasso")],
  ["gesundheit", part("aok|barmer|dak|tk|ikk|bkk|mvz|dr|drmed|doctolib|jameda")],
  ["behoerde", part("elster|zoll|polizei|stadt|landkreis|kreis|gemeinde|rathaus|justiz|gericht")],
  ["schule", part("kita|kitas|kiga|hort|krippe|uni|vhs|ogs|ihk|hwk|azubi|azubis")],
  ["schule", /^-?(?:tu|fh|th|hs|ph|fu|hu|rwth)-/],
  ["arbeit", part("hr-(?:team|abteilung|department|service)|personal|recruiting|karriere|jobs|betriebsrat|lohnbuero")],
];

// --- Text --------------------------------------------------------------------

const word = (names: string) => new RegExp(`(?:^|[^a-z0-9])(?:${names})(?![a-z0-9])`);

const BANK_TEXT = word(
  "sparkasse[a-z]*|[a-z]*sparkasse|volksbank[a-z]*|raiffeisen[a-z]*|commerzbank|deutschen? bank|postbank|hypovereinsbank|targobank|comdirect|consorsbank|norisbank|dkb|ing[- ]?diba|santander|[a-z]*kontoausz[a-z]*|kontostand[a-z]*|girokont[a-z]*|tagesgeldkont[a-z]*|kontonummer[a-z]*|bankverbindung[a-z]*|bankdaten|kontodaten|iban|bic|schufa[a-z]*|online-? ?banking|mobile-? ?banking|kreditkarten-?(?:abrechnung|nummer|daten|umsatz|umsaetze)[a-z]*|darlehen[a-z]*|kreditvertrag[a-z]*|baufinanzierung[a-z]*|ueberweisung(?:en)?|lastschriftmandat[a-z]*|depotauszug|wertpapierabrechnung|versicherungsschein|(?:bank|account) statements?|account (?:number|balance)|wire transfer"
);
const HEALTH_TEXT = word(
  "(?!schwarzt)[a-z]*arzt(?!ee)[a-z]*|[a-z]*aerzt[a-z]*|dr\\.? ?med[a-z.]*|(?:gemeinschafts|haus|kinder|frauen|zahn|physio|ergo|logo|heil|berufsausuebungs)praxis[a-z]*|praxisteam|praxis (?:dr|prof|am|an|fuer|dipl)[a-z.]*|(?:ihre|unsere|unserer|eure|deine|meine) praxis|praxis fuer|klinik[a-z]*|[a-z]+klinik[a-z]*|klinikum[a-z]*|krankenhaus[a-z]*|krankenkasse[a-z]*|krankenversicher[a-z]*|krankengeld|krankmeldung[a-z]*|krankschreib[a-z]*|krankgeschrieben|arbeitsunfaehig[a-z]*|[a-z]*befund[a-z]*|diagnose[a-z]*|labor(?:wert|ergebnis|befund)[a-z]*|blut(?:wert|bild|abnahme|druck|probe)[a-z]*|roentgen[a-z]*|mrt|ct-termin|ultraschall[a-z]*|patient(?:en|in|innen)[a-z]*|(?:der|ein|als|unser|lieber|geehrter) patient|[a-z]*therapie[a-z]*|[a-z]*therapeut[a-z]*|medikament[a-z]*|e-?rezept[a-z]*|folgerezept[a-z]*|rezeptbestellung|rezept (?:abholen|liegt|ist fertig)|apotheke[a-z]*|[a-z]*impf(?:ung|termin|pass|stoff|ausweis)[a-z]*|vorsorgeuntersuchung[a-z]*|untersuchungstermin[a-z]*|untersuchungsergebnis[a-z]*|sprechstunde[a-z]*|op-termin|operationstermin|schwangerschaft[a-z]*|psych(?:iat|olog|other)[a-z]*|hebamme[a-z]*|pflegegrad|pflegekasse|gesundheitsakte|patientenakte|zahnreinigung|doctolib|prescriptions?|diagnosis|hospital|clinic|medical (?:report|record|appointment)[a-z]*|test results?|doctor'?s? appointment"
);
const STATE_TEXT = word(
  "finanz(?:amt|aemter|verwaltung)[a-z]*|(?:buerger|ordnungs|jugend|sozial|standes|gesundheits|einwohnermelde|auslaender|versorgungs|arbeits|landrats|strassenverkehrs|schul|wohnungs|landes|bundes|kataster|zoll|veterinaer)amt[a-z]*|amtsblatt|arbeitsagentur|agentur fuer arbeit|jobcenter|[a-z]*behoerde[a-z]*|stadtverwaltung|kreisverwaltung|gemeindeverwaltung|(?:amts|land|oberlandes|verwaltungs|sozial|arbeits|finanz|familien)gerichts?|staatsanwalt[a-z]*|gerichtsvollzieher[a-z]*|[a-z]+bescheid(?:e|es|s)?|(?:ihr|ihren|ihrem|der|den|dem|einen|einem|dieser|diesen|beigefuegte[rn]?|anliegende[rn]?|neuer) bescheid|bescheid vom|aktenzeichen|az\\.?:|geschaeftszeichen|bussgeld[a-z]*|verwarnungsgeld|vorladung[a-z]*|steuernummer|steuer-?id[a-z]*|steueridentifikation[a-z]*|steuererklaerung[a-z]*|einkommensteuer[a-z]*|elster|rentenversicherung[a-z]*|sozialversicherung[a-z]*|elterngeld[a-z]*|kindergeld[a-z]*|familienkasse|buergergeld|wohngeld[a-z]*|bafoeg[a-z]*|personalausweis[a-z]*|reisepass[a-z]*|fuehrerschein[a-z]*|aufenthaltstitel|rundfunkbeitrag[a-z]*|wahlbenachrichtigung|tax (?:office|return|assessment|number)|court order"
);
const SCHOOL_TEXT = new RegExp(
  [
    SCHOOL, SCHOOL_APPS,
    "(?<![a-z])kita(?!r)|(?:wald|betriebs|stadt|natur|sprach)kita|kindergarten|kindergaert|kindertages|kinderkrippe|krippen(?:platz|kind|gruppe)|tagesm(?:utter|uetter)|vorschul|hort(?:kind|grupp|betreu|leit|platz)|(?<![a-z])(?:hort|hortes)(?![a-z])",
    "eltern(?:abend|beirat|brief|sprech|vertret|rat|post|gespraech|pflegschaft|nachmittag)|(?:liebe|werte|geehrte) eltern",
    "klassen(?:lehr|leit|fahrt|arbeit|pflegschaft|kasse|sprech|buch|zimmer|stufe|treffen|chat|ausflug)|(?<![a-z])klasse [1-9][0-3]?[a-f]?(?![a-z])|(?<![a-z0-9])[1-9][0-3]?[a-f]?\\.? ?klasse(?![a-z])",
    "lehrer(?:in|innen|zimmer|konferenz)?(?![a-z])|lehrkraft|lehrkraeft|erzieher|paedagog|(?<!arbeits|dienst|fuehrungs)zeugnis|stundenplan|vertretungsplan|hausaufgabe|unterricht(?!et|ung)|hitzefrei|ferienbetreuung|nachmittagsbetreuung|ganztag|wandertag|nachhilfe|referendar",
    "(?<![a-z])(?:uni|fh|ogs|abi|azubis?|ihk)(?![a-z])|abitur|universit|fakultaet|studium|studien(?:gang|fach|buero|sekret|ordnung|leistung|beratung|platz|gebuehr|bescheinig)|student|studier|semester|immatrikul|matrikel|vorlesung|klausur|bachelor|masterarbeit|dissertation|doktorarbeit|professor|dozent",
    "pruefungs(?:amt|anmeldung|ergebnis|termin|leistung|ordnung)|(?:abschluss|zwischen|gesellen|meister|nach|mathe|deutsch|englisch)pruefung|(?:meine|deine|naechste|muendliche|schriftliche)[rn]? pruefung",
    "ausbildung|auszubildende|berichtsheft|handwerkskammer|berufskolleg|gymnasium|(?<![a-z])(?:college|kindergarten|teacher|classroom|homework|report card|tuition)s?(?![a-z])|schools?(?![a-z])",
  ].join("|")
);
const WORK_TEXT = new RegExp(
  [
    "gehalts?(?:abrechnung|zettel|erhoehung|verhandlung|vorstellung|zahlung|eingang|nachweis)|(?<![a-z])(?:monats|jahres|brutto|netto|grund)?gehalt(?:s|es)?(?![a-z])",
    "lohn(?:abrechnung|zettel|steuer|fortzahlung|buchhaltung|erhoehung|zahlung|nachweis)|(?<![a-z])(?:mindest|stunden|brutto|netto|arbeits)?lohn(?![a-z])|entgelt(?:abrechnung|bescheinigung|fortzahlung)|verdienst(?:abrechnung|bescheinigung)",
    "arbeits(?!speicher|platte|flaeche|hose|handschuh|schritt)|arbeit(?:geber|nehmer)|(?<![a-z])arbeit(?![a-z])|(?<![a-z])ich arbeite|(?:muss|musst|muessen|soll|sollst|kannst|darf)[^.!?\\n]{0,40} arbeiten(?![a-z])",
    "(?:dienst|schicht|einsatz|urlaubs|personal)-?plan|(?:frueh|spaet|nacht|tag|wochenend)(?:schicht|dienst)|schicht(?:wechsel|tausch|dienst|leit|uebergabe)|(?<![a-z])schicht(?:en)?(?![a-z])",
    "dienst(?:reise|wagen|anweisung|lich|besprechung|handy|ausweis|vereinbarung|uebergabe|beginn|ende|schluss|zeugnis)|(?<![a-z])dienst(?![a-z])",
    "personal(?:abteilung|wesen|buero|rat|akte|nummer|gespraech|leit|referent|verantwort|mangel)|(?<![a-z])personaler|betriebs(?:rat|arzt|versammlung|vereinbarung|leit|ausflug|ferien|feier)|urlaubs(?:antrag|antraeg|anspruch|tage|genehmig|vertretung)",
    "(?<!wett)bewerb(?:ung|er(?:in|innen)?(?![a-z]))|(?<!wett)bewerben|bewirb|lebenslauf|vorstellungsgespraech|stellen(?:angebot|anzeige|ausschreibung|beschreibung)|(?:freie|offene|neue|deine|ihre)[nr]? stellen?(?![a-z])|(?<![a-z])stelle als|(?<![a-z])(?:neben|mini|midi|ferien|voll|teil|studenten)?job(?!st)",
    "(?<!an|ver)kuendig|aufhebungsvertrag|abmahnung|probezeit|ueberstunden|zeiterfassung|stundenzettel|gleitzeit|home-? ?office|vorgesetzt|abteilung|teamleit|team-?(?:meeting|besprechung|sitzung)|(?:liebes|hallo|mein|meinem) team(?![a-z])|jour fixe|(?<![a-z])(?:meeting|besprechung)|kundentermin",
    "kolleg(?:e|en|in|innen)(?![a-z])|(?<![a-z])chef(?:in|s|innen)?(?![a-z])|tarifvertrag|gewerkschaft|werkstudent|praktik(?:um|ant)",
    "payroll|payslip|salary|(?<![a-z])(?:employ(?:er|ee|ees|ment)|time ?sheets?|co-?workers?|colleagues?|resignation|human resources|performance review|shift (?:plan|schedule|swap)|my boss|(?:at|from|after) work)(?![a-z])",
  ].join("|")
);
const RELATIVES =
  "mutter|vater|eltern|tochter|toechter|sohn|soehne|bruder|brueder|schwester|schwestern|geschwister|grosseltern|grossmutter|grossvater|schwager|schwaegerin|schwieger[a-z]+|cousin|cousine|neffe|nichte|enkel|enkelin|enkelkinder|frau|mann|kind|kinder|kids|familie|patenkind";
const FAMILY_TEXT = word(
  [
    "mama|mami|mutti|papa|papi|vati|oma|omi|opa|opi|omas|opas|tante|onkel|patenonkel|patentante",
    `(?:dein|mein|unser|eur|euer)(?:e|er|em|en|es)? (?:(?:lieb|klein|gross|aelter|juenger)[a-z]{0,3} )?(?:${RELATIVES})`,
    "(?:die|den) (?:kinder|kindern|grosseltern)|familien(?:treffen|feier|essen|urlaub|chat|rat|kreis)",
    "(?:my|your|our) (?:mother|father|parents|daughter|son|brother|sister|aunt|uncle|wife|husband|kids?|children)|mom|mum|daddy|grandma|grandpa",
  ].join("|")
);
const CODE_TEXT = word(
  "einmal-?(?:passwort|kennwort|code|pin)[a-z]*|(?:bestaetigungs|verifizierungs|verifikations|sicherheits|anmelde|login|zugangs|zugriffs|freigabe|freischalt|aktivierungs|authentifizierungs|authentisierungs|registrierungs|pruef|zahlen)-? ?(?:code|kode|pin|nummer|link)[a-z]*|[a-z0-9]*-?faktor-?(?:auth[a-z]*|code|anmeldung|bestaetigung)|2fa|mfa|otp|totp|one-?time[- ](?:pass[a-z]*|codes?|pin)|(?:verification|security|login|log-in|sign-?in|access|confirmation|authentication|auth|recovery|backup|wiederherstellungs)[- ]?codes?|passcode|(?:code|kode|pin)(?: lautet| ist| is)? ?: ?[a-z0-9-]{4,12}|(?:push|photo|chip|sms|m|i)?-?tan|magic link|sign-?in link|(?:dein|ihr|das|neues|dein neues|ihr neues|new|your|initial|start|master)[- ]?(?:passwort|kennwort|password)|(?:passwort|kennwort) (?:zurueck|vergessen|aendern|geaendert|lautet|ist)[a-z]*|(?:passwort|kennwort)s?-?aenderung|(?:reset|change|forgot) (?:your |my |the )?password|password (?:reset|change[d]?)|neue(?:n|r)? (?:anmeldung|login)|anmeldung (?:bei|in|von) (?:deinem|ihrem|einem)|new (?:sign-?in|login|device)|zugangsdaten|anmeldedaten|e-?mail-?adresse (?:bestaetigen|verifizieren)|(?:verify|confirm) your (?:e-?mail|account|identity)"
);
const CODE_WORD = /(?:^|[^a-z0-9-])(?:code|kode|pin|passwort|kennwort|password|kennzahl)(?![a-z0-9])/g;
const LOGIN_WORD = /an(?:zu)?meld|ein(?:zu)?logg|log ?-?in(?![a-z])|sign ?-?in(?![a-z])|verifi|bestaetig|confirm/g;
const DIGITS = /(?:^|[^\d.,/:-])\d(?:[ -]?\d){3,7}(?![\d/:]|[.,]\d)/;
const MIXED = /(?:^|[^a-z0-9])(?=[a-z-]{0,9}\d)(?=[\d-]{0,9}[a-z])[a-z0-9]{2,5}-?[a-z0-9]{2,6}(?![a-z0-9])/;
/** Sechs Ziffern für sich allein. Hinter „Bestellnummer“ sind sie kein Code. */
const SIX = /(?:^|[^\d.,/:-])(?<!(?:bestell|auftrag|rechnung|kunden|sendung|artikel|vorgang|ticket|order|invoice|buchung)[a-z -]{0,12}[^a-z0-9]{0,3})\d{3}[ -]?\d{3}(?![\d/:-]|[.,]\d)/;

/** Steht in der Nähe eines solchen Wortes etwas, das ein Code sein kann? */
function near(text: string, words: RegExp, shape: RegExp, before: number, after: number): boolean {
  let tries = 0;
  for (const match of text.matchAll(words)) {
    if (shape.test(text.slice(Math.max(0, match.index - before), match.index + match[0].length + after))) return true;
    if ((tries += 1) >= 400) return true;
  }
  return false;
}

/** Eine gültige IBAN, mit oder ohne Lücken. */
function hasIban(text: string): boolean {
  for (const [, found] of text.matchAll(/(?:^|[^a-z0-9])([a-z]{2}\d{2}(?:[ -]?[a-z0-9]){11,30})/g)) {
    const value = found.replace(/[ -]/g, "");
    if (/^de\d{20}/.test(value)) return true;
    // Dahinter kann Text stehen, deshalb jede mögliche Länge.
    for (let length = 15; length <= Math.min(34, value.length); length += 1) {
      const turned = value.slice(4, length) + value.slice(0, 4);
      let rest = 0;
      for (const sign of turned) rest = Number(`${rest}${parseInt(sign, 36)}`) % 97;
      if (rest === 1 && /\d{6}/.test(value)) return true;
    }
  }
  return false;
}

function hasCardNumber(text: string): boolean {
  for (const [, found] of text.matchAll(/(?:^|[^\d])([3-6](?:[ -]?\d){13,15})(?!\d)/g)) {
    const digits = [...found.replace(/\D/g, "")].reverse().map(Number);
    const sum = digits.reduce((total, digit, index) => total + (index % 2 ? (digit * 2 > 9 ? digit * 2 - 9 : digit * 2) : digit), 0);
    if (sum % 10 === 0) return true;
  }
  return false;
}

// --- Prüfen ------------------------------------------------------------------

const hostOf = (address: string) => address.slice(address.lastIndexOf("@") + 1);

function bySender(address: string): ShieldKind | null {
  const host = hostOf(address);
  if (STATE_HOSTS.test(host) || ((STATE_PARTS.test(address) || STATE_WORDS.test(address)) && !NOT_STATE.test(address))) return "behoerde";
  if (HEALTH_PARTS.test(host) || HEALTH_WORDS.test(address)) return "gesundheit";
  if (BANK_PARTS.test(host) || BANK_WORDS.test(address)) return "bank";
  if (SCHOOL_PARTS.test(host) || SCHOOL_WORDS.test(address)) return "schule";
  if (WORK_PARTS.test(address) || WORK_WORDS.test(address)) return "arbeit";
  return null;
}

function byName(name: string): ShieldKind | null {
  const joined = name.replace(/[^a-z0-9]+/g, "-");
  if (/^-?ing-?$/.test(joined) || BANK_WORDS.test(joined)) return "bank";
  if (HEALTH_WORDS.test(joined)) return "gesundheit";
  if (STATE_WORDS.test(joined)) return "behoerde";
  const clear = NAME_PARTS.find(([, names]) => names.test(joined))?.[0];
  if (clear) return clear;
  if (SCHOOL_WORDS.test(joined)) return "schule";
  if (WORK_WORDS.test(joined)) return "arbeit";
  return byText(name);
}

function byText(text: string): ShieldKind | null {
  if (CODE_TEXT.test(text) || near(text, CODE_WORD, DIGITS, 80, 80) || near(text, CODE_WORD, MIXED, 30, 40) || near(text, LOGIN_WORD, SIX, 90, 90)) return "code";
  if (HEALTH_TEXT.test(text)) return "gesundheit";
  if (STATE_TEXT.test(text)) return "behoerde";
  if (BANK_TEXT.test(text) || hasIban(text) || hasCardNumber(text)) return "bank";
  if (SCHOOL_TEXT.test(text)) return "schule";
  if (WORK_TEXT.test(text)) return "arbeit";
  if (FAMILY_TEXT.test(text)) return "familie";
  return null;
}

/**
 * Was allein in der Mail steht. Davon hebt nichts etwas auf, auch kein „Nein“ des
 * Nutzers, deshalb darf Damon es sich merken. `null`: nichts gefunden.
 */
export function contentShield(mail: Checkable): Shield | null {
  const address = mail.from.address.trim().toLowerCase();
  const replyTo = mail.replyTo?.trim().toLowerCase() ?? "";
  const senders = [address, replyTo].filter(Boolean).map(fold);
  // Der Name ist frei wählbar. Er kann eine Mail schützen, aber nie entlasten.
  const name = fold(mail.from.name);
  const subject = fold(mail.subject);
  const text = fold(mail.text);
  const files = (mail.attachments ?? []).map((file) => fold(file).replace(/[_.\-–]+/g, " "));

  const inCode = byText(`${subject}\n${text}`);
  if (inCode === "code") return shield("code");
  for (const sender of senders) {
    const kind = bySender(sender);
    if (kind) return shield(kind);
  }
  const named = byName(name);
  if (named) return shield(named);
  if (inCode) return shield(inCode);
  for (const file of files) {
    const kind = byText(file);
    if (kind) return shield(kind);
  }
  for (const host of mail.hosts ?? []) {
    const folded = fold(host);
    if (STATE_HOSTS.test(folded) || /sparkasse|volksbank|finanzamt|elster\.de|doctolib|krankenkasse/.test(folded)) return shield(bySender(folded) ?? "unklar");
    if (SCHOOL_WORDS.test(folded)) return shield("schule");
    // Berufsnetzwerke verlinkt jede zweite Fusszeile, die zählen hier nicht.
    if (/personio|softgarden|dienstplan|schichtplan/.test(folded)) return shield("arbeit");
  }
  // Ohne Absender oder mit fehlenden Teilen gibt es nichts, worauf man sich verlassen könnte.
  if (!address || mail.complete === false || (text.match(/\ufffd/g)?.length ?? 0) > 3) return shield("unklar");
  return null;
}

// --- Was der Nutzer gesagt hat -----------------------------------------------

/** Bei diesen Anbietern hat jeder ein Postfach, also auch die Familie. Die Endung ist egal, lieber einmal zu viel gefragt. */
const PRIVATE_NAMES = new Set(
  ("web gmx gmail googlemail outlook hotmail live msn yahoo ymail rocketmail aol icloud proton protonmail tuta tutanota posteo mailbox fastmail zoho hey mail email firemail epost freenet " +
    "t-online magenta arcor vodafone vodafonemail kabelmail unitybox alice alice-dsl o2mail o2online online onlinehome netcologne ewetel osnanet versanet m-online mnet-online nord-com swbmail htp-tel wtnet kielnet directbox lycos genion ish " +
    "bluewin hispeed sunrise aon chello utanet liwest orange free laposte wanadoo sfr libero virgilio tiscali wp o2 onet interia op seznam telenet ziggo planet home comcast verizon att sbcglobal yandex ukr abv qq").split(" ")
);
/** `privat.example` gibt es nicht. Damit lässt sich die Frage im Probepostfach ausprobieren. */
const PRIVATE_HOSTS = new Set(["me.com", "mac.com", "pm.me", "a1.net", "inbox.ru", "list.ru", "bk.ru", "privat.example"]);

/** Wohnt dort jeder? Dann sagt der Teil hinter dem „@“ nichts darüber, wer schreibt. */
export function isPrivate(address: string): boolean {
  const host = hostOf(address.trim().toLowerCase());
  return PRIVATE_HOSTS.has(host) || (/^[^.]+\.(?:com?\.)?[a-z]{2,4}$/.test(host) && PRIVATE_NAMES.has(host.slice(0, host.indexOf("."))));
}

const tidy = (addresses: readonly (string | null | undefined)[]) => addresses.flatMap((address) => address?.trim().toLowerCase() || []);

/** Steht eine der Adressen auf seiner Liste, und als was? */
export function ownKind(addresses: readonly string[], { entries }: House): OwnKind | null {
  for (const address of addresses) {
    const host = hostOf(address);
    const found = entries.find(({ sender }) => (sender.startsWith("@") ? host === sender.slice(1) || host.endsWith(`.${sender.slice(1)}`) : sender === address));
    if (found) return found.kind;
  }
  return null;
}

/** „Müller“, „Mueller“ und „Muller“ sind derselbe Name. */
const plainName = (text: string) => fold(text).replace(/([aou])e/g, "$1");
const PARTICLES = new Set(["von", "van", "vom", "der", "den", "de", "di", "da", "dos", "du", "la", "le", "zu", "zum", "zur", "und", "el", "al", "ten", "ter", "familie"]);
const nameParts = (text: string) => plainName(text).split(/[^\p{L}]+/u).filter((entry) => entry.length > 1 && !PARTICLES.has(entry));

/** Taugt das als Familienname? „von“ allein fände nichts. */
export const isFamilyName = (text: string): boolean => text.length <= 60 && /^[\p{L}\p{M}][\p{L}\p{M}’' -]+$/u.test(text) && nameParts(text).length > 0;

/** Trägt jemand einen der Familiennamen, im Namen oder in der Adresse? */
function bearsName({ name, address }: Checkable["from"], { names }: House): boolean {
  if (names.length === 0) return false;
  const given = new Set([...nameParts(name), ...nameParts(address)]);
  const joined = plainName(address);
  return names.flatMap(nameParts).some((family) => given.has(family) || (family.length >= 4 && joined.includes(family)));
}

/** Nur eine Vermutung: eine private Adresse, zu der er noch nichts gesagt hat. */
function guess(addresses: readonly string[], { strangers, me }: House): Shield | null {
  const unknown = addresses.find((address) => isPrivate(address) && !strangers.includes(address) && !me.includes(address));
  return unknown ? { kind: "familie", reason: "Das könnte Familie sein.", ask: unknown } : null;
}

const ADDRESSES = /[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){1,6}/g;
/** So beginnt oder endet die Zeile, die in einer Weiterleitung oder im Verlauf sagt, wer es geschrieben hat. */
const AUTHOR = /^[> *]{0,20}(?:von|from|absender|antwort an|reply-to)[ *]{0,4}:|schrieb|wrote/;

const HEADER = /^[> *]{0,20}[a-zäöü-]{2,14}[ *]{0,4}:/;

/** Wer sonst noch in der Mail schreibt: in einer Weiterleitung oder im alten Verlauf. */
function authorsIn(text: string): Checkable["from"][] {
  const lines = text.split("\n");
  return lines.flatMap((line, index) => {
    if (!AUTHOR.test(line)) return [];
    // Lange Zeilen brechen um, dann steht die Adresse erst in der nächsten.
    const next = lines[index + 1] ?? "";
    const whole = `${line.slice(0, 400)} ${HEADER.test(next) ? "" : next.slice(0, 200)}`;
    let from = 0;
    return [...whole.matchAll(ADDRESSES)].map((match) => {
      const name = whole.slice(from, match.index);
      from = match.index + match[0].length;
      return { name, address: match[0] };
    });
  });
}

/**
 * Darf diese Mail zu Claude? `null` heisst: nichts gefunden, was dagegen spricht.
 * Zuerst zählt, was der Nutzer gesagt hat, dann der Inhalt, zuletzt die Vermutung.
 */
export function shieldOf(mail: Checkable, house: House = NOBODY): Shield | null {
  const senders = tidy([mail.from.address, mail.replyTo]);
  const own = ownKind(senders, house);
  if (own) return shield(own);
  const content = contentShield(mail);
  if (content) return content;

  // Auch was von dort weitergeleitet wurde oder dorthin verlinkt, bleibt im Haus.
  const text = `${mail.subject}\n${mail.text}`.toLowerCase();
  const near = ownKind([...new Set([...(text.match(ADDRESSES) ?? []), ...(mail.hosts ?? []).map((host) => (host.includes("@") ? host : `x@${host.split(":")[0]}`).toLowerCase())])], house);
  if (near) return shield(near);
  if (bearsName(mail.from, house)) return shield("familie");

  const authors = authorsIn(text).filter(({ address }) => !house.me.includes(address));
  if (authors.some((author) => bearsName(author, house))) return shield("familie");
  return guess(senders, house) ?? guess(authors.map(({ address }) => address), house);
}

/** Dasselbe ohne den Text, für die Übersicht. Der Inhalt zählt so, wie Damon ihn beim Holen erkannt hat. */
export function shieldOfSender({ from, replyTo }: Pick<Checkable, "from" | "replyTo">, found: ShieldKind | null, house: House): Shield | null {
  const senders = tidy([from.address, replyTo]);
  const own = ownKind(senders, house);
  if (own) return shield(own);
  if (found && found in SHIELD_REASONS) return shield(found);
  return bearsName(from, house) ? shield("familie") : guess(senders, house);
}
