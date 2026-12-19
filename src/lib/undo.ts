// Ein gemeinsamer Ablauf fuer „Rueckgaengig“ (rein, ohne React):
// - later: Aenderung erst nach 6 s ausfuehren, bis dahin ist der Eintrag nur ausgeblendet (echtes Rueckgaengig,
//   auch fuer Online-Serien). Verlaesst man die Seite vorher, wird sofort ausgefuehrt – nichts geht verloren.
// - after: schon ausgefuehrt; Rueckgaengig ruft die Gegenaktion (z. B. beim Verschieben die alte Zeit).

export const UNDO_MS = 6000;

type Timers = { set: (f: () => void, ms: number) => number; clear: (id: number) => void };
const browserTimers: Timers = { set: (f, ms) => window.setTimeout(f, ms), clear: (id) => window.clearTimeout(id) };

export function createUndoQueue(timers: Timers = browserTimers, delay = UNDO_MS) {
  const pending = new Map<string, { commit: () => unknown; timer: number; onError?: (e: unknown) => void }>();
  // Frist vorbei, Anfrage läuft noch: weiter ausgeblendet – sonst taucht der Eintrag kurz wieder auf (Online-Kalender: Sekunden)
  const committing = new Map<string, number>();
  const listeners = new Set<() => void>();
  let snapshot: ReadonlySet<string> = new Set();
  const changed = () => {
    snapshot = new Set([...pending.keys(), ...committing.keys()]);
    listeners.forEach((l) => l());
  };
  const settle = (key: string) => {
    const n = (committing.get(key) ?? 1) - 1;
    if (n > 0) committing.set(key, n);
    else committing.delete(key);
    changed();
  };

  const run = (key: string) => {
    const p = pending.get(key);
    if (!p) return;
    timers.clear(p.timer);
    pending.delete(key);
    committing.set(key, (committing.get(key) ?? 0) + 1);
    changed();
    // sofort (synchron) starten: beim Verlassen der Seite muss die Anfrage noch im selben Moment abgehen
    // Fehler nie verschlucken: der Eintrag ist ja schon ausgeblendet – ohne Hinweis taucht er still wieder auf
    const fail = (e: unknown) => p.onError?.(e);
    let done: Promise<unknown>;
    try {
      done = Promise.resolve(p.commit()).catch(fail);
    } catch (e) {
      fail(e);
      done = Promise.resolve();
    }
    void done.finally(() => settle(key));
  };

  return {
    /** Ausblenden und spaeter ausfuehren; liefert „Rueckgaengig“. Gleicher Schluessel erneut ⇒ alter wird sofort ausgefuehrt.
     *  `late`: Rueckgaengig, nachdem schon ausgefuehrt wurde (App kurz verlassen) – z. B. neu anlegen oder Hinweis.
     *  `onError`: Ausfuehren schlug fehl (z. B. Server nicht erreichbar) – Hinweis zeigen. */
    defer(key: string, commit: () => unknown, late?: () => void, onError?: (e: unknown) => void): () => void {
      run(key);
      const entry = { commit, timer: 0, onError };
      entry.timer = timers.set(() => run(key), delay);
      pending.set(key, entry);
      changed();
      return () => {
        const p = pending.get(key);
        if (p !== entry) {
          late?.();
          return;
        }
        timers.clear(p.timer);
        pending.delete(key);
        changed();
      };
    },
    /** Alles Ausstehende jetzt ausfuehren (Seite wird verlassen/versteckt) */
    flush() {
      [...pending.keys()].forEach(run);
    },
    isPending: (key: string) => pending.has(key),
    keys: () => snapshot,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
  };
}

/** Schluessel fuer Termine: ein Vorkommen oder die ganze Serie */
export const eventKeys = (e: { id: string; local?: { id: string } | null; remote?: { seriesId?: string; eventId: string } | null }) => ({
  one: `ev:${e.id}`,
  series: `evs:${e.local?.id ?? e.remote?.seriesId ?? e.remote?.eventId ?? e.id}`,
});

/** Ist ein Termin gerade „geloescht, aber noch rueckgaengig machbar“? */
export const eventHidden = (e: Parameters<typeof eventKeys>[0], keys: ReadonlySet<string>) => {
  if (!keys.size) return false;
  const k = eventKeys(e);
  return keys.has(k.one) || keys.has(k.series);
};
