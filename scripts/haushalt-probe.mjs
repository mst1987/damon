// Ein nachgestellter Haushaltshilfer, nur zum Ausprobieren am eigenen Rechner:  node scripts/haushalt-probe.mjs
// Er beantwortet `/api/damon/*` so, wie `src/lib/haushalt.ts` es erwartet, und vergisst beim Beenden alles.
// In die .env: HAUSHALT_URL=http://127.0.0.1:3212 und HAUSHALT_SECRET=probe
// Mit OHNE_ESSEN=1 kennt er den Essensplan nicht (404), so wie der Haushaltshilfer vor diesem Umbau.
import { createServer } from "node:http";
import { crc32, deflateSync } from "node:zlib";

const PORT = Number(process.env.PORT) || 3212;
const SECRET = process.env.HAUSHALT_SECRET || "probe";

const local = (offset = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
};
const task = (id, titel, offset, uhrzeit = null, wiederkehrend = true) => ({ id, titel, faellig: local(offset), uhrzeit, wiederkehrend, offen: true });
const tasks = [
  task("bad", "Bad putzen", -2),
  task("papier", "Papiertonne rausstellen", 0, "18:30"),
  task("lampe", "Lampe im Flur tauschen", 0, null, false),
  task("rest", "Restmüll rausstellen", 2, "18:30"),
  task("fenster", "Fenster putzen", 4),
];
const ware = (id, name, menge, kategorie, seit, imWagen = false) => ({ id, name, menge, kategorie, seit: local(seit), imWagen });
let wares = [
  ware("milch", "Milch", "2 l", "Kühlregal", -1),
  ware("joghurt", "Joghurt", null, "Kühlregal", -5),
  ware("tomaten", "Tomaten", "500 g", "Obst & Gemüse", 0),
  ware("bananen", "Bananen", null, "Obst & Gemüse", 0),
  ware("spaghetti", "Spaghetti", "2 Packungen", "Trocken & Vorrat", -3),
  ware("spueli", "Spülmittel", null, "Haushalt", 0),
  ware("brot", "Brot", null, "Sonstiges", 0, true),
];
let counter = 0;

const view = ({ id, titel, faellig, uhrzeit, wiederkehrend }) => ({ id, titel, faellig, uhrzeit, wiederkehrend, erinnert: false });
const shown = ({ id, name, menge, kategorie, seit }) => ({ id, name, menge, kategorie, seit });
const today = () => ({
  tag: local(),
  aufgaben: tasks.filter(({ offen, faellig }) => offen && faellig <= local()).map(view),
  erledigt: tasks.filter(({ offen }) => !offen).map(view),
  demnaechst: tasks.filter(({ offen, faellig }) => offen && faellig > local()).map(view),
  einkauf: wares.filter(({ imWagen }) => !imWagen).map(shown),
  imWagen: wares.filter(({ imWagen }) => imWagen).map(shown),
  essen: plan.has(local()) ? spoken(plan.get(local())) : null,
  essensplan: [...plan.values()].filter(({ tag }) => tag >= local() && tag < local(7)).sort(byDay).map((entry) => ({ tag: entry.tag, titel: spoken(entry) })),
});

