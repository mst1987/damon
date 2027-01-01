// Ein nachgestellter Haushaltshilfer, nur zum Ausprobieren am eigenen Rechner:  node scripts/haushalt-probe.mjs
// Er beantwortet `/api/damon/*` so, wie `src/lib/haushalt.ts` es erwartet, und vergisst beim Beenden alles.
// In die .env: HAUSHALT_URL=http://127.0.0.1:3212 und HAUSHALT_SECRET=probe
import { createServer } from "node:http";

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
  essen: "Lasagne",
  essensplan: [{ tag: local(), titel: "Lasagne" }, { tag: local(1), titel: "Curry" }],
});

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
  const path = new URL(request.url, "http://probe").pathname.replace(/^\/api\/damon\//, "").split("/").map(decodeURIComponent);
  try {
    const value = answer(request.method, path, text ? JSON.parse(text) : {});
    console.log(request.method, path.join("/"), value ? 200 : 404);
    send(value ? 200 : 404, value ?? {});
  } catch {
    send(400, {});
  }
}).listen(PORT, "127.0.0.1", () => console.log(`Haushalt zur Probe auf http://127.0.0.1:${PORT}`));
