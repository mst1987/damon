# Damon

Persönlicher Tagesplaner für eine Person. Überblick und Start: `README.md`.

## Stack

Next.js 15 (App Router, Server Actions), TypeScript, das SQLite von Node (`node:sqlite`), schlichtes
CSS in `src/app/stil/`. Bewusst kein ORM und kein Tailwind: Der Server ist klein.

## Aufbau

**Regeln (rein, getestet):** `zeit.ts`, `plan.ts`, `erinnerung.ts`, `eingabe.ts`, `haushalt-daten.ts`, `zeitung-regeln.ts` (Rubriken, Titelseite), `fussball-regeln.ts` (Spieltag, Tabelle, Tore),
`verstehen.ts` („morgen um 11 Arzt“), `artikel.ts` („6 Eier, Milch“), `gewohnheit.ts`, `vorschlag.ts`,
`karte.ts`, `ware.ts` (welches Bild, und in welchem Fach: ohne Angabe entscheidet der Name), `zurueck.ts`, `antwort.ts`, `buehne.ts`, `symbol.ts`, `kalender.ts` (Feiertage in NRW,
Ladenschluss), `wetter-regeln.ts`, `tipps.ts`, `raeume.ts`, `bereich.ts` (Arbeit, Zuhause oder Hobby), `zettel.ts` (was in welchem Zimmer liegt) – alle in `src/lib/`.

**Was oben steht:** `dueNow` (`plan.ts`) entscheidet, ob etwas ansteht. Nur dann steht eine Aufgabe auf der
Bühne, auf der Heute-Karte und unter `jetzt` in der Claude-App. Sonst spricht Damon: `linesFor` (`tipps.ts`)
stellt Tipps, Nachfragen, Vorschläge und Ideen in ihre Reihenfolge. Haushaltsaufgaben drängen sich nicht vor.

**Mit Datenbank oder Netz:** `db.ts` (Schema, Migrationen), `aufgaben.ts`, `alltag.ts`, `haushalt.ts`
(die Schnittstelle `/api/damon/*` des Haushaltshilfers), `push.ts`, `wecker.ts` (die innere Uhr, einmal
je Minute, gestartet in `src/instrumentation.ts`), `wetter.ts` (Open-Meteo, zwischengespeichert),
`nachrichten.ts` (die Meldungen: kurz für die Couch, `loadPaper` für die ganze Zeitung mit Rubriken; zwischengespeichert, Texte unverändert),
`fussball.ts` (Bundesliga von OpenLigaDB, höchstens einmal je Minute und nur während gespielt wird), `zeitung-wahl.ts` (Lieblingsrubriken und Verein, in `setting`),
`claude.ts` (der Zugang zum Modell), `heute.ts` (der Stand des Tages für alle).

- `src/lib/handeln.ts`: **jede Handlung genau einmal.** Knöpfe (`src/aktionen.ts`), Hinweise
  (`api/hinweis`), Gespräch und Claude-App rufen dieselben Funktionen auf. Jede antwortet mit einem
  `Outcome`: ein Satz für die Meldung und, wenn es geht, der Weg zurück (`Undo`).
- **Die Startseite ist Damons Wohnung** (`src/app/page.tsx`), ohne Leiste; der Tag als Liste steht unter `/liste`.
  Zwischen App und Zeichnung (`src/wohnung/`) liegt ein Vertrag, `src/wohnung/vertrag.ts`, und keine Seite kennt
  die andere: `lib/wohnung.ts` macht aus `loadToday()` den Stand (Zettel, Wochentafel, Damons Sätze samt
  Antworten), `lib/auftrag.ts` prüft jeden Aufruf und gibt ihn an `handeln.ts` weiter, `components/wohnung.tsx`
  lädt die Zeichnung und verbindet beides. Meldungen gibt es dort keine, Damon sagt selbst, was war. „remove“
  antwortet erst mit einer Rückfrage, gelöscht wird mit ihrem „Ja“ (`sure`).
- `src/lib/gespraech.ts`: das Gespräch mit Claude samt Werkzeugen; `ideen.ts`: die Ideen am Morgen.
  Tests rufen Claude **nie** auf (`ask` wird hineingegeben).
