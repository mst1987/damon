/** Liest laut vor, mit der deutschen Stimme des Geräts. Gibt es keine, bleibt es beim Lesen. */
export const canSpeak = () => typeof speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined";

/** Spricht einen Satz und ruft `done`, wenn er fertig ist. Was noch lief, hört auf. */
export function speak(text: string, done: () => void) {
  quiet();
  const words = new SpeechSynthesisUtterance(text), voices = speechSynthesis.getVoices().filter(({ lang }) => lang.startsWith("de"));
  words.lang = "de-DE"; words.rate = 1.02; words.pitch = 1.12;
  words.voice = voices.find(({ localService }) => localService) ?? voices[0] ?? null;
  words.onend = done; words.onerror = ({ error }) => { if (error !== "canceled" && error !== "interrupted") done(); };
  speechSynthesis.speak(words);
}
export const quiet = () => { if (canSpeak()) speechSynthesis.cancel(); };
