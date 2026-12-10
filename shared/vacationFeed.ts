// Seite „Planen“ (rein): alles, was ansteht, als eine Liste nach Datum – Ferien (mit Betreuung), Brückentage,
// Urlaube außerhalb der Ferien, Geburtstage – plus Kalenderwochen für die kleinen Kalender in den Karten.
import type { Bridge, Trip } from './vacation.ts';
import type { Care } from './vacationCare.ts';
import { addDay, mondayKey } from './zone.ts';

export type FeedItem =
  | { kind: 'care'; day: string; care: Care; trips: Trip[] }
  | { kind: 'bridge'; day: string; bridge: Bridge }
  | { kind: 'trip'; day: string; trip: Trip }
  | { kind: 'birthday'; day: string; names: string[] };

const overlaps = (t: Trip, c: Care) => t.from <= c.to && t.to >= c.from;

/** Nach Datum sortiert; Urlaube, die in Ferien fallen, stehen in deren Karte statt einzeln */
export function planFeed(cares: Care[], bridges: Bridge[], trips: Trip[], birthdays: [string, string[]][]): FeedItem[] {
  const items: FeedItem[] = [
    ...cares.map((c) => ({ kind: 'care' as const, day: c.from, care: c, trips: trips.filter((t) => overlaps(t, c)) })),
    ...bridges.map((b) => ({ kind: 'bridge' as const, day: b.take[0]!, bridge: b })),
    ...trips.filter((t) => !cares.some((c) => overlaps(t, c))).map((t) => ({ kind: 'trip' as const, day: t.from, trip: t })),
    ...birthdays.map(([day, names]) => ({ kind: 'birthday' as const, day, names })),
  ];
  return items.sort((a, b) => a.day.localeCompare(b.day));
}

/** Kalenderwochen (Mo–Fr bzw. Mo–So), die von – bis berühren; Tage außerhalb bleiben drin (die Karte blendet sie aus) */
export function weekRows(from: string, to: string, cols: 5 | 7): string[][] {
  const rows: string[][] = [];
  for (let mo = mondayKey(from); mo <= to; mo = addDay(mo, 7)) rows.push(Array.from({ length: cols }, (_, i) => addDay(mo, i)));
  return rows;
}

/** ISO-Kalenderwoche */
export function isoWeek(day: string): number {
  const th = addDay(mondayKey(day), 3);
  const jan1 = `${th.slice(0, 4)}-01-01`;
  return Math.floor((Date.parse(th) - Date.parse(jan1)) / 864e5 / 7) + 1;
}

const dmy = (d: string) => `${Number(d.slice(8))}.${Number(d.slice(5, 7))}.`;
/** Kurzname im Überblick: „Weihnachtsferien“ ⇒ „Weihnachten“; einzelne schulfreie Tage („Variabler Ferientag“) fehlen (null);
 *  Kita-Schließzeiten heißen nach ihrem Datum */
/** Kartentitel kurz halten: bei Kita-Schließzeiten „Kita-Schließtag“ (mehrere Tage „Kita-Schließzeit“) und der Anlass („Kita geschlossen (Jahreswechsel)“ ⇒ „Kita-Schließzeit · Jahreswechsel“), sonst der Name */
export function careTitle(c: Pick<Care, 'name' | 'from' | 'to'>, basis: 'school' | 'kita'): string {
  if (basis === 'school') return c.name;
  const inner = /\(([^)]+)\)/.exec(c.name)?.[1]?.trim();
  const rest = c.name.replace(/\b(kita|krippe|kindergarten|hort|geschlossen|schlie(ß|ss)\w*|betriebsferien|zu)\b/giu, '').replace(/[\s:,–-]+/g, ' ').trim();
  const kind = c.from === c.to ? 'Kita-Schließtag' : 'Kita-Schließzeit';
  const why = inner || rest;
  return why ? `${kind} · ${why}` : kind;
}

export function careLabel(c: Pick<Care, 'name' | 'from' | 'to'>, basis: 'school' | 'kita'): string | null {
  if (basis === 'kita') return c.from === c.to ? dmy(c.from) : `${dmy(c.from)}–${dmy(c.to)}`;
  if (!/ferien$/i.test(c.name)) return null;
  const base = c.name.replace(/ferien$/i, '');
  return ({ Weihnachts: 'Weihnachten', Oster: 'Ostern', Pfingst: 'Pfingsten' } as Record<string, string>)[base] ?? base;
}