// --- Essensplan, Rezepte und was nicht auf den Tisch kommt ---
let clock = Date.now();
const byDay = (a, b) => a.tag.localeCompare(b.tag);
const spoken = ({ titel, reste }) => (reste && !/^reste\b/i.test(titel) ? `Reste: ${titel}` : titel);
const meal = (tag, titel, gericht = null, more = {}) => ({ tag, titel, gericht, reste: false, doppelt: false, hinweis: null, ...more, stand: String((clock += 1000)) });
const zutat = (text) => { const [name, menge = null, vorrat] = text.split("|"); return { name, menge: menge || null, vorrat: vorrat === "v" }; };
const recipe = (id, titel, minuten, portionen, zutaten, schritte, bild = null) => ({ id, titel, minuten, portionen, zutaten: zutaten.map(zutat), schritte, bild });
const recipes = [
  recipe("lasagne", "Lasagne", 50, 4, ["Lasagneplatten|1 Packung", "Hackfleisch|400 g", "Gehackte Tomaten|2 Dosen", "Mozzarella|2", "Zwiebeln|1", "Milch|500 ml", "Butter|40 g|v", "Mehl|40 g|v"], ["Zwiebel und Hackfleisch anbraten, Tomaten dazugeben, 15 Minuten köcheln.", "Aus Butter, Mehl und Milch eine helle Soße rühren.", "Alles abwechselnd in eine Form schichten, Mozzarella darauf.", "Bei 180 Grad 30 Minuten backen."], "svg"),
  recipe("gemuesecurry", "Gemüsecurry", 30, 2, ["Paprika|2", "Brokkoli|1", "Kokosmilch|1 Dose", "Reis|150 g|v", "Currypulver||v"], ["Reis kochen.", "Gemüse klein schneiden und 5 Minuten anbraten.", "Currypulver und Kokosmilch dazu, 10 Minuten köcheln."]),
  recipe("kuerbissuppe", "Kürbissuppe", 35, 4, ["Hokkaidokürbis|1", "Zwiebeln|1", "Sahne|1 Becher", "Gemüsebrühe|1 l|v"], ["Kürbis und Zwiebel würfeln und anbraten.", "Mit Brühe 20 Minuten kochen.", "Pürieren und die Sahne unterrühren."], "png"),
  recipe("pizza", "Pizza vom Blech", 75, 4, ["Mehl|500 g|v", "Hefe|1 Packung", "Gehackte Tomaten|1 Dose", "Mozzarella|2", "Paprika|1"], ["Teig kneten und 40 Minuten gehen lassen.", "Auf dem Blech ausrollen und belegen.", "Bei 220 Grad 20 Minuten backen."]),
];
let plan = new Map([meal(local(-9), "Kartoffelsuppe"), meal(local(-5), "Spaghetti Bolognese"), meal(local(-3), "Pfannkuchen"), meal(local(-1), "Gemüselasagne"), meal(local(1), "Gemüsecurry", "gemuesecurry"), meal(local(3), "Pizza vom Blech", "pizza", { hinweis: "Teig früh ansetzen" })].map((entry) => [entry.tag, entry]));
let avoided = [{ name: "Shakshuka", weglassbar: true }];
const plain = (text) => text.trim().toLowerCase().replace(/\s+/g, " ");
const dish = ({ bild, ...rest }) => ({ ...rest, bild: bild !== null });
const isText = (value, max) => typeof value === "string" && value.trim() !== "" && value.length <= max;
const isDay = (value) => typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value);