- `src/lib/mcp.ts` + `src/app/mcp`: Damon für die Claude-App. `zugang.ts`: OAuth dafür. Hereingelassen
  werden nur Rückwege zu Claude. Die Feldnamen von `heute` benutzt auch das Widget, nicht umbenennen;
  seine Zeilen verweisen auf `/?aufgabe=<id>`, Hinweise auch: Der Zettel liegt dann in der Wohnung vorn.
  `/?zimmer=kueche|heute|arbeit|projekte|post|gaming` öffnet ein Zimmer.
- **Der Essensplan: ein Gericht am Tag, geplant wird mit Bildern der Gerichte.** Rein und auch im Browser: `gerichte.ts` (die Rezepte, Mengen für zwei), `essen.ts` (was wann geht, Reste, für zwei Tage
  kochen, Vorschläge), `essen-geschmack.ts` (was ihr nicht esst), `essen-verstehen.ts` („Morgen Lasagne“), `essen-antworten.ts` (seine Sätze; `mealOn` sagt, was es an einem Tag gibt), `gerichtbild.ts` (welches Bild; passt keines sicher,
  bleibt der Teller leer). Auf dem Server: `essen-laden.ts`, `essen-ablage.ts`, `essen-handeln.ts`, `essen-auftrag.ts`, `/api/essen`. **Plan, Rezepte und Abneigungen gehören dem Haushalt.** Solange er `essen` noch nicht kennt (404), hält Damon sie vor und
  übergibt sie einmal. Nach einem Grund fragt er nie weiter als „Gericht oder Zutat“. Zutaten stehen nur im Rezept, auf die Liste setzt er sie erst nach einem Ja.
- `deploy.sh`: Einrichten und Aktualisieren auf dem Server.
- Zum Ausprobieren ohne echten Haushalt: `scripts/haushalt-probe.mjs` spielt den Haushaltshilfer,
  `scripts/probe-daten.mjs` füllt eine Testdatenbank. Den echten Haushaltshilfer dafür nie benutzen.

**Oberfläche** (`src/components/`): `tun.tsx` (`Act`, der Knopf für jede Handlung) und `laeuft.ts`
(`perform`: ausführen, melden, jubeln) sind der einzige Weg, etwas auszulösen. `blatt.tsx` ist das
Blatt von unten, `tagesliste.tsx` der Tag als Kalender, `einkauf.tsx` der Einkauf. Zwei Zeichen tragen
die Listen, überall gleich: Das Bild (`zeichen.tsx`) sagt, **was** etwas ist, das Kalenderblatt links
(`kalenderblatt.tsx`) **von wann**. Aus dem Haushalt kommt, was ein kleines Haus trägt. Kulisse ohne
Auskunft gehört nicht in die Listen: Dach, Schornstein und Regalbretter gab es und sind wieder draußen. `sprechblase.tsx` ist Damons große Blase, `vorschlaege.tsx` ihr Inhalt, `reden.ts`
verbindet sie mit der Figur.

## Zeichenstil

Alles Gezeichnete sieht aus wie ein Anime-Bild: **Tuschekontur (`INK`), eine Grundfarbe, ein harter
Schatten, ein Glanzlicht, keine Verläufe.** Der Hintergrund (`szene.tsx`) ist gemalt und hat keine Tusche.
Er steht in Ebenen (`--tiefe`), die sich beim Neigen und Scrollen gegeneinander verschieben.

Damon gibt es zweimal, und beide müssen zusammenpassen:

- **Der Körper** (`src/figur3d/`, eigenes kleines WebGL2 ohne Bibliothek, erst bei Bedarf geladen):
  `koerper.ts` baut die Teile, `haltung.ts` sagt, wie er zu Stimmung und Nummer stehen **will**, `bewegung.ts`
  bringt ihn dorthin, `zeichnen.ts` malt mit harter Schattenkante und Tusche, `gesicht.ts` zeichnet den Schirm,
  `leben.ts` hält alles am Laufen: **eine** Leinwand für die ganze App, sie wandert von Seite zu Seite. Maße sind
  die der Zeichnung, der Boden ist y = 0. Alles ausser `zeichnen.ts` und `leben.ts` ist rein und getestet.
