// „Alles geschafft“ in „Mein Tag“: Der Kompass wird aus den Bildern des Tages gebaut (KidCheer.tsx). Hier Plätze und Zeiten (rein).
import { choreIcon } from '../../shared/kidday';
import type { Todo } from '../../shared/types';

/** Ablauf in ms: Bilder fliegen in den Kreis, Nadel läuft einmal herum, Nordstern leuchtet, ausblenden */
export const CHEER = { sweepAt: 700, sweep: 1200, fadeAt: 3400, end: 3700 } as const;
/** Mehr Bilder passen nicht nebeneinander in den Kreis */
export const CHEER_MAX = 12;

/** Wann die Nadel (sanft an beiden Enden, cheer.css) den Anteil 0–1 ihrer Runde erreicht, in ms ab Beginn der Feier */
export const needleAt = (part: number) => Math.round(CHEER.sweepAt + (CHEER.sweep * Math.acos(1 - 2 * part)) / Math.PI);

export interface CheerPic {
  id: string;
  icon: string;
  /** Grad ab Norden im Uhrzeigersinn; Norden selbst bleibt frei für den Nordstern */
  angle: number;
  /** ms, wenn die Nadel vorbeikommt */
  at: number;
}

export function cheerPics(todos: Pick<Todo, 'id' | 'title'>[]): CheerPic[] {
  const list = todos.slice(0, CHEER_MAX);
  return list.map((t, i) => {
    const part = (i + 1) / (list.length + 1);
    return { id: t.id, icon: choreIcon(t.title).icon, angle: Math.round(part * 360), at: needleAt(part) };
  });
}
