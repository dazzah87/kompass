// „Letzter Stand“ (rein): welche geladenen Daten ein Gerät für den Ausfall des Kompass-Rechners behält.
// Nur Familiendaten zum Anzeigen – keine Logins, Sitzungen, Kalender-Links (Geheimnisse), Suche oder Wetter.
// Gespeichert je Login; beim Abmelden gelöscht (src/lib/offline.ts).

export const SNAPSHOT_KEY = 'pk.snapshot';
/** Safari erlaubt je Seite etwa 5 MB – Platz für anderes lassen */
export const MAX_BYTES = 2_500_000;
/** Älter als 30 Tage ⇒ nicht mehr zeigen (ein so alter Stand führt eher in die Irre) */
export const MAX_AGE_MS = 30 * 86_400_000;

/** Erster Teil des Abfrage-Schlüssels ⇒ behalten? */
const KEEP = new Set(['auth', 'settings', 'members', 'events', 'todos', 'timetables', 'contacts', 'rewards', 'stars', 'meals']);
/** Ohne diese startet die App nicht – kommen immer zuerst */
const FIRST = new Set(['auth', 'settings', 'members']);

export interface Entry { key: readonly unknown[]; data: unknown; at: number }
export interface Snapshot { v: 1; user: string; savedAt: number; entries: Entry[] }

export const keeps = (key: readonly unknown[]) => typeof key[0] === 'string' && KEEP.has(key[0]);

/** Stand bauen: Wichtiges zuerst, dann das zuletzt Geladene, bis die Größengrenze erreicht ist */
export function makeSnapshot(user: string, all: Entry[], now: number, max = MAX_BYTES): Snapshot {
  const rank = (e: Entry) => (FIRST.has(e.key[0] as string) ? 0 : 1);
  const sorted = all.filter((e) => keeps(e.key) && e.data !== undefined).sort((a, b) => rank(a) - rank(b) || b.at - a.at);
  const entries: Entry[] = [];
  let size = 0;
  for (const e of sorted) {
    const n = JSON.stringify(e).length;
    if (size + n > max) continue;
    size += n;
    entries.push(e);
  }
  return { v: 1, user, savedAt: now, entries };
}

/** Gespeicherten Stand lesen – kaputt, fremdes Format oder zu alt ⇒ null */
export function readSnapshot(raw: string | null, now: number): Snapshot | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<Snapshot>;
    if (s.v !== 1 || typeof s.user !== 'string' || typeof s.savedAt !== 'number' || !Array.isArray(s.entries)) return null;
    if (now - s.savedAt > MAX_AGE_MS) return null;
    const entries = s.entries.filter((e): e is Entry => Array.isArray(e?.key) && keeps(e.key) && typeof e.at === 'number');
    return { v: 1, user: s.user, savedAt: s.savedAt, entries };
  } catch {
    return null;
  }
}

/** Angemeldeter Login aus der Anmelde-Abfrage (['auth']) – null = niemand */
export const userOf = (auth: unknown): string | null => {
  const u = (auth as { user?: { id?: unknown } | null } | undefined)?.user;
  return typeof u?.id === 'string' ? u.id : null;
};
