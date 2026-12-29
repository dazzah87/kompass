// Sprung vom Player ins Regal: „dieses Album“ oder „diesen Interpreten öffnen“. Liegt außerhalb der Ansicht, weil der Player
// auch auf der Startseite steht: Dort gibt es noch kein Regal, es holt sich den Wunsch, sobald „Musik“ offen ist.
import type { PlexKind } from '../../../../shared/addons/music/plex';

export interface Open {
  kind: PlexKind;
  id: string;
}
/** `n` zählt hoch: derselbe Sprung noch einmal ist ein neuer */
export type Jump = Open & { n: number };

export function createJump() {
  let wish: Jump | null = null;
  let n = 0;
  const subs = new Set<() => void>();
  const set = (w: Jump | null) => {
    wish = w;
    subs.forEach((f) => f());
  };
  return {
    get: () => wish,
    subscribe: (f: () => void) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    to: (kind: PlexKind, id: string) => set({ kind, id, n: ++n }),
    /** Erledigt – sonst spränge das Regal beim nächsten Öffnen von „Musik“ wieder dorthin */
    done: () => set(null),
  };
}
export const shelfJump = createJump();
