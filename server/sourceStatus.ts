// Gemeinsamer Teil aller Kalenderquellen – Kalender-Links (server/calendar.ts) und verbundene Konten
// (server/sync/service.ts): Status der Quelle und letzter guter Stand. Abruf, Zwischenspeicher und Pausen bleiben bei der
// jeweiligen Quelle, weil sie verschieden arbeiten (Link: ganze Datei, Konto: Zeitfenster je Kalender).
import type { ErrorKind } from '../shared/types.ts';
import { nowIso, save, saveLater } from './store.ts';

export interface SourceStatus {
  lastSync: string | null;
  lastError: string | null;
  lastErrorKind: ErrorKind | null;
}

/** Status setzen. Nur ein Wechsel (Fehler ⇄ ok, anderer Grund) wird sofort gespeichert und an alle Geräte gemeldet;
 *  die reine Uhrzeit „zuletzt geladen“ später – sonst lüde jede Minute jedes Gerät neu. Rückgabe: hat sich etwas geändert? */
export function noteStatus(src: SourceStatus, error: string | null, kind: ErrorKind | null): boolean {
  const k = error ? kind : null;
  const changed = src.lastError !== error || src.lastErrorKind !== k;
  src.lastError = error;
  src.lastErrorKind = k;
  if (!error) src.lastSync = nowIso();
  if (changed) save('calendars');
  else saveLater();
  return changed;
}

interface Dated {
  start: string;
  end: string;
}

/** Termine, die den Zeitraum berühren */
export const inRange = <T extends Dated>(events: readonly T[], from: Date, to: Date): T[] =>
  events.filter((e) => Date.parse(e.end) >= +from && Date.parse(e.start) <= +to);

/** Quellen (Kalender-Link: Id, Konto: `Konto-Id\nKalender-Id`), von denen seit dem Start gar kein Stand vorliegt –
 *  ihre Termine fehlen ganz. Der Hinweis wartet dann nicht die Schonfrist ab (gleich nach einem Neustart zählte sonst
 *  der gespeicherte „zuletzt geladen“-Zeitpunkt von vorher, und der Kalender fehlte bis zu 2 Std. unbemerkt). */
const absent = new Set<string>();
/** Stand liegt (wieder) vor */
export const markLoaded = (key: string) => void absent.delete(key);
/** Fehlt von dieser Quelle (bzw. einem Kalender dieses Kontos) gerade jeder Stand? */
export const isAbsent = (id: string) => absent.has(id) || [...absent].some((k) => k.startsWith(`${id}\n`));
/** Nur für Tests */
export const resetAbsent = () => absent.clear();

/** Letzter guter Stand einer Quelle, die gerade nicht antwortet. Deckt er den gefragten Zeitraum nicht ganz ab (kein Stand,
 *  oder nur das Abgleich-Fenster, gefragt ist aber z. B. ein Jahr), kommt die Quelle in `missing` – sonst fehlten ihre
 *  Termine dort still (Erinnerungen, Urlaubsplanung, Suche). `span` fehlt = der Stand gilt für jeden Zeitraum. */
export function lastGood<T extends Dated>(
  old: { events: readonly T[]; span?: { from: number; to: number } } | undefined,
  from: Date,
  to: Date,
  name: string,
  missing?: string[],
  key?: string,
): T[] {
  if (!old && key) absent.add(key);
  if (!old || (old.span && (old.span.from > +from || old.span.to < +to))) missing?.push(name);
  return old ? inRange(old.events, from, to) : [];
}