- **Er bewegt sich wie ein Körper, nicht wie ein Drehteller** (`bewegung.ts`): Erst die Augen, dann der Kopf,
  dann Schultern und Becken. Ein Fuss, der steht, rutscht nie; es hebt immer nur einer ab, und der Körper kommt
  nur so weit, wie die Füsse mitgehen. Sprünge folgen der Schwerkraft (`leapAt`): in die Knie, abheben, abfedern.
  Wer eine Nummer schreibt, gibt deshalb nur Ziele an (`yaw`, `z`, Hände) und keine Schritte. Die Tests prüfen
  das, auch dass keine Hand im Kopf steckt und kein Bein zu kurz ist.
- **Die Zeichnung** (`damon.tsx`, `figur.css`, `nummern.css`): das Bild bis zum Laden, ohne WebGL und bei
  „weniger Bewegung“. Ausrufezeichen, Noten und Strahlen kommen immer von hier. Die Klasse aussen nennt die
  Stimmung, `figur.css` stellt die Gelenke. **Haltung aussen, Bewegung innen (`.takt`)**: Chrome vergisst bei
  SVG die Haltung, solange am selben Element eine `transform`-Bewegung läuft.
- `kopf.ts`: Umrisse und Farben von Damons Kopf für beide, Logo und App-Symbol. Wer sie ändert, ruft
  danach `node scripts/symbole.mjs` auf (zeichnet die Symbole und gibt ihnen im Manifest eine neue Adresse,
  sonst behält Chrome auf dem Startbildschirm das alte). Die Hörner sind klein und glatt, sitzen mit klarem Fuss oben auf
  dem Gehäuse, lehnen sich nach aussen und biegen sich zur Spitze wieder auf (am Körper: `horn()` in `koerper.ts`).
- **Augen und Hände bleiben immer dieselben.** Die Augen sind `>` und Cursor, zu gehen sie nur beim Blinzeln, Gähnen, Niesen
  und Schlafen; die Stimmung sagen Mund, Braue und Haltung. Die Hand ist eine einzige Form (`hand.ts`), nur die Finger
  beugen sich. Einen Zahn hat er nicht. Die Ärmel gehen aussen am Pulli entlang (`sleeveLine`), in die Bauchtasche kommt
  die Hand nur durch den Eingriff (`throughPocket`).
- **Was er mit den Händen tut** (sitzen, liegen, malen, giessen, tippen, lesen), steht in `taetigkeit.ts`: reine Haltungen,
  die sagen, wo Hände, Blick und Dinge sind. Die Wohnung ruft sie auf und stellt ihn so hin, dass das Ziel in Reichweite ist.
- Eine neue Nummer braucht ihren Namen und ihre Dauer in `nummern.ts`, ihre Haltung in `TRICKS`
  (`haltung.ts`), etwas Ähnliches in `nummern.css` und einen Platz in `IDLE` (`figur.tsx`).
- Wie das Licht der Tageszeit auf ihn fällt, steht an der Bühne: `--luft`, `--saum`, `--saumkraft`.
- `waren.ts`: die Waren, `aufgabenbilder.ts`: die Bilder der Aufgaben, `bilder.ts`: die neben den Tipps;
  Kontur und Schatten setzt `ware.tsx`. Ein neues Aufgabenbild braucht seine Wörter und seine Farbe in
  `lib/symbol.ts`.
- `icon.tsx`: der Zeichensatz der Oberfläche, feiner Strich, höchstens eine gefüllte Stelle.
- Farben stehen als `light-dark()` in `grund.css`. Bewegung geht in die Tiefe: Karten klappen, Münzen
  und die Sprechblase drehen sich (mit Schwung, und was sich wegdreht, wird dunkler), Blätter reissen nach vorn ab (`perspective`). Bewegt werden nur
  `transform` und `opacity`, dazu die Höhe einer Zeile, die geht; Langsames im Hintergrund läuft in
  Stufen (`steps`), das schont den Akku.
- Klassennamen gelten überall. `tag`, `heute`, `woche`, `tage`, `nacht` sind vergeben: Wie alt etwas ist,
  steht deshalb in `data-alter`.

### Die Wohnung (`src/wohnung/`)

Eine Leinwand, WebGL2 ohne Bibliothek, Bild für Bild. `wohnung.ts` führt alles zusammen; alles ausser `wohnung.ts`, `welt.ts`,
`rede.ts` und `marken.ts` (dort der untere Teil) ist rein oder malt nur auf Papier.

