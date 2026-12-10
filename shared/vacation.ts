// Urlaubsansicht (rein): ein Jahr auf einen Blick – Urlaube, Schulferien, Feiertage, Geburtstage – und Tipps zum Planen
// (Brückentage, Schulferien ohne Urlaub). Alle Tage als YYYY-MM-DD; Ganztags-Enden sind ausschließlich (wie im Kalender).
import { isTrip } from './business.ts';
import { isSchoolHoliday } from './holidays.ts';
import type { CalendarEvent } from './types.ts';
import { addDay, localDay, weekday } from './zone.ts';

type Ev = Pick<CalendarEvent, 'title' | 'start' | 'end' | 'allDay' | 'origin' | 'memberIds' | 'local' | 'calendarName'>;

const own = (e: Ev) => e.allDay && e.origin !== 'holiday' && e.origin !== 'birthday';
/** Kita zu = Ganztags-Termin wie „Kita geschlossen“, „Kita Schließzeit“, „Betriebsferien Kita“ */
export const isKitaClosed = (e: Ev) => own(e) && KITA.test(e.title) && CLOSED.test(e.title);
/** Kita-Wörter; „Hort“ nur als eigenes Wort bzw. Wortanfang (nicht „Shorts“, „Kohorte“) */
const KITA = /kita|krippe|kindergarten|(^|[^a-zäöüß])hort/i;
/** „zu“ nur als „geschlossen“ – nicht als Richtung („Ausflug zu den Bauern“, „zu Oma“) */
const CLOSED = /geschlossen|schlie(ß|ss)|betriebsferien|\bzu\b(?!\s+(den|der|dem|die|das|ein|eine|einem|einer|oma|opa|hause|besuch)\b)/i;
/** Urlaub = eigener Termin mit Häkchen „Urlaub“ – oder ein Ganztags-Termin mit „Urlaub“ im Titel (z. B. aus Google) –
 *  oder „frei“ im Titel eines Ganztags-Termins für eine Person („Nutzer 1 frei“; nicht „Kita frei“/„schulfrei“) */
export const isVacation = (e: Ev) =>
  Boolean(e.local?.vacation) || (own(e) && !isKitaClosed(e) && (/urlaub/i.test(e.title)
    || (e.memberIds.length > 0 && /(^|[\s,(–-])frei([\s,).!–-]|$)/i.test(e.title) && !KITA.test(e.title) && !NOT_OFF.test(e.title))));
/** „frei“, das kein freier Tag ist: Eintritt frei, schulfrei, Parkplatz frei, Weg frei … */
const NOT_OFF = /schul|eintritt|zutritt|kostenlos|parkplatz|platz frei|bahn frei|weg frei|termin(e)? frei/i;

/** Gemeinsam = für die ganze Familie (niemand gewählt) oder für mindestens zwei Personen */
export const isShared = (e: Pick<CalendarEvent, 'memberIds'>) => e.memberIds.length !== 1;

/** Zeitzone dieses Geräts (Urlaubsansicht und Countdown laufen in der App) */
const hereTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
/** Erster Ortstag eines Termins (mit Uhrzeit steht er in Weltzeit – 0:30 Uhr wäre sonst noch der Vortag) */
export const firstDay = (e: Pick<CalendarEvent, 'start' | 'allDay'>, tz = hereTz()) => (e.allDay ? e.start.slice(0, 10) : localDay(Date.parse(e.start), tz));

/** Tage, die ein Termin abdeckt (Ganztags: Ende ausschließlich; mit Uhrzeit: jeder berührte Ortstag, Ende um 0:00 zählt nicht) */
export function daysOf(e: Pick<CalendarEvent, 'start' | 'end' | 'allDay'>, tz = hereTz()): string[] {
  const first = firstDay(e, tz);
  const last = e.allDay ? addDay(e.end.slice(0, 10), -1) : localDay(Math.max(Date.parse(e.start), Date.parse(e.end) - 1), tz);
  const out: string[] = [];
  for (let d = first; d <= last && out.length < 400; d = addDay(d, 1)) out.push(d);
  return out.length ? out : [first];
}

