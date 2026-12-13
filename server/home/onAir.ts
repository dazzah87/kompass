// „Läuft gerade“ je Sender, 20 s zwischengespeichert: mehrere Geräte lösen nur eine Abfrage aus.
// Klappt die Abfrage nicht, zählt das als „nichts bekannt“ (der Ton läuft im Browser davon unabhängig) – einmal je Sender
// und Stunde im Log, damit eine Störung sichtbar ist, ohne das Log zu fluten.
import { NOTHING_ON_AIR, parseOnAir, type OnAir, type Station } from '../../shared/home.ts';
import { streamTitle } from './icy.ts';

const KEEP_MS = 20_000;
const LOG_MS = 3_600_000;
const cache = new Map<string, { at: number; value: Promise<OnAir> }>();
const loggedAt = new Map<string, number>();

export function onAir(s: Station, read: (url: string) => Promise<string | null> = streamTitle, now = Date.now()): Promise<OnAir> {
  const hit = cache.get(s.id);
  if (hit && now - hit.at < KEEP_MS) return hit.value;
  const value = read(s.stream).then((t) => parseOnAir(t, s), (e: unknown) => {
    if (now - (loggedAt.get(s.id) ?? -Infinity) >= LOG_MS) { loggedAt.set(s.id, now); console.warn(`[home] Titel von ${s.id} nicht gelesen: ${String((e as Error).message).replace(/\s+/g, ' ').slice(0, 160)}`); }
    return NOTHING_ON_AIR;
  });
  cache.set(s.id, { at: now, value });
  return value;
}

/** nur Tests */
export const resetOnAir = () => { cache.clear(); loggedAt.clear(); };
