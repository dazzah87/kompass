// Vorlesestimmen für „Mein Tag“ (Einstellungen → Kinder). Eva = Piper auf dem Kompass-Rechner (nichts geht nach draußen).
// Die übrigen sind Microsofts Online-Stimmen (wie im Edge-Browser): klingen natürlicher, schicken aber den vorgelesenen
// Text an Microsoft – deshalb anfangs aus (docs/PRODUKT.md → Datenschutz). Klappt die gewählte Stimme nicht, liest Eva,
// zuletzt die Stimme des Geräts.
export const VOICES = [
  { id: 'eva', label: 'Eva', online: false, edge: '' },
  { id: 'seraphina', label: 'Seraphina', online: true, edge: 'de-DE-SeraphinaMultilingualNeural' },
  { id: 'katja', label: 'Katja', online: true, edge: 'de-DE-KatjaNeural' },
  { id: 'amala', label: 'Amala', online: true, edge: 'de-DE-AmalaNeural' },
  { id: 'conrad', label: 'Conrad', online: true, edge: 'de-DE-ConradNeural' },
  { id: 'killian', label: 'Killian', online: true, edge: 'de-DE-KillianNeural' },
] as const;

export type VoiceId = (typeof VOICES)[number]['id'];
export const VOICE_IDS: readonly VoiceId[] = VOICES.map((v) => v.id);
export const DEFAULT_VOICE: VoiceId = 'eva';

/** Name der Microsoft-Stimme, '' = keine (Eva) */
export const edgeVoice = (id: VoiceId) => VOICES.find((v) => v.id === id)?.edge ?? '';

/** Satz zum Probehören in den Einstellungen */
export const voiceSample = (id: VoiceId) => `Hallo, ich bin ${VOICES.find((v) => v.id === id)?.label ?? 'Eva'}. Ich lese dir „Mein Tag“ vor.`;