export interface PlanDay {
  weekend: boolean;
  /** Name des gesetzlichen Feiertags */
  holiday?: string;
  /** Name der Schulferien */
  school?: string;
  /** Kita geschlossen (Titel des Termins) */
  kita?: string;
  vacation: { title: string; shared: boolean; memberIds: string[] }[];
  /** Dienstreisen (Tagung, Kongress …): diese Personen sind nicht da – auch wenn Urlaub eingetragen ist */
  away: { title: string; memberIds: string[] }[];
  birthdays: string[];
}

const strip = (t: string) => t.replace(/^[🎒🎉🎂]\s*/u, '');

/** Jeder Tag im Zeitraum [from, to] mit allem, was für die Planung zählt */
export function planDays(events: Ev[], from: string, to: string): Map<string, PlanDay> {
  const map = new Map<string, PlanDay>();
  for (let d = from; d <= to; d = addDay(d, 1)) map.set(d, { weekend: weekday(d) >= 6, vacation: [], away: [], birthdays: [] });
  for (const e of events) {
    const vac = isVacation(e);
    if (isTrip(e)) { for (const d of daysOf(e)) map.get(d)?.away.push({ title: e.title, memberIds: e.memberIds }); continue; }
    if (isKitaClosed(e)) { for (const d of daysOf(e)) { const p = map.get(d); if (p) p.kita ??= strip(e.title); } continue; }
    if (!vac && e.origin !== 'holiday' && e.origin !== 'birthday') continue;
    for (const d of daysOf(e)) {
      const p = map.get(d);
      if (!p) continue;
      if (vac) p.vacation.push({ title: e.title, shared: isShared(e), memberIds: e.memberIds });
      else if (e.origin === 'birthday') p.birthdays.push(strip(e.title));
      else if (isSchoolHoliday(e)) p.school ??= strip(e.title);
      else p.holiday ??= strip(e.title);
    }
  }
  return map;
}

/** Frei ohne Urlaubstag: Wochenende oder Feiertag */
const off = (p: PlanDay) => p.weekend || Boolean(p.holiday);

export interface Bridge {
  /** Urlaubstage, die man nehmen müsste */
  take: string[];
  /** frei am Stück: von – bis */
  from: string; to: string; total: number;
  /** Anlass, z. B. „Christi Himmelfahrt“ */
  reason: string;
  /** Kinder haben an den Urlaubstagen ohnehin Schulferien */
  inSchoolHolidays: boolean;
}

/** Brückentage: 1–2 Arbeitstage zwischen freien Tagen (mit mindestens einem Feiertag) ⇒ mindestens 4 Tage am Stück frei */
export function bridges(days: Map<string, PlanDay>): Bridge[] {
  const keys = [...days.keys()];
  const out: Bridge[] = [];
  for (let i = 0; i < keys.length; i++) {
    const p = days.get(keys[i]!)!;
    if (off(p) || i === 0 || !off(days.get(keys[i - 1]!)!)) continue; // Beginn einer Lücke nach freien Tagen
    let j = i;
    while (j < keys.length && !off(days.get(keys[j]!)!)) j++;
    const take = keys.slice(i, j);
    if (take.length > 2 || j >= keys.length) continue;
    let a = i - 1; while (a > 0 && off(days.get(keys[a - 1]!)!)) a--;
    let b = j; while (b + 1 < keys.length && off(days.get(keys[b + 1]!)!)) b++;
    const span = keys.slice(a, b + 1);
    const reason = span.map((k) => days.get(k)!.holiday).find(Boolean);
    if (!reason || span.length < 4) continue; // nur Wochenende drumherum: kein Brückentag
    if (take.every((k) => days.get(k)!.vacation.length)) continue; // schon Urlaub eingetragen
    out.push({ take, from: keys[a]!, to: keys[b]!, total: span.length, reason, inSchoolHolidays: take.every((k) => days.get(k)!.school) });
  }
  return out;
}

export interface Block {
  name: string; from: string; to: string; workdays: number; covered: number; /** Kita-Schließzeit statt Schulferien */ kita?: boolean;
  /** Schulferien, während das Kind noch in die Kita geht: nur zur Übersicht, ohne Betreuung */ info?: boolean;
}

