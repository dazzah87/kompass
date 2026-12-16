// Rein: „Für wen?“ bei Terminen aus Online-Kalendern (verbundene Konten und Kalender-Links) – gilt nur in Kompass.
// Ohne Eintrag gehört ein Termin der Person, unter der das Konto verbunden ist (oder der ganzen Familie).
// Bei Serien: Wahl für die ganze Serie (Schlüssel = Kennung der Serie) oder nur für einen Termin (geht der Serie vor).

/** Gewählte Personen; `end` = Ende des Termins (alte Einträge werden aufgeräumt).
 *  series: Eintrag gilt für die ganze Serie (wird nicht nach Alter aufgeräumt) · of: einzelner Termin dieser Serie */
export interface PeopleChoice {
  memberIds: string[];
  end: string;
  series?: true;
  of?: string;
}
/** Schlüssel = Kennung des Termins aus `GET /events` (Konto:Termin) bzw. Feld `series` (ganze Serie) */
export type EventPeople = Record<string, PeopleChoice>;
/** Was gewählt wird: ein Termin (`id`), optional mit seiner Serie; scope 'series' = für alle Termine der Serie */
export type PeopleScope = 'one' | 'series';
export interface PeopleTarget {
  id: string;
  series?: string;
  scope?: PeopleScope;
}

/** So lange nach Terminende bleibt die Wahl gespeichert (Rückblick im Kalender) */
export const KEEP_DAYS = 400;
/** Obergrenze: schützt die Datei vor endlosem Wachstum */
export const MAX_CHOICES = 5000;

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Personen eines Termins: für ihn gewählte, sonst die seiner Serie, sonst die des Kontos */
export const peopleOf = (map: EventPeople, id: string, fallback: string[], series?: string): string[] =>
  map[id]?.memberIds ?? (series ? map[series]?.memberIds : undefined) ?? fallback;

/** Wofür die gezeigte Wahl gilt: „series“, wenn sie von der Serie kommt (kein eigener Eintrag für diesen Termin).
 *  So öffnet der Termin wieder mit „Ganze Serie“, wenn sie zuletzt für die ganze Serie gewählt wurde. */
export const scopeOf = (map: EventPeople, id: string, series?: string): PeopleScope =>
  !map[id] && series && map[series] ? 'series' : 'one';

/** „Für wen?“ auf einen Termin anwenden (Kalender-Links und verbundene Konten gleich): Personen und – kommt die Wahl
 *  von der Serie – `peopleScope: 'series'`. Zum Einmischen in den Termin. */
export const chosenPeople = (
  map: EventPeople,
  id: string,
  fallback: string[],
  series?: string,
): { memberIds: string[]; peopleScope?: 'series' } => ({
  memberIds: peopleOf(map, id, fallback, series),
  ...(scopeOf(map, id, series) === 'series' ? { peopleScope: 'series' as const } : {}),
});

/** Wahl speichern (neues Objekt). Gleich wie ohne Eintrag ⇒ Eintrag weg. Ganze Serie ⇒ Einzelwahlen der Serie fallen weg
 *  (wie „Alle Termine“ in Kalender-Apps). Die Wahl für eine Serie bleibt immer gespeichert – auch gleich wie das Konto –,
 *  damit der Termin mit „Ganze Serie“ wieder öffnet. Räumt Einträge vergangener Termine auf. */
export function withPeople(
  map: EventPeople,
  target: PeopleTarget,
  memberIds: string[],
  end: string,
  fallback: string[],
  now: Date,
): EventPeople {
  const whole = target.scope === 'series' && Boolean(target.series);
  const key = whole ? target.series! : target.id;
  const out: EventPeople = {};
  const oldest = +now - KEEP_DAYS * 86_400_000;
  for (const [k, v] of Object.entries(map)) {
    if (k === key || (whole && v.of === key)) continue;
    if (v.series || Date.parse(v.end) >= oldest) out[k] = v;
  }
  const ids = [...new Set(memberIds)];
  // Ohne eigenen Eintrag gälte: beim Einzeltermin die Wahl der Serie, sonst die Person des Kontos
  const base = whole ? fallback : peopleOf(out, '', fallback, target.series);
  if (whole || !same(ids, base))
    out[key] = whole
      ? { memberIds: ids, end, series: true }
      : target.series
        ? { memberIds: ids, end, of: target.series }
        : { memberIds: ids, end };
  const keys = Object.keys(out);
  if (keys.length <= MAX_CHOICES) return out;
  // Zu viele: die mit dem frühesten Ende fallen weg (Serien zuletzt)
  const age = (k: string) => (out[k]!.series ? Infinity : Date.parse(out[k]!.end));
  for (const k of keys.sort((a, b) => age(a) - age(b)).slice(0, keys.length - MAX_CHOICES)) delete out[k];
  return out;
}

/** Alle Einträge eines Kontos bzw. Kalender-Links entfernen (getrennt/gelöscht) */
export const withoutSource = (map: EventPeople, accountId: string): EventPeople =>
  Object.fromEntries(Object.entries(map).filter(([k]) => !k.startsWith(`${accountId}:`)));

/** Person gelöscht: aus allen Wahlen streichen (leere Wahl = ganze Familie, wie bei eigenen Terminen) */
export const withoutMember = (map: EventPeople, memberId: string): EventPeople =>
  Object.fromEntries(
    Object.entries(map).map(([k, v]) => [
      k,
      v.memberIds.includes(memberId) ? { ...v, memberIds: v.memberIds.filter((m) => m !== memberId) } : v,
    ]),
  );
