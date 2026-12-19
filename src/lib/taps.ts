// Doppel-Tipp-Schutz (rein): Kinderhände und schnelle Finger tippen oft zweimal. Je Schlüssel (Karte, Vorschlag …)
// zählt nur der erste Tipp; weitere werden für eine Weile verschluckt – oder bis der Vorgang fertig ist (release).
// Sofort wirksam (kein React-Zustand, der erst beim nächsten Zeichnen greift).

export interface TapGuard {
  /** true = Tipp zählt; danach sind weitere Tipps auf `key` für `ms` gesperrt (Infinity = bis release) */
  take(key: string, ms?: number): boolean;
  /** Sperre für `key` aufheben (z. B. wenn das Speichern fertig ist) */
  release(key: string): void;
}

export function tapGuard(now: () => number = Date.now): TapGuard {
  const until = new Map<string, number>();
  return {
    take(key, ms = Infinity) {
      const t = now();
      if ((until.get(key) ?? 0) > t) return false;
      until.set(key, t + ms);
      return true;
    },
    release(key) {
      until.delete(key);
    },
  };
}
