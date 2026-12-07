// Vorlesen mit der eingebauten Sprachausgabe des Geräts (iPad/iPhone/Mac) – läuft lokal, nichts geht nach draußen.
import { pickVoice } from './voice';

/** Gibt es eine Sprachausgabe? (sonst Knopf ausblenden) */
export const canSpeak = (w: { speechSynthesis?: unknown } = globalThis as never) => typeof w.speechSynthesis === 'object' && w.speechSynthesis !== null;

// Safari lädt die Stimmen erst nach: schon beim Start anfragen, damit beim ersten Tipp die gute Stimme bereitsteht.
// (Nicht beim Tipp warten – iPad-Safari spricht nur direkt aus dem Tipp heraus.)
if (canSpeak()) {
  speechSynthesis.getVoices();
  speechSynthesis.addEventListener?.('voiceschanged', () => speechSynthesis.getVoices());
}

/** Deutsch vorlesen; was gerade läuft, wird abgebrochen (zweimal tippen = neu anfangen). Beste deutsche Stimme, nie Spaßstimmen. */
export function speak(text: string, synth: SpeechSynthesis = speechSynthesis, Utterance: typeof SpeechSynthesisUtterance = SpeechSynthesisUtterance) {
  synth.cancel();
  const u = new Utterance(text);
  u.lang = 'de-DE';
  u.rate = 0.9; // etwas langsamer – für Kinder
  const voice = pickVoice(synth.getVoices());
  if (voice) u.voice = voice;
  synth.speak(u);
}
