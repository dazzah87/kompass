// Abspielstelle des Players für den Ring um Play/Pause (PlayButton.tsx). Bewusst nicht im Zustand von radio.ts: Sie ändert
// sich mehrmals je Sekunde, sonst zeichnete sich jedes Mal der ganze Bereich „Musik“ neu.
export interface Playhead {
  /** Sekunden seit Titelanfang */
  at: number;
  /** Länge laut Audio in Sekunden; null = unbekannt oder ohne Ende (Radio) */
  length: number | null;
}
type Clock = Pick<HTMLAudioElement, 'currentTime' | 'duration' | 'addEventListener'>;
const START: Playhead = { at: 0, length: null };

export function createPlayhead() {
  let now = START;
  const subs = new Set<() => void>();
  return {
    get: () => now,
    subscribe: (f: () => void) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    /** `emptied`: neuer Titel geladen oder Stopp ⇒ wieder am Anfang */
    watch<T extends Clock>(audio: T): T {
      const read = () => {
        const at = audio.currentTime || 0;
        const length = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null;
        if (at === now.at && length === now.length) return;
        now = { at, length };
        subs.forEach((f) => f());
      };
      for (const e of ['timeupdate', 'durationchange', 'seeked', 'emptied', 'ended']) audio.addEventListener(e, read);
      return audio;
    },
  };
}

/** Anteil 0–1 und Länge in ms. Die Länge aus Plex geht vor (bei MP3 schätzt der Browser sie anfangs nur); null = Länge unbekannt */
export function trackProgress(h: Playhead, plexMs: number | null): { part: number; atMs: number; ofMs: number } | null {
  const ofMs = plexMs || (h.length ?? 0) * 1000;
  if (!ofMs) return null;
  const atMs = Math.min(h.at * 1000, ofMs);
  return { part: atMs / ofMs, atMs, ofMs };
}
