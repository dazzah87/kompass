// Gemeinsamer Teil aller Kalenderquellen – Kalender-Links (server/calendar.ts) und verbundene Konten
// (server/sync/service.ts): Status der Quelle und letzter guter Stand. Abruf, Zwischenspeicher und Pausen bleiben bei der
// jeweiligen Quelle, weil sie verschieden arbeiten (Link: ganze Datei, Konto: Zeitfenster je Kalender).
import type { ErrorKind } from '../shared/types.ts';
import { nowIso, save, saveLater } from './store.ts';

export interface SourceStatus { lastSync: string | null; lastError: string | null; lastErrorKind: ErrorKind | null }

/** Status setzen. Nur ein Wechsel (Fehler ⇄ ok, anderer Grund) wird sofort gespeichert und an alle Geräte gemeldet;
 *  die reine Uhrzeit „zuletzt geladen“ später – sonst lüde jede Minute jedes Gerät neu. Rückgabe: hat sich etwas geändert? */
export function noteStatus(src: SourceStatus, error: string | null, kind: ErrorKind | null): boolean {
  const k = error ? kind : null;
  const changed = src.lastError !== error || src.lastErrorKind !== k;
  src.lastError = error;
  src.lastErrorKind = k;
  if (!error) src.lastSync = nowIso();
  if (changed) save('calendars'); else saveLater();
  return changed;
}

interface Dated { start: string; end: string }

/** Termine, die den Zeitraum berühren */
export const inRange = <T extends Dated>(events: readonly T[], from: Date, to: Date): T[] =>
  events.filter((e) => Date.parse(e.end) >= +from && Date.parse(e.start) <= +to);

/** Letzter guter Stand einer Quelle, die gerade nicht antwortet. Deckt er den gefragten Zeitraum nicht ganz ab (kein Stand,
 *  oder nur das Abgleich-Fenster, gefragt ist aber z. B. ein Jahr), kommt die Quelle in `missing` – sonst fehlten ihre
 *  Termine dort still (Erinnerungen, Urlaubsplanung, Suche). `span` fehlt = der Stand gilt für jeden Zeitraum. */
export function lastGood<T extends Dated>(
  old: { events: readonly T[]; span?: { from: number; to: number } } | undefined,
  from: Date, to: Date, name: string, missing?: string[],
): T[] {
  if (!old || (old.span && (old.span.from > +from || old.span.to < +to))) missing?.push(name);
  return old ? inRange(old.events, from, to) : [];
}