/** Schulferien (oder mit by = 'kita' die Kita-Schließzeiten) als Abschnitte: wie viele Arbeitstage, wie viele davon mit (irgendeinem) Urlaub – hilft, Betreuung zu planen */
export function schoolBlocks(days: Map<string, PlanDay>, by: 'school' | 'kita' = 'school'): Block[] {
  const out: Block[] = [];
  let cur: Block | null = null;
  for (const [d, p] of days) {
    const name = p[by];
    if (!name) { cur = null; continue; }
    if (!cur || cur.name !== name || addDay(cur.to, 1) !== d) out.push((cur = { name, from: d, to: d, workdays: 0, covered: 0, ...(by === 'kita' ? { kita: true } : {}) }));
    cur.to = d;
    if (!off(p)) { cur.workdays++; if (p.vacation.length) cur.covered++; }
  }
  return out;
}

/** Betreuung planen: Kita-Schließzeiten und Schulferien. Schulferien, die nicht nach der letzten Schließzeit beginnen
 *  (Kind geht noch in die Kita), bleiben zur Übersicht stehen (info, „Kita offen“), zählen aber nicht – außer sie
 *  überschneiden sich mit einer Schließzeit, dann fehlen sie. kitaUntil = letzter bekannter
 *  Schließtag auch hinter dem sichtbaren Zeitraum – sonst hinge das Ergebnis vom Blättern ab. */
export function careBlocks(kita: Block[], school: Block[], kitaUntil = ''): Block[] {
  const last = kita.reduce((a, b) => (b.to > a ? b.to : a), kitaUntil);
  // Übersichts-Ferien, die eine Schließzeit berühren, fehlen: dort ist die Kita zu, das zeigt schon deren Karte
  const touchesKita = (s: Block) => kita.some((k) => k.from <= s.to && k.to >= s.from);
  const info = school.filter((s) => s.from <= last && !touchesKita(s)).map((s) => ({ ...s, info: true }));
  return [...kita, ...info, ...school.filter((s) => s.from > last)].sort((a, b) => a.from.localeCompare(b.from));
}

/** Letzter Tag mit „Kita geschlossen“ unter den Terminen ('' = keiner) */
export function lastKitaDay(events: Ev[]): string {
  return events.filter(isKitaClosed).flatMap((e) => daysOf(e)).reduce((a, d) => (d > a ? d : a), '');
}

export interface Trip { title: string; from: string; to: string; days: number; shared: boolean; memberIds: string[]; workdays: number }

/** Urlaube im Zeitraum (zusammengefasst je Termin) mit benötigten Urlaubstagen (Arbeitstage ohne Feiertage) */
export function trips(events: Ev[], days: Map<string, PlanDay>): Trip[] {
  return events.filter(isVacation).map((e) => {
    const ds = daysOf(e);
    const workdays = ds.filter((d) => { const p = days.get(d); return p ? !off(p) : weekday(d) <= 5; }).length;
    return { title: e.title, from: ds[0]!, to: ds[ds.length - 1]!, days: ds.length, shared: isShared(e), memberIds: e.memberIds, workdays };
  }).filter((t) => days.has(t.from) || days.has(t.to)).sort((a, b) => a.from.localeCompare(b.from));
}

/** Erster Tag von 12 Monaten ab dem Monat von `today` (YYYY-MM-DD), verschoben um `shift` Monate */
export function monthsFrom(today: string, shift: number): string[] {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)) - 1 + shift;
  return Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(y, m + i, 1)).toISOString().slice(0, 10));
}

/** Verplante Urlaubstage einer Person im Kalenderjahr: Arbeitstage (ohne Wochenende/Feiertage) mit Urlaub dieser Person
 *  oder der ganzen Familie. Überlappende Urlaube zählen je Tag nur einmal. events = Einträge des ganzen Jahres. */
export function vacationUsed(events: Ev[], memberId: string, year: number): number {
  let n = 0;
  for (const p of planDays(events, `${year}-01-01`, `${year}-12-31`).values()) {
    if (!off(p) && p.vacation.some((v) => v.memberIds.length === 0 || v.memberIds.includes(memberId))) n++;
  }
  return n;
}