- **Der Raum:** gebaut in Damons Massen (er ist gut 200 hoch, 100 davon sind eine Einheit der Welt): `bauen.ts` ist das Werkzeug,
  `bauteile.ts` sind Möbelteile (Schrank mit Fronten, Platte, Tisch über Eck), `moebel-<zimmer>.ts` je ein Zimmer samt seinen festen Punkten (das Wohnzimmer ist `moebel-wohnen.ts`).
  `moebel.ts` führt sie zusammen und hat, was er in die Hand nimmt, und worum er herumgeht (`SOLID`). `welt.ts` zeichnet alles und kennt die Farben jeder Uhrzeit (`paletteAt`), `kamera.ts` die zwei Plätze: **im Raum** und **bei Damon**.
  Der dritte ist **von schräg oben** (`oben.ts`): Die Decke fällt weg, und Wände, die im Weg stehen, fahren herunter. Dafür ist die Hülle
  (`huelle.ts`) ein eigenes Netz, je Wand eines: Was an Wand oder Decke hängt, gehört zu ihr. Am PC steht das Bild dort oben still, auch wenn er herumläuft. Von dort oben liegen keine Zettel unten.
  Sitzt er mit dem Rücken zu uns am Schirm, gehen wir bei ihm zur Seite (`round` in `kamera.ts`).
- **Der Hausplan** (`HOUSE` in `lageplan.ts`) sind nur Daten: Zimmer als Rechtecke samt Etage, Öffnungen, Farben und Platz in der Leiste (`bar`). Wände, Fenster, Durchgänge, Boden, Licht, Wege und der Blick von oben
  folgen daraus. **Ein neues Zimmer:** ein Eintrag dort, ein `moebel-<zimmer>.ts`, das ein `Fitting` liefert (Möbel, `around`, `spots`, Dinge), und der Name in `lib/raeume.ts`. Eine zweite Etage ist eine Zahl
  (`storey`) und eine Treppe (`stairs`). Möbel rechnen in ihrem Zimmer, Wege und Damon in der Wohnung. Was zusammen steht, ist eine Gruppe (`GROUPS`) und rückt zusammen. `hausplan.test.ts` geht jeden Weg ab.
- **Nichts doppelt, nichts verdeckt:** Den Kalender gibt es einmal, an der Küchenwand; aus „Heute“ tippt man denselben an. Damon steht nie vor einer Tafel und ist an jedem Platz ganz im Bild, auch am Telefon
  (`dinge.test.ts`).
- Wechseln wir das Zimmer, läuft er nicht hinterher, er beamt (`beamen.ts`); bei „Weniger Bewegung“ ist er einfach da.
  Rot gehört ihm. Was man antippen kann, steht in `dinge.ts`, die Tafeln (Einkauf, Kalender, Woche, Schirm, Zeitung) in `tafeln.ts`.
- **Nichts flackert, und es läuft rund:** Der Raum wird nur neu gemalt, wenn sich etwas an ihm ändert; `guete.ts` sagt, wann und wie fein. Unterwegs malt eine
  leichte Fläche, im Stand eine scharfe, dazwischen wird einmal weich geblendet. Deshalb muss die Kamera am Ende **wirklich still** stehen (`trail`, `loose`
  in `kamera.ts`), und das Licht rückt in Stufen. Gemalt wird nur, was im Bild ist, und von oben nur die Seite, die uns ansieht (`sicht.ts`, `GAZES` in `oben.ts`); die Schatten am Boden stehen auf einer Karte je Zimmer.
  Über der laufenden Zeichnung nie CSS-Filter: Sie werden in jedem Bild neu gerechnet. Ränder malt `rimmed` (`bilder.ts`) fest hinein.
- **Damon darin:** `bewohner.ts` kennt seine Plätze (`SPOTS`), `wege.ts` den Weg um Möbel und Wände, `tagesablauf.ts` entscheidet,
  was er als Nächstes tut. Er bleibt **lange** bei einer Sache; das Bild auf der Staffelei (`gemaelde.ts`) wächst auch weiter,
  wenn die App zu ist (`merken.ts`). Ein neuer Platz braucht freien Weg; der Test geht alle ab.
