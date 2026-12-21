// Abruf und Auswertung der OpenHolidays API (openholidaysapi.org): nur Antworten, die ganz im Bundesland gelten.
import { plausibleSpan, type HolidayItem, type Region } from '../shared/holidays.ts';
import { isDateKey } from '../shared/dates.ts';
import { cleanText } from '../shared/text.ts';
import { request } from './net.ts';

const API = 'https://openholidaysapi.org';

interface ApiHoliday {
  startDate?: string;
  endDate?: string;
  name?: { language?: string; text?: string }[] | string;
  nationwide?: boolean;
  regionalScope?: string;
  subdivisions?: { code?: string }[];
}

/** Antwort von /PublicHolidays bzw. /SchoolHolidays -> eigene Eintraege (Ende inklusive). */
export function parseOpenHolidays(json: unknown, kind: HolidayItem['kind'], region: Region): HolidayItem[] {
  if (!Array.isArray(json)) throw new Error('OpenHolidays: unerwartete Antwort');
  return (json as ApiHoliday[]).flatMap((h) => {
    if (!isDateKey(h.startDate) || !isDateKey(h.endDate) || !plausibleSpan(h.startDate, h.endDate)) return [];
    // Nur was im ganzen Bundesland gilt (nicht z. B. ein Feiertag einzelner Gemeinden)
    const here = h.nationwide || (h.subdivisions ?? []).some((s) => s.code === `DE-${region}`);
    if (!here || h.regionalScope === 'Local') return [];
    const text = Array.isArray(h.name) ? (h.name.find((n) => n.language === 'DE') ?? h.name[0])?.text : h.name;
    const name = cleanText(text, 80) || (kind === 'school' ? 'Schulferien' : 'Feiertag');
    return [{ start: h.startDate, end: h.endDate, name, kind }];
  });
}

export async function fetchJson(path: string, params: Record<string, string>): Promise<unknown> {
  // Oberflächen-Tests laufen ohne echte Ferien: sonst hinge das Ergebnis vom Kalender ab (z. B. Weihnachtsferien in GitHub Actions)
  if (process.env.KOMPASS_E2E === '1') throw new Error('OpenHolidays: in Oberflächen-Tests abgeschaltet');
  let u = new URL(`${API}/${path}?${new URLSearchParams({ countryIsoCode: 'DE', languageIsoCode: 'DE', ...params })}`);
  for (let hop = 0; hop < 2; hop++) {
    const r = await request(u, { headers: { Accept: 'application/json' } });
    if (r.status === 200) return JSON.parse(r.body);
    const next = r.location ? new URL(r.location, u) : null;
    // Weiterleitung nur innerhalb von openholidaysapi.org folgen
    if (!next || !/(^|\.)openholidaysapi\.org$/.test(next.hostname) || next.protocol !== 'https:')
      throw Object.assign(new Error(`OpenHolidays: HTTP ${r.status}`), { status: r.status });
    u = next;
  }
  throw new Error('OpenHolidays: zu viele Weiterleitungen');
}
