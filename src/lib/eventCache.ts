// Termine aus schon geladenen Zeiträumen zusammensetzen (rein): Ist eine Woche Teil eines geladenen Monats
// (oder des Vorrats für den Ausfall), steht sie sofort da – auch ohne Verbindung zum Kompass-Rechner.
import type { QueryClient } from '@tanstack/react-query';
import type { CalendarEvent } from '../../shared/types';

export interface Range {
  from: number;
  to: number;
  at: number;
  events: CalendarEvent[];
}

/** Zeitpunkt (ms) – ganztägig: 'YYYY-MM-DD' als Ortszeit-Mitternacht, sonst ISO */
const ms = (v: string, allDay: boolean) => {
  if (!allDay) return Date.parse(v);
  const [y, m, d] = v.split('-').map(Number);
  return new Date(y!, m! - 1, d!).getTime();
};

/** Termine für [from, to) aus geladenen Bereichen (siehe `covered`) */
export const coveredEvents = (ranges: Range[], from: number, to: number): CalendarEvent[] | undefined => covered(ranges, from, to)?.events;

/**
 * Termine für [from, to) aus geladenen Bereichen – nur wenn diese den Zeitraum lückenlos abdecken (sonst undefined,
 * damit nie eine unvollständige Woche wie vollständig aussieht). Doppelte (in mehreren Bereichen) zählen einmal,
 * der zuletzt geladene Stand gewinnt. `at` = Ladezeit des ältesten beteiligten Bereichs (so alt ist der Stand höchstens).
 */
export function covered(ranges: Range[], from: number, to: number): { events: CalendarEvent[]; at: number } | undefined {
  const over = ranges.filter((r) => r.from < to && r.to > from);
  let reach = from;
  for (const r of [...over].sort((a, b) => a.from - b.from)) {
    if (r.from > reach) break;
    reach = Math.max(reach, r.to);
  }
  if (reach < to) return undefined;
  const seen = new Set<string>();
  const out: CalendarEvent[] = [];
  const newest = [...over].sort((a, b) => b.at - a.at);
  for (const r of newest) {
    for (const e of r.events) {
      const k = `${e.id}|${e.start}`;
      if (seen.has(k)) continue;
      const s = ms(e.start, e.allDay),
        en = ms(e.end, e.allDay);
      // Ein später geladener Bereich über dieselbe Zeit hätte den Termin mitgebracht – fehlt er dort, ist er
      // inzwischen gelöscht oder verschoben und darf aus dem älteren Stand nicht wieder auftauchen
      if (newest.some((n) => n.at > r.at && n.from < en && n.to > s)) continue;
      seen.add(k);
      if (s < to && en > from) out.push(e);
    }
  }
  return { events: out.sort((a, b) => ms(a.start, a.allDay) - ms(b.start, b.allDay)), at: Math.min(...over.map((r) => r.at)) };
}

/** Schon geladene Termin-Zeiträume (Abfragen ['events', von, bis]) mit ihrer Ladezeit */
export const loadedRanges = (qc: QueryClient): Range[] =>
  qc
    .getQueriesData<CalendarEvent[]>({ queryKey: ['events'] })
    .flatMap(([key, data]) =>
      data && typeof key[1] === 'number' && typeof key[2] === 'number'
        ? [{ from: key[1], to: key[2], at: qc.getQueryState(key)?.dataUpdatedAt ?? 0, events: data }]
        : [],
    );

/** Kompass-Rechner nicht erreichbar: Termine aus Geladenem einsetzen – mit ihrer echten Ladezeit, nicht als frisch
 *  geladen. Die Abfrage selbst bleibt fehlgeschlagen und wird wie gewohnt wiederholt. false = Zeitraum nicht abgedeckt. */
export function keepFromCache(qc: QueryClient, key: readonly ['events', number, number]): boolean {
  const kept = covered(loadedRanges(qc), key[1], key[2]);
  if (kept) qc.setQueryData(key, kept.events, { updatedAt: kept.at });
  return Boolean(kept);
}

/** Einen Termin in allen geladenen Zeiträumen sofort ändern (Ziehen, Rückgängig), ohne deren Ladezeit zu erneuern:
 *  sonst gälte ein seit Tagen nicht geladener Monat als frisch und verdrängte beim Ausfall den neueren Vorrat
 *  (coveredEvents „neuester gewinnt“). Zeiträume ohne den Termin bleiben ganz unberührt. */
export function patchCachedEvent(qc: QueryClient, id: string, fn: (e: CalendarEvent) => CalendarEvent): void {
  for (const [key, data] of qc.getQueriesData<CalendarEvent[]>({ queryKey: ['events'] })) {
    if (!data?.some((x) => x.id === id)) continue;
    qc.setQueryData(
      key,
      data.map((x) => (x.id === id ? fn(x) : x)),
      { updatedAt: qc.getQueryState(key)?.dataUpdatedAt },
    );
  }
}