- **Die Zeitung in seinen Händen** (`zeitung.ts`) hat einen festen Platz vor ihm und **steht still**: Die Hände kommen zu ihr, nicht umgekehrt. Nur das Blatt beim Umblättern,
  das Aufnehmen, Sinken und Weglegen bewegen sie.
- **Er spielt wirklich:** `spiele.ts` malt vier eigene Spiele, die tatsächlich ablaufen (keine fremden Namen oder Logos, kein Blut), `spielzimmer.ts` wählt aus und zählt,
  `zocken.ts` in `figur3d` setzt ihn dazu an Maus und Tasten oder den Controller, immer zum Schirm gewandt.
- **Der Hobbyraum** (im Code `gaming`): Im Regal (`moebel-hobby.ts`) hat jedes Hobby ein Fach, und darin steht nur, was es wirklich gibt. `hobby-regeln.ts` (rein) kennt Fächer, Wochen in Folge, die Frage nach Sport
  und die Idee der Woche aus `hobby-ideen.ts`, `hobby.ts` merkt sich alles in `setting`. Sport und Häufigkeit nimmt Damon nie an, er fragt. Spielt der Lieblingsverein (`spieltag.ts`), sitzt er mit Schal (`schal.ts`)
  vor dem Fernseher (`fernsehbild.ts`). Eine Spielminute gibt es nicht, nur den Stand mit Uhrzeit.
- **Die Zettel** liegen als HTML unten über der Leinwand (`components/zettel/`, `stil/zettel.css`, Klassen mit `zt-`), in jedem Zimmer in eigener Form, **schlicht und ohne langes Scrollen**: Küche Bonleiste (ein Bon je Abteilung, mehrspaltig; am Telefon ein Reiter je Abteilung) und darüber (`above` in `FORMS`) der Essensplan als Streifen, ein Feld je Tag (`essensstreifen.tsx`), Heute Tagesstreifen,
  Arbeit der Tagesplan (`arbeitstisch.ts`) und über „Aufgaben der Woche“ der Karteikasten, Hobby Aktionsleiste (das Zimmer heisst im Code `gaming`). Ein neues Zimmer trägt seine Form in `formen.tsx` ein und nimmt `Entry` aus `eintrag.tsx`; Verhalten und Aussehen sind getrennt, was beide voneinander wissen, steht in `pult.ts`; abhaken, roter Strich, Einzelheiten, „Zurücknehmen“,
  „Später“ und „noch 5“ bringt `ablage.tsx` mit. Klemmt ein Teil, läuft der Rest der Wohnung weiter (`Holds` in `haelt.tsx`). **Was in welchem Zimmer liegt, rechnet nur `lib/zettel.ts`**, und jede offene Aufgabe liegt in mindestens einem (Test).
  Passt nicht alles hin, wird **nicht geschoben**: Erst rücken die Zeilen zusammen, dann liegt ein Teil vorn und der Rest hinter Reitern (`Tabs` und `useLeaf` in `reiter.tsx`, gerechnet in `leavesOf` und `tabsOf`). Alle Teile sind gleich hoch (`mostRows`), damit die Reiter nicht unter dem Finger wegwandern.
  Text wird nicht gekürzt: `useWhole` (`bausteine.tsx`) macht einen Satz enger, bis er ganz dasteht, `softly` setzt Trennstellen in lange Wörter.
  Den Platz gibt die Wohnung (`ablage.ts`): Er verschwindet, sobald anderes wichtiger ist (Tafel, Blase mit Antworten, bei Damon, von oben, Zeitung, Laden). `gesten.ts` liest nur noch die Finger im Zimmer,
  `zettel/wischen.ts` die auf den Zetteln. Was man antippt, ist sofort zu sehen (`vorgriff.ts`), auch wenn der Server noch arbeitet.
- **Die Zeichen an den Dingen** (`marken.ts`, gezeichnet in `markenzeichen.ts`, Bewegung in `wohnung.css`): Was man antippen kann, trägt ein Bild von dem, was dann geschieht.
  **Mit Pfeil geht etwas für dich auf, ohne Pfeil tut Damon es selbst** oder es ist ein Schalter. Beim Eintreten zeigen sich alle kurz, danach stehen nur die mit Pfeil klein da.
  Ein neues Ding in `dinge.ts` braucht dort ein Zeichen (der Test sagt es); der Platz wird vom Ding aus gerechnet, nie als feste Stelle. Gesicht, Zettel, Blase und Antworten bleiben frei (`guarded` in `wohnung.ts`).
