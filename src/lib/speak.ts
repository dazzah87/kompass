// Vorlesen mit der eingebauten Sprachausgabe des Geräts (iPad/iPhone/Mac) – läuft lokal, nichts geht nach draußen.

/** Gibt es eine Sprachausgabe? (sonst Knopf ausblenden) */
export const canSpeak = (w: { speechSynthesis?: unknown } = globalThis as never) => typeof w.speechSynthesis === 'object' && w.speechSynthesis !== null;

/** Deutsch vorlesen; was gerade läuft, wird abgebrochen (zweimal tippen = neu anfangen). Deutsche Stimme, wenn vorhanden. */
export function speak(text: string, synth: SpeechSynthesis = speechSynthesis, Utterance: typeof SpeechSynthesisUtterance = SpeechSynthesisUtterance) {
  synth.cancel();
  const u = new Utterance(text);
  u.lang = 'de-DE';
  u.rate = 0.95; // etwas langsamer – für Kinder
  const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith('de'));
  if (voice) u.voice = voice;
  synth.speak(u);
}
