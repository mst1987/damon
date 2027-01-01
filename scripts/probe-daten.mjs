// Füllt eine Testdatenbank mit einem glaubwürdigen Alltag:
//   DATEN_ORDNER=./daten/probe node --conditions=react-server scripts/probe-daten.mjs
// Überschreibt nichts: In dem Ordner darf noch keine Datenbank liegen. `--neu` legt sie vorher zur Seite.
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { join } from "node:path";

import { openDatabase } from "../src/lib/db.ts";
import { addDays, nowLocal, postponeTime, weekday } from "../src/lib/zeit.ts";

const folder = process.env.DATEN_ORDNER || /^DATEN_ORDNER=(.+)$/m.exec(existsSync(".env") ? readFileSync(".env", "utf8") : "")?.[1]?.trim();
if (!folder) throw new Error("Wohin? Bitte DATEN_ORDNER nennen.");
mkdirSync(folder, { recursive: true });
const file = join(folder, "damon.db");
if (existsSync(file)) {
  if (!process.argv.includes("--neu")) throw new Error(`${file} gibt es schon. Mit --neu kommt sie zur Seite.`);
  for (const end of ["", "-wal", "-shm"]) if (existsSync(file + end)) renameSync(file + end, `${file}.alt${end}`);
}

const db = openDatabase(file);
const { day: today, time } = nowLocal();
const insert = db.prepare("INSERT INTO task (id, title, day, time, routine_id, done_day, dropped) VALUES (?, ?, ?, ?, ?, ?, ?)");
const task = (title, offset, at = null, doneOffset = null) =>
  insert.run(randomUUID(), title, offset === null ? null : addDays(today, offset), at, null, doneOffset === null ? null : addDays(today, doneOffset), 0);

db.exec("BEGIN");

// Heute: etwas, das gerade ansteht, etwas für später, etwas ohne Uhrzeit und etwas Geschafftes.
task("Zahnarzt anrufen", 0, time);
task("Konzept für Montag fertig schreiben", 0, postponeTime(null, time, 120));
task("Paket zur Post bringen", 0);
task("Blumen gießen", 0, null, 0);
// Liegengeblieben, kommend und irgendwann.
task("Steuererklärung sortieren", -9);
task("Altglas wegbringen", -2);
task("Oma zurückrufen", 1, "11:00");
task("Auto zum TÜV", 3, "08:30");
task("Geschenk für Jana besorgen", 5);
task("Zahnreinigung", 12, "14:15");
task("Regal im Keller aufbauen", null);
task("Kamera-Kurs anschauen", null);
// Geschafft in den letzten Wochen, damit die Wochentafel eine Vergangenheit hat.
for (const [title, offset, at] of [
  ["Miete überweisen", -28], ["Fahrrad reparieren", -24], ["Präsentation halten", -21, "10:00"], ["Wäsche waschen", -19], ["Arzttermin", -16, "09:20"],
  ["Küche aufräumen", -13], ["Wäsche waschen", -11], ["Geburtstag von Tom", -8, "19:00"], ["Retoure abgeben", -6], ["Wäsche waschen", -4],
  ["Team-Treffen", -3, "13:00"], ["Brief ans Finanzamt", -1], ["Fenster im Büro schließen", -1, "18:00"],
]) task(title, offset, at ?? null, offset);

// Routinen samt sechs Wochen Verlauf. Die letzten fünf Tage sass alles, davor nicht jeder.
const routine = db.prepare("INSERT INTO routine (id, title, time, days) VALUES (?, ?, ?, ?)");
for (const [title, at, days, misses] of [
  ["Morgens dehnen", "08:00", "1234567", 6],
  ["Vokabeln üben", null, "12345", 4],
  ["Laufen gehen", "18:00", "247", 5],
  ["Zimmer aufräumen", null, "6", 3],
]) {
  const id = randomUUID();
  routine.run(id, title, at, days);
  for (let offset = -42; offset < 0; offset += 1) {
    const day = addDays(today, offset);
    if (!days.includes(String(weekday(day)))) continue;
    const missed = offset < -5 && -offset % misses === 0;
    insert.run(randomUUID(), title, day, at, id, missed ? null : day, missed ? 1 : 0);
  }
}

// Was sonst gekauft wird, und je eine Idee mit Ja, mit Gespräch und für die Liste.
const purchase = db.prepare("INSERT INTO purchase (id, name, amount, day) VALUES (?, ?, ?, ?)");
for (const [name, amount, every] of [["Eier", "10 Stück", 7], ["Kaffee", null, 14], ["Haferflocken", null, 10], ["Butter", null, 9], ["Mineralwasser", "1 Kiste", 12]]) {
  for (let turn = 1; turn <= 4; turn += 1) purchase.run(randomUUID(), name, amount, addDays(today, -every * turn));
}
const idea = db.prepare("INSERT INTO idea (day, text, reason, action) VALUES (?, ?, ?, ?)");
idea.run(today, "Leg heute Abend schon die Sportsachen raus.", "Morgens lässt du das Dehnen öfter aus.", JSON.stringify({ kind: "aufgabe", title: "Sportsachen rauslegen", day: today, time: "21:00" }));
idea.run(today, "Wollen wir den Keller in kleine Schritte teilen?", "Das Regal wartet schon lange.", JSON.stringify({ kind: "tipp" }));
idea.run(today, "Für das Curry morgen fehlt noch Kokosmilch.", "Steht morgen im Essensplan.", JSON.stringify({ kind: "einkauf", names: ["Kokosmilch"] }));

db.exec("COMMIT");
db.close();
console.log(`${file} ist gefüllt, heute ist ${today}.`);
