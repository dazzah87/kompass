// Bildschirm wachhalten (Screen Wake Lock) – rein, ohne window/document, damit testbar.
// Safari verlangt fuer request() ein frisches Tippen (WebKit-Bug 255363) und gibt die Sperre beim
// Verstecken, Sperren oder im Stromsparmodus selbst frei. Darum: bei JEDEM Tippen pruefen und neu
// anfordern, nicht nur beim ersten – sonst bleibt das Wand-iPad nach der ersten Freigabe ungeschuetzt.
import { holdAwake } from './quiet';

export interface WakeSentinel {
  release(): Promise<void>;
  addEventListener(type: 'release', f: () => void): void;
}
export interface WakeApi {
  request(type: 'screen'): Promise<WakeSentinel>;
}

export function createWakeKeeper(api: WakeApi | undefined) {
  let lock: WakeSentinel | null = null;
  let pending = false;
  let want = false;
  let resting = false;
  const subs = new Set<() => void>();
  const notify = () => subs.forEach((f) => f());
  const should = () => holdAwake(want, resting);

  async function acquire() {
    if (!api || lock || pending || !should()) return;
    pending = true;
    try {
      const l = await api.request('screen');
      l.addEventListener('release', () => {
        if (lock === l) {
          lock = null;
          notify();
        }
      });
      if (should()) {
        lock = l;
        notify();
      } else void l.release(); // inzwischen ausgeschaltet
    } catch {
      /* ohne Tippen/https abgelehnt – das naechste Tippen versucht es wieder */
    } finally {
      pending = false;
    }
  }
  const apply = () => {
    if (should()) void acquire();
    else void lock?.release();
  };

  return {
    /** Jedes Tippen/Taste und Wieder-sichtbar-Werden */
    poke: () => void acquire(),
    setWant(v: boolean) {
      want = v;
      apply();
    },
    setResting(v: boolean) {
      if (resting === v) return;
      resting = v;
      apply();
    },
    isAwake: () => lock !== null,
    subscribe(f: () => void) {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
  };
}
