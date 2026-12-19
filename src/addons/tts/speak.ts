// Vorlesen: zuerst mit Eva vom Kompass-Server (src/addons/tts/ttsPlayer.ts, Piper),
// sonst mit der eingebauten Sprachausgabe des Geräts (iPad/iPhone/Mac, läuft lokal).
import { rankVoices } from './voice';
import { player } from './ttsPlayer';
import { spellNumbers } from '../../../shared/numberWords';

/** Gibt es eine Sprachausgabe? (sonst Knopf ausblenden) */
export const canSpeak = (w: { speechSynthesis?: unknown } = globalThis as never) =>
  typeof w.speechSynthesis === 'object' && w.speechSynthesis !== null;

// Safari lädt die Stimmen erst nach: schon beim Start anfragen, damit beim ersten Tipp die gute Stimme bereitsteht.
// (Nicht beim Tipp warten – iPad-Safari spricht nur direkt aus dem Tipp heraus.)
if (canSpeak()) {
  speechSynthesis.getVoices();
  speechSynthesis.addEventListener?.('voiceschanged', () => speechSynthesis.getVoices());
}
// Ebenso früh fragen, ob der Server vorlesen kann – sonst ginge der erste Tipp für den Versuch verloren
if (typeof window !== 'undefined') void player.check();

/** So lange darf eine Stimme brauchen, bis sie anfängt – sonst gilt sie als stumm */
export const START_MS = 1200;
let run = 0;

/** Deutsch vorlesen; was gerade läuft, wird abgebrochen (zweimal tippen = neu anfangen). Stimme vom Server, wenn sie
 *  geht (offline/Fehler ⇒ Gerätestimme), sonst sofort die Gerätestimme – beides direkt im Tipp. */
export function speak(said: string, p = player) {
  const text = spellNumbers(said); // Ziffern als Wörter – liest jede Stimme sicher richtig
  const synth = canSpeak() ? speechSynthesis : undefined;
  if (p.usable()) {
    run++; // Ersatzversuche der Gerätestimme beenden
    if (synth && (synth.speaking || synth.pending)) synth.cancel();
    p.play(text, () => {
      if (synth) speakDevice(text, synth);
    });
    return;
  }
  p.stop();
  if (synth) speakDevice(text, synth);
}

/** Mit der Gerätestimme vorlesen. Beste deutsche Stimme, nie Spaßstimmen.
 *  Manche Stimmen stehen in Safaris Liste, bleiben aber stumm (z. B. noch nicht ganz geladen): dann die nächste,
 *  zuletzt ohne feste Stimme (Gerät wählt). Der erste Versuch läuft direkt im Tipp – das verlangt iPad-Safari. */
export function speakDevice(
  said: string,
  synth: SpeechSynthesis = speechSynthesis,
  Utterance: typeof SpeechSynthesisUtterance = SpeechSynthesisUtterance,
) {
  const text = spellNumbers(said); // Ziffern als Wörter – sonst sagen Apples deutsche Stimmen „Homograph“
  const id = ++run;
  if (synth.speaking || synth.pending) synth.cancel(); // cancel() direkt vor speak() schluckt in Safari sonst manchmal den Satz
  const tries: (SpeechSynthesisVoice | null)[] = [...rankVoices(synth.getVoices()), null];
  const attempt = (i: number) => {
    const u = new Utterance(text);
    u.lang = 'de-DE';
    u.rate = 0.9; // etwas langsamer – für Kinder
    const voice = tries[i];
    if (voice) u.voice = voice;
    let started = false;
    const next = () => {
      if (started || id !== run || i + 1 >= tries.length) return;
      started = true; // nur einmal weiter
      synth.cancel();
      setTimeout(() => {
        if (id === run) attempt(i + 1);
      }, 60); // kurz Luft lassen nach cancel()
    };
    u.onstart = () => {
      started = true;
    };
    u.onerror = (e) => {
      if ((e as { error?: string }).error !== 'interrupted' && (e as { error?: string }).error !== 'canceled') next();
    };
    if (i + 1 < tries.length) setTimeout(next, START_MS);
    synth.speak(u);
  };
  attempt(0);
}

/** Vorlesen sofort beenden (z. B. „Mein Tag“ geschlossen) – auch die Ersatzversuche mit anderer Stimme */
export function stopSpeaking(synth: Pick<SpeechSynthesis, 'cancel'> | undefined = canSpeak() ? speechSynthesis : undefined, p = player) {
  run++;
  p.stop();
  synth?.cancel();
}