/** Ein Teller Suppe als PNG: Damons Seite lässt nur echte Fotos durch, das SVG daneben nicht. */
function soup(wide = 480, high = 320) {
  const rows = Buffer.alloc((wide * 3 + 1) * high);
  for (let y = 0; y < high; y += 1) for (let x = 0; x < wide; x += 1) {
    const far = Math.hypot((x - wide / 2) / 1.12, y - high / 2), [r, g, b] = far < 92 ? [232, 139 - far * 0.2, 46] : far < 128 ? [246, 241, 230] : [120 + ((y >> 4) % 2) * 6, 84, 54];
    rows.set([r, g, b], y * (wide * 3 + 1) + 1 + x * 3);
  }
  const part = (name, data) => { const body = Buffer.concat([Buffer.from(name), data]), size = Buffer.alloc(4), sum = Buffer.alloc(4); size.writeUInt32BE(data.length); sum.writeUInt32BE(crc32(body)); return Buffer.concat([size, body, sum]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(wide, 0); head.writeUInt32BE(high, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part("IHDR", head), part("IDAT", deflateSync(rows)), part("IEND", Buffer.alloc(0))]);
}

/** Antwortet mit Status und Inhalt, oder `null`, wenn es nicht ums Essen geht. */
function food(method, [area, id, step], body, query) {
  const bad = (fehler = "Ungültige Angaben") => [400, { fehler }], free = (tag) => plan.get(tag) ?? { tag, titel: null, gericht: null, reste: false, doppelt: false, hinweis: null, stand: null };
  if (!["essen", "gerichte", "abneigungen"].includes(area)) return null;
  if (process.env.OHNE_ESSEN) return [404, {}];
  switch (`${method} ${area}${id ? "/:id" : ""}${step ? `/${step}` : ""}`) {
    case "GET essen": {
      const von = query.get("von"), bis = query.get("bis");
      if (!isDay(von) || !isDay(bis) || bis < von || Date.parse(bis) - Date.parse(von) > 120 * 86_400_000) return bad();
      return [200, { von, bis, personen: 2, tage: [...plan.values()].filter(({ tag }) => tag >= von && tag <= bis).sort(byDay) }];
    }
    case "PUT essen": {
      const days = Array.isArray(body.tage) ? body.tage : [];
      if (days.length < 1 || days.length > 14 || new Set(days.map(({ tag }) => tag)).size !== days.length) return bad();
      if (days.some(({ tag, titel, stand, hinweis }) => !isDay(tag) || tag < local() || !(titel === null || isText(titel, 160)) || stand === undefined || (hinweis && hinweis.length > 200))) return bad();
      const wanted = ({ tag, titel, gericht = null, reste = false, doppelt = false, hinweis = null }) => (titel === null ? free("") : { tag, titel, gericht: recipes.some((one) => one.id === gericht) ? gericht : null, reste, doppelt, hinweis });
      const done = (day) => { const now = free(day.tag), next = wanted(day); return ["titel", "gericht", "reste", "doppelt", "hinweis"].every((key) => now[key] === next[key]); };
      if (days.some((day) => !done(day) && free(day.tag).stand !== day.stand)) return [409, { fehler: "Der Plan hat sich inzwischen geändert.", tage: days.map(({ tag }) => free(tag)) }];
      for (const day of days) { if (done(day)) continue; const { tag, titel, gericht, reste, doppelt, hinweis } = wanted(day); if (titel === null) plan.delete(day.tag); else plan.set(tag, meal(tag, titel, gericht, { reste, doppelt, hinweis })); }
      return [200, { tage: days.map(({ tag }) => free(tag)) }];
    }
    case "GET gerichte":
      return [200, { gerichte: [...recipes].sort((a, b) => a.titel.localeCompare(b.titel, "de")).map(dish) }];
    case "POST gerichte": {
      if (!isText(body.titel, 120) || !Array.isArray(body.zutaten) || body.zutaten.length > 40 || !Array.isArray(body.schritte) || body.schritte.length > 20) return bad();
      const there = recipes.find((one) => plain(one.titel) === plain(body.titel));
      if (there) return [200, dish(there)];
      const made = { id: `rezept${(counter += 1)}`, titel: body.titel.trim(), minuten: body.minuten ?? null, portionen: body.portionen ?? null, zutaten: body.zutaten.map(({ name, menge = null }) => ({ name, menge, vorrat: /^(salz|pfeffer|öl|olivenöl|mehl|zucker|butter|.*brühe|.*pulver)$/i.test(name) })), schritte: body.schritte, bild: null };
      recipes.push(made);
      return [201, dish(made)];
    }
    case "PATCH gerichte/:id": {
      const one = recipes.find((entry) => entry.id === id);
      if (!one) return [404, { fehler: "Dieses Rezept gibt es nicht mehr." }];
      if (!isText(body.name, 100) || !["zutat-dazu", "zutat-weg"].includes(body.aktion)) return bad();
      const has = one.zutaten.some(({ name }) => plain(name) === plain(body.name));
      if (body.aktion === "zutat-weg") one.zutaten = one.zutaten.filter(({ name }) => plain(name) !== plain(body.name));
      else if (!has) one.zutaten.push({ name: body.name.trim(), menge: body.menge ?? null, vorrat: false });
      return [200, dish(one)];
    }
    case "GET gerichte/:id/bild": {
      const kind = recipes.find((entry) => entry.id === id)?.bild;
      return kind === "png" ? [200, soup(), "image/png"] : kind === "svg" ? [200, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), "image/svg+xml"] : [404, {}];
    }
    case "GET abneigungen":
      return [200, { abneigungen: avoided }];
    case "PATCH abneigungen": {
      const more = body.dazu ?? [], less = body.weg ?? [];
      if ((!body.dazu && !body.weg) || more.some(({ name }) => !isText(name, 60)) || less.some((name) => !isText(name, 60))) return bad();
      const next = avoided.filter(({ name }) => !less.some((one) => plain(one) === plain(name)));
      for (const { name, weglassbar = true } of more) { const old = next.find((one) => plain(one.name) === plain(name)); if (old) old.weglassbar = weglassbar; else next.push({ name: name.trim(), weglassbar }); }
      if (next.length > 100) return bad("Die Liste ist voll.");
      avoided = next;
      return [200, { abneigungen: avoided }];
    }
    default:
      return [404, {}];
  }
}

