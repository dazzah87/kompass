// Datum/Uhrzeit als deutscher Text mit den Mustern von date-fns („EEEE, d. MMMM“, „HH:mm“ …) – ohne dessen
// Sprachpaket im Startpaket: Monats- und Wochentagsnamen liefert der Browser (Intl), Zahlen setzen wir selbst.
// Abkürzungen wie bisher: „Mo.“, „Jan.“, „März“, „Juni“ (Test vergleicht mit date-fns).
import { getISOWeek } from 'date-fns';

const pad = (n: number) => String(n).padStart(2, '0');

let names: { day: string[]; month: string[] } | null = null;
/** Lange Namen einmal vom Browser holen (Sonntag = 0 wie getDay) */
function longNames() {
  if (!names) {
    const day = new Intl.DateTimeFormat('de-DE', { weekday: 'long' });
    const month = new Intl.DateTimeFormat('de-DE', { month: 'long' });
    names = {
      day: Array.from({ length: 7 }, (_, i) => day.format(new Date(2026, 0, 4 + i, 12))), // 4.1.2026 = Sonntag
      month: Array.from({ length: 12 }, (_, i) => month.format(new Date(2026, i, 15, 12))),
    };
  }
  return names;
}
/** „Januar“ ⇒ „Jan.“, kurze Namen bleiben („März“, „Mai“, „Juni“, „Juli“) */
const shortMonth = (m: string) => (m.length <= 4 ? m : `${m.slice(0, 3)}.`);

const TOKEN = /yyyy|MMMM|LLLL|MMM|MM|M|dd|d|EEEEEE|EEEE|EEE|EE|HH|mm|ss|I/g;

const PART: Record<string, (d: Date) => string> = {
  yyyy: (d) => String(d.getFullYear()),
  MMMM: (d) => longNames().month[d.getMonth()]!,
  LLLL: (d) => longNames().month[d.getMonth()]!,
  MMM: (d) => shortMonth(longNames().month[d.getMonth()]!),
  MM: (d) => pad(d.getMonth() + 1),
  M: (d) => String(d.getMonth() + 1),
  dd: (d) => pad(d.getDate()),
  d: (d) => String(d.getDate()),
  EEEEEE: (d) => longNames().day[d.getDay()]!.slice(0, 2),
  EEEE: (d) => longNames().day[d.getDay()]!,
  EEE: (d) => `${longNames().day[d.getDay()]!.slice(0, 2)}.`,
  EE: (d) => `${longNames().day[d.getDay()]!.slice(0, 2)}.`,
  HH: (d) => pad(d.getHours()),
  mm: (d) => pad(d.getMinutes()),
  ss: (d) => pad(d.getSeconds()),
  I: (d) => String(getISOWeek(d)),
};

/** Formatiert in Ortszeit des Geräts; unterstützt die oben genannten date-fns-Muster */
export const fmt = (d: Date, pattern: string) => pattern.replace(TOKEN, (t) => PART[t]!(d));

/** Tag als Schlüssel YYYY-MM-DD (Ortszeit) */
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
