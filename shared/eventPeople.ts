// Rein: „Für wen?“ bei Terminen aus Online-Kalendern (verbundene Konten und Kalender-Links) – gilt nur in Kompass.
// Ohne Eintrag gehört ein Termin der Person, unter der das Konto verbunden ist (oder der ganzen Familie).

/** Gewählte Personen eines Termins; `end` = Ende des Termins (alte Einträge werden aufgeräumt) */
export interface PeopleChoice { memberIds: string[]; end: string }
/** Schlüssel = Kennung des Termins aus `GET /events` (Konto:Termin) */
export type EventPeople = Record<string, PeopleChoice>;

/** So lange nach Terminende bleibt die Wahl gespeichert (Rückblick im Kalender) */
export const KEEP_DAYS = 400;
/** Obergrenze: schützt die Datei vor endlosem Wachstum */
export const MAX_CHOICES = 5000;

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Personen eines Termins: gewählte, sonst die des Kontos */
export const peopleOf = (map: EventPeople, id: string, fallback: string[]): string[] => map[id]?.memberIds ?? fallback;

/** Wahl speichern (neues Objekt). Gleich wie beim Konto ⇒ Eintrag weg. Räumt Einträge vergangener Termine auf. */
export function withPeople(map: EventPeople, id: string, memberIds: string[], end: string, fallback: string[], now: Date): EventPeople {
  const out: EventPeople = {};
  const oldest = +now - KEEP_DAYS * 86_400_000;
  for (const [k, v] of Object.entries(map)) if (k !== id && Date.parse(v.end) >= oldest) out[k] = v;
  const ids = [...new Set(memberIds)];
  if (!same(ids, fallback)) out[id] = { memberIds: ids, end };
  const keys = Object.keys(out);
  if (keys.length <= MAX_CHOICES) return out;
  // Zu viele: die mit dem frühesten Ende fallen weg
  for (const k of keys.sort((a, b) => Date.parse(out[a]!.end) - Date.parse(out[b]!.end)).slice(0, keys.length - MAX_CHOICES)) delete out[k];
  return out;
}

/** Alle Einträge eines Kontos bzw. Kalender-Links entfernen (getrennt/gelöscht) */
export const withoutSource = (map: EventPeople, accountId: string): EventPeople =>
  Object.fromEntries(Object.entries(map).filter(([k]) => !k.startsWith(`${accountId}:`)));