/** Ein Weg wie „PATCH aufgaben/:id“. Rückgabe `null` heisst: gibt es nicht. */
function answer(method, [area, id, step], body) {
  const found = tasks.find((entry) => entry.id === id), thing = wares.find((entry) => entry.id === id);
  switch (`${method} ${area}${id ? "/:id" : ""}${step ? `/${step}` : ""}`) {
    case "GET heute":
      return today();
    case "GET verlauf":
      return { erledigt: [-3, -7, -10, -14].map((offset) => ({ tag: local(offset), titel: "Müll rausbringen" })) };
    case "POST aufgaben/:id/erledigt":
      return found ? ((found.offen = false), {}) : null;
    case "PATCH aufgaben/:id": {
      if (!found) return null;
      const vorher = `${found.faellig}T11:00:00.000Z`;
      if (body.aktion === "oeffnen") found.offen = true;
      if (body.aktion === "morgen") found.faellig = local(1);
      if (body.aktion === "auslassen") found.faellig = local(found.wiederkehrend ? 7 : 3650);
      if (body.aktion === "zurueck") found.faellig = String(body.faellig).slice(0, 10);
      return { vorher };
    }
    case "POST einkauf": {
      const known = (name) => wares.some((entry) => !entry.imWagen && entry.name.toLowerCase() === name.toLowerCase());
      const wanted = Array.isArray(body.artikel) ? body.artikel : [];
      const fresh = wanted.filter(({ name }) => !known(name)), there = wanted.filter(({ name }) => known(name));
      wares.push(...fresh.map(({ name, menge }) => ware(`neu${(counter += 1)}`, name, menge ?? null, "Sonstiges", 0)));
      return { hinzugefuegt: fresh.map(({ name }) => name), schonDa: there.map(({ name }) => name) };
    }
    case "PATCH einkauf/:id":
      return thing ? ((thing.imWagen = body.imWagen === true), shown(thing)) : null;
    case "DELETE einkauf/:id":
      return thing ? ((wares = wares.filter((entry) => entry !== thing)), {}) : null;
    case "DELETE einkauf":
      wares = wares.filter(({ imWagen }) => !imWagen);
      return {};
    default:
      return null;
  }
}

createServer(async (request, response) => {
  const send = (status, value) => response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(value));
  if (request.headers.authorization !== `Bearer ${SECRET}`) return send(401, {});
  let text = "";
  for await (const piece of request) text += piece;
  const { pathname, searchParams } = new URL(request.url, "http://probe"), path = pathname.replace(/^\/api\/damon\//, "").split("/").map(decodeURIComponent);
  try {
    const meals = food(request.method, path, text ? JSON.parse(text) : {}, searchParams);
    if (meals) {
      const [status, content, type] = meals;
      console.log(request.method, path.join("/"), status);
      return type ? response.writeHead(status, { "Content-Type": type, "Cache-Control": "private" }).end(content) : send(status, content);
    }
    const value = answer(request.method, path, text ? JSON.parse(text) : {});
    console.log(request.method, path.join("/"), value ? 200 : 404);
    send(value ? 200 : 404, value ?? {});
  } catch {
    send(400, {});
  }
}).listen(PORT, "127.0.0.1", () => console.log(`Haushalt zur Probe auf http://127.0.0.1:${PORT}`));
