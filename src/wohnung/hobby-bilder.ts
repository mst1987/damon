import { canvas } from "@/wohnung/bilder";
import { COVERS } from "@/wohnung/moebel-hobby";
import { advance, GAMES, paintGame, startGame, VIEW } from "@/wohnung/spiele";

/** Die Bilder im Hobbyraum, auf Papier gemalt: die Hüllen von Damons Spielen. Jede zeigt eine Szene aus dem Spiel selbst. */
const INK = "#14131c", FONT = '"Schibsted Grotesk Variable", sans-serif', BANDS = ["#57d9ef", "#ff8fd0", "#c9bdf7", "#f6f4ee"];
export const paintCovers = () => COVERS.map(({ game, at, wide, high }, n) => {
  const sheet = canvas(280, Math.round((280 * high) / wide)), c = sheet.getContext("2d")!, scene = canvas(VIEW.w, VIEW.h), band = 92, top = sheet.height - band;
  paintGame(scene, advance(startGame(game, 5), game === "fussball" ? 7 : 11));
  const cut = (VIEW.h * sheet.width) / top; c.drawImage(scene, 150, 0, cut, VIEW.h, 0, 0, sheet.width, top);
  c.fillStyle = BANDS[n % BANDS.length]; c.fillRect(0, top, sheet.width, band); c.fillStyle = INK; c.fillRect(0, top - 4, sheet.width, 8);
  let size = 46; const font = () => { c.font = `850 ${size}px ${FONT}`; }; font(); const long = c.measureText(GAMES[game].title).width; if (long > 250) { size *= 250 / long; font(); }
  c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(GAMES[game].title, sheet.width / 2, top + band / 2 + 4);
  return { at, wide, high, sheet };
});