- **Was er sagt:** `worte.ts` die Sätze und Antworten, `rede.ts` die Sprechblase, `sinn.ts` Bild und Farbe jeder Antwort (nie aus dem Text, immer aus dem, was sie tut), `antwortzeichen.ts` die Zeichen dazu. Mit Knopf darin bleibt sie stehen, auch wenn er geht.
- **Die grosse Zeitung** liegt als echter Text über der Leinwand (`grosse-zeitung.ts`, `zeitung.css`): Man tippt auf die kleine, in seinen Händen oder auf dem Sofa, und sie kommt gerade nach vorn.
  Sie steht fest: Zur Seite bewegt sich nie die Zeitung, nur das Blatt (dafür gibt es einen Test). Die fliegenden Seiten sind Bilder, die `seitenbild.ts` vom echten Text abmalt.
  Offen steht sie als `?ort=zeitung` in der Adresse, die Zurück-Taste schliesst sie (`ruecktaste.ts`).
  Solange wir sie lesen, hat er keine (`lent` in `wohnung.ts`), und solange sie sich bewegt, steht das Zimmer still. `papierblatt.ts` biegt ein Blatt am Falz, `zeitungsseiten.ts` ordnet die Seiten,
  `zeitungsthema.ts` sucht zu einer Überschrift ein Bild (im Zweifel keines), `zeitungszeichen.ts` zeichnet es. Gelb heisst dort: gemerkt, oder läuft gerade.
- **Der Essensplan** (`essensplan.ts`, `essen.css` mit `we-`, Adresse `/?ort=essen`, ein Rezept darin `essen-tag`) gehört zur Küche: Die Tafel an der Wand und der Streifen über dem Einkauf zeigen heute und die Woche (`home.week`, gerechnet in `mealWeek`), von dort geht es zum Rezept, zu Vorschlägen und zu dem, was fehlt. Aufgeklappt liegt er als HTML auf der Arbeitsplatte, am PC nur über der unteren Hälfte: die Woche, das Rezept, der Kühlschrank und „Essen wir nicht“. `essensplan-stand.ts` ordnet die Ansichten,
  `essensplan-kamera.ts` stellt die Kamera dazu, `essensplan-tafel.ts` malt die Tafel über dem Regal. In den Laden führt die Einkaufstasche auf der Arbeitsplatte (`BAG`). Ob er offen ist, sagt `meals.isOpen`; Damon bleibt daneben stehen und spricht dort.
- **Die Post** (`/?zimmer=post`) liegt als HTML über dem Zimmer (`components/post-zimmer.tsx`, `post-zimmer.css` mit `pz-`, geladen erst beim ersten Eintreten): vorn der Ständer, dahinter ein Brief, die Aufgabe daraus oder die Antwort. `post-ablauf.ts` rechnet, was wo steht
  (rein). Zwischen Zeichnung und App liegt `wohnung/posttisch.ts`: Die Wohnung sagt, ob wir davor stehen und wo die Blase hinpasst (`--kopf`, `--schild`), die App sagt Zahl, Satz und ob ein Brief offen ist, sonst nichts. `post-kamera.ts` stellt die Kamera, `figur3d/sortieren.ts` seine Griffe.
  Die Namen der Fächer bleiben lesbar, Damon und seine Blase stehen nie davor (Test). Solange Post daliegt, bleibt er an den Fächern; ist alles weg, giesst er die Blumen.
  Auch der Ständer und die Ablage werden nicht geschoben: `deskPiles` und `awayPiles` (`post-ablauf.ts`) machen die Stösse, das Zimmer misst den Platz und legt den Rest hinter Reiter.
  Vom Inhalt der Post kommt nichts in `loadHome`, `heute.ts`, Damons Gespräch, Hinweise, Titel oder Adresse (`post.test.ts`). An Claude geht ein einzelner Brief nur nach einem Tipp, geschützte zeigen den Knopf nicht. Mailtext ist immer Text, nie HTML, ohne Bilder von aussen.
  Eine Aufgabe entsteht erst mit dem bestätigten Titel, bei geschützten Briefen ist er neutral vorbelegt. Zum Ausprobieren: `scripts/post-probe.mjs` (erfundene Briefe, verschickt nichts).
