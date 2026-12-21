// Abruf bei OpenHolidays (simuliert): Weiterleitung nur innerhalb des Dienstes, sonst Fehler mit Status.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const request = vi.fn();
vi.mock('./net.ts', () => ({ request }));
const { fetchJson, parseOpenHolidays } = await import('./openHolidays.ts');

beforeEach(() => request.mockReset());

describe('fetchJson', () => {
  it('liefert die Antwort als JSON und fragt für Deutschland auf Deutsch', async () => {
    request.mockResolvedValue({ status: 200, body: '[1]' });
    expect(await fetchJson('PublicHolidays', { validFrom: '2026-01-01' })).toEqual([1]);
    const u = request.mock.calls[0]![0] as URL;
    expect(u.searchParams.get('countryIsoCode')).toBe('DE');
    expect(u.searchParams.get('validFrom')).toBe('2026-01-01');
  });
  it('folgt einer Weiterleitung innerhalb von openholidaysapi.org', async () => {
    request
      .mockResolvedValueOnce({ status: 301, body: '', location: 'https://api.openholidaysapi.org/neu' })
      .mockResolvedValueOnce({ status: 200, body: '{}' });
    expect(await fetchJson('SchoolHolidays', {})).toEqual({});
    expect(String(request.mock.calls[1]![0])).toBe('https://api.openholidaysapi.org/neu');
  });
  it.each([
    'https://boese.example/x',
    'http://openholidaysapi.org/x',
    'https://boeseopenholidaysapi.org/x',
    'https://openholidaysapi.org.boese.example/x',
  ])('folgt nicht nach %s', async (location) => {
    request.mockResolvedValue({ status: 302, body: '', location });
    await expect(fetchJson('PublicHolidays', {})).rejects.toMatchObject({ message: 'OpenHolidays: HTTP 302', status: 302 });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it('Oberflächen-Tests (KOMPASS_E2E=1) fragen nie nach – Ergebnis unabhängig von echten Ferien', async () => {
    vi.stubEnv('KOMPASS_E2E', '1');
    try {
      await expect(fetchJson('SchoolHolidays', {})).rejects.toThrow('abgeschaltet');
      expect(request).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it('Fehler ohne Weiterleitung nennt den Status, endlose Weiterleitungen brechen ab', async () => {
    request.mockResolvedValue({ status: 503, body: '' });
    await expect(fetchJson('PublicHolidays', {})).rejects.toMatchObject({ status: 503 });
    request.mockResolvedValue({ status: 301, body: '', location: 'https://openholidaysapi.org/kreis' });
    await expect(fetchJson('PublicHolidays', {})).rejects.toThrow('zu viele Weiterleitungen');
  });
});

describe('parseOpenHolidays', () => {
  it('nimmt nur Gültiges fürs Bundesland; Name als Text oder Liste, sonst Ersatzname', () => {
    const json = [
      { startDate: '2026-07-09', endDate: '2026-08-22', name: 'Sommerferien', nationwide: true },
      { startDate: '2026-10-31', endDate: '2026-10-31', name: [], subdivisions: [{ code: 'DE-BB' }] },
      { startDate: '2026-08-08', endDate: '2026-08-08', name: 'Nur eine Gemeinde', nationwide: true, regionalScope: 'Local' },
      { startDate: 'kaputt', endDate: '2026-08-08', name: 'x', nationwide: true },
      { startDate: '2026-03-08', endDate: '2026-03-08', name: 'Anderes Land', subdivisions: [{ code: 'DE-BE' }] },
    ];
    expect(parseOpenHolidays(json, 'school', 'BB')).toEqual([
      { start: '2026-07-09', end: '2026-08-22', name: 'Sommerferien', kind: 'school' },
      { start: '2026-10-31', end: '2026-10-31', name: 'Schulferien', kind: 'school' },
    ]);
    expect(parseOpenHolidays([{ startDate: '2026-10-31', endDate: '2026-10-31', nationwide: true }], 'public', 'BB')[0]!.name).toBe(
      'Feiertag',
    );
    expect(() => parseOpenHolidays({}, 'public', 'BB')).toThrow('unerwartete Antwort');
  });
});