- **Die Projekte** (`/?zimmer=projekte`, offener Schirm `&ort=schirm`): ein großer Schirm, je Projekt ein Reiter (`components/projekte/`, `projekte.css`, `/api/projekte`). Zwischen Zeichnung und App liegt `wohnung/werktisch.ts`, `projekt-schirme.ts` malt die Schirme aus dem echten Stand, `werk-kamera.ts` stellt die Kamera.
  Die Regeln der Tickets stehen in `tickets-regeln.ts` (rein); ohne sein OK geht keines hinaus. `ticket-bote.ts` ist bisher nur nachgestellt und sagt das auch.
- **Das Arbeitszimmer** (`/?zimmer=arbeit`) führt durch den Tag: Blöcke an der Wand (`arbeitstafel.ts`), unten Band und Karte (`components/arbeit/`, `arbeit.css` mit `az-`). Zwischen Zeichnung und App liegt `wohnung/arbeitstisch.ts`: Die App sagt, was dran ist, die Wohnung stellt Damon hin und lässt ihn reden.
  Der Plan trägt auch ohne einen Tipp durch den Tag. Im Urlaub und nach Feierabend kommt nichts von Arbeit, ohne eingetragene Zeiten liegt der Karteikasten da. Die Zeiten stehen in `setting`, nie im Code.
  **Kein Importweg führt von Claude zur Arbeit**, auch kein reiner Typimport (`arbeit.test.ts`); deshalb liegen `Home` und `Mount` in `heim.ts` und nicht im Vertrag. Die Blase weicht der Wandtafel aus (`awayOf` in `rede.ts`).
- **Der Laden** (`laden.ts`, Adresse `/?ort=laden`) ist eine eigene Szene mit eigener Leinwand über der Wohnung: `laden-regeln.ts` ordnet die Halte, `laden-bau.ts` baut Regale und Wagen,
  `laden-bilder.ts` malt Waren und Schilder, `begleiter.ts` lässt Damon vorgehen, `wagen.ts` merkt sich Haken ohne Empfang und trägt sie nach. Was darunter liegt, ist so lange gesperrt (`inert`).
- Nie vor seinem Gesicht: Pinsel, Hände, Dinge, Sprechblase. Die Schrift oben richtet sich nach der Helligkeit der Decke.
- Im Entwicklungsmodus liegt alles unter `window.probe` (Uhrzeit stellen, Damon an einen Platz setzen, Zeit anhalten).

## Regeln

- **Arbeit geht nie an Claude.** Wozu etwas gehört, sagt `areaOf` (`bereich.ts`): gesagt vor vermutet, im Zweifel Zuhause, der Haushaltsplaner immer. Jeder Weg zu Claude (Gespräch, Ideen, `mcp.ts`)
  nimmt `loadForClaude` oder `withoutWork`; je ein Test hält das fest. Arbeitszeiten und Arbeitgeber stehen nie im Code, das Repo ist öffentlich.
- UI-Texte, Kommentare und Commits auf Deutsch mit echten Umlauten, Bezeichner auf Englisch.
- Damon spricht in der Ich-Form und duzt. Kurz, ohne Vorwurf.
- **Jede Seite und jede Server Action beginnt mit `requireLogin()`** (bei Aktionen über `act()`), ausser
  `login`/`logout`. Die Middleware ist nur Komfort. Eigene Routen prüfen mit `checkOwnRequest`.
- Tage und Uhrzeiten sind Text in Ortszeit (`"2027-01-07"`, `"14:30"`), nie `Date`.
- Schema-Änderungen ans Ende von `MIGRATIONS`, bestehende Einträge nie ändern.
- Was von aussen kommt, wird geprüft, bevor es in den Plan geht.
- Geld ausgeben, Nachrichten senden, Löschen: Damon fragt immer erst.
- Wer etwas verschwinden lässt, gibt `Act` `leaves` mit, sonst sieht man den Abgang nicht.
- Neue Logik bringt Tests mit. Vor dem Push: `npm test`, `npm run lint`, `npm run build`.
