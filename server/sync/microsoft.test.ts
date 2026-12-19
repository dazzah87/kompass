// Outlook-Abgleich (Microsoft Graph) mit simuliertem Server: echte Konten sind in Tests nicht erreichbar.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SyncAccountPrivate } from '../../shared/types';
import { SyncError, type RemoteHandle } from './adapter';
import { microsoft } from './microsoft';

const acc = { id: 'a1', provider: 'microsoft', secret: { accessToken: 'tok' } } as SyncAccountPrivate;
const json = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
type Call = { url: string; method: string; body: Record<string, unknown> | null; headers: Record<string, string> };

function fakeGraph(answer: (url: string, method: string) => Response) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input),
        method = init?.method ?? 'GET';
      calls.push({
        url,
        method,
        body: init?.body ? JSON.parse(String(init.body)) : null,
        headers: (init?.headers ?? {}) as Record<string, string>,
      });
      return answer(url, method);
    }),
  );
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

const ev = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  subject: `Termin ${id}`,
  isAllDay: false,
  start: { dateTime: '2026-12-07T09:00:00.0000000' },
  end: { dateTime: '2026-12-07T10:00:00.0000000' },
  ...extra,
});
const handle = (p: Partial<RemoteHandle> = {}): RemoteHandle => ({
  id: 'occ1',
  recurring: true,
  start: '2026-12-07T09:00:00.000Z',
  allDay: false,
  ...p,
});
const write = {
  title: 'Fußball',
  start: '2026-12-07T15:00:00.000Z',
  end: '2026-12-07T16:30:00.000Z',
  allDay: false,
  repeat: 'weekly',
  repeatUntil: null,
} as const;

describe('Outlook: Kalenderliste', () => {
  it('Hauptkalender heißt „Hauptkalender“, nur beschreibbare sind an', async () => {
    fakeGraph(() =>
      json({
        value: [
          { id: 'c1', name: 'Kalender', canEdit: true, isDefaultCalendar: true },
          { id: 'c2', name: 'Feiertage in Deutschland', canEdit: false },
        ],
      }),
    );
    expect(await microsoft.calendars(acc)).toEqual([
      { id: 'c1', name: 'Hauptkalender', writable: true, enabled: true },
      { id: 'c2', name: 'Feiertage in Deutschland', writable: false, enabled: false },
    ]);
  });

  it('private Konten ohne Kalenderliste: Rückfall auf den Standardkalender', async () => {
    const calls = fakeGraph((url) =>
      url.includes('/me/calendars?') ? json({ error: { message: 'nicht erlaubt' } }, 403) : json({ id: 'std' }),
    );
    expect(await microsoft.calendars(acc)).toEqual([{ id: 'std', name: 'Hauptkalender', writable: true, enabled: true }]);
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(['/v1.0/me/calendars', '/v1.0/me/calendar']);
  });

  it('Kalenderliste bei Störung (503): Fehler statt stiller Ersatz durch den Hauptkalender', async () => {
    fakeGraph((url) => (url.includes('/me/calendars?') ? json({ error: { message: 'Störung' } }, 503) : json({ id: 'std' })));
    await expect(microsoft.calendars(acc)).rejects.toThrow('Störung');
  });
});

describe('Outlook: Termine lesen', () => {
  it('blättert über @odata.nextLink, lässt Abgesagtes weg, fragt in UTC', async () => {
    const calls = fakeGraph((url) =>
      url.startsWith('https://graph.microsoft.com/v1.0/next')
        ? json({ value: [ev('b'), ev('x', { isCancelled: true })] })
        : json({
            value: [ev('a', { type: 'occurrence', seriesMasterId: 's1' })],
            '@odata.nextLink': 'https://graph.microsoft.com/v1.0/next?page=2',
          }),
    );
    const list = await microsoft.list(acc, 'cal/1', new Date('2026-12-01T00:00:00Z'), new Date('2026-12-31T00:00:00Z'));
    expect(list.map((e) => e.id)).toEqual(['a', 'b']);
    expect(list.problem).toBeUndefined();
    expect(list[0]).toMatchObject({ seriesId: 's1', recurring: true, start: '2026-12-07T09:00:00.000Z' });
    expect(calls[0]!.url).toContain('/me/calendars/cal%2F1/calendarView?');
    expect(calls[0]!.headers.Prefer).toBe('outlook.timezone="UTC"');
    expect(calls[0]!.headers.Authorization).toBe('Bearer tok');
  });

  it('höchstens 10 Seiten, auch wenn Graph endlos weiterverweist', async () => {
    const calls = fakeGraph(() => json({ value: [], '@odata.nextLink': 'https://graph.microsoft.com/v1.0/next' }));
    const list = await microsoft.list(acc, 'c1', new Date(0), new Date(1));
    expect(calls).toHaveLength(10);
    expect(list.problem).toMatch(/zu groß/); // nicht still abgeschnitten: steht dann am Konto
  });

  it('folgt keiner Folgeseite außerhalb von Microsoft Graph (Zugangsschlüssel bliebe sonst nicht bei Microsoft)', async () => {
    const calls = fakeGraph(() => json({ value: [ev('a')], '@odata.nextLink': 'https://fremd.invalid/v1.0/next' }));
    await expect(microsoft.list(acc, 'c1', new Date(0), new Date(1))).rejects.toThrow(/Folgeseite/);
    expect(calls).toHaveLength(1);
  });
});

describe('Outlook: schreiben', () => {
  it('anlegen mit Serie und Schlüssel gegen Doppelanlage (transactionId)', async () => {
    const calls = fakeGraph(() => json({ id: 'neu' }, 201));
    await microsoft.create(acc, 'c1', write, 'key-1');
    expect(calls[0]).toMatchObject({ method: 'POST', url: 'https://graph.microsoft.com/v1.0/me/calendars/c1/events' });
    expect(calls[0]!.body).toMatchObject({
      subject: 'Fußball',
      transactionId: 'key-1',
      start: { dateTime: '2026-12-07T16:00:00', timeZone: 'W. Europe Standard Time' }, // Berliner Ortszeit
      recurrence: { pattern: { type: 'weekly', interval: 1, daysOfWeek: ['monday'] }, range: { type: 'noEnd', startDate: '2026-12-07' } },
    });
  });

  it('ändern schickt PATCH ohne Serienregel (nur dieses Vorkommen)', async () => {
    const calls = fakeGraph(() => json({}));
    await microsoft.update(acc, 'c1', handle(), { ...write, title: 'Fußball (Halle)' });
    const patch = calls.find((c) => c.method === 'PATCH')!;
    expect(patch).toMatchObject({ url: 'https://graph.microsoft.com/v1.0/me/events/occ1' });
    expect(patch.body).not.toHaveProperty('recurrence');
    expect(patch.body).toMatchObject({ subject: 'Fußball (Halle)' });
  });

  it('ändern ohne geänderte Notiz lässt den Inhalt stehen (Vorschau ist gekürzt, Teams-Link läge dahinter)', async () => {
    const preview = 'Einladung zum Elternabend … '.repeat(9).slice(0, 255);
    const calls = fakeGraph((_u, m) => json(m === 'GET' ? { bodyPreview: preview } : {}));
    await microsoft.update(acc, 'c1', handle(), { ...write, notes: preview });
    expect(calls.map((c) => c.method)).toEqual(['GET', 'PATCH']);
    expect(calls[1]!.body).not.toHaveProperty('body');
    // Gegenprobe: Notiz wirklich geändert ⇒ wird geschrieben
    const again = fakeGraph((_u, m) => json(m === 'GET' ? { bodyPreview: preview } : {}));
    await microsoft.update(acc, 'c1', handle(), { ...write, notes: 'Neue Notiz' });
    expect(again[1]!.body).toMatchObject({ body: { contentType: 'text', content: 'Neue Notiz' } });
  });

  it('löschen: „ganze Serie“ trifft die Serie, sonst nur das Vorkommen', async () => {
    const calls = fakeGraph(() => json(null, 204));
    await microsoft.remove(acc, 'c1', handle({ seriesId: 'serie1' }), 'series');
    await microsoft.remove(acc, 'c1', handle({ seriesId: 'serie1' }), 'one');
    expect(calls.map((c) => `${c.method} ${new URL(c.url).pathname}`)).toEqual([
      'DELETE /v1.0/me/events/serie1',
      'DELETE /v1.0/me/events/occ1',
    ]);
  });

  it('schon gelöscht (404) gilt als erledigt, andere Fehler kommen durch', async () => {
    fakeGraph(() => json({ error: { message: 'weg' } }, 404));
    await expect(microsoft.remove(acc, 'c1', handle(), 'one')).resolves.toBeUndefined();
    fakeGraph(() => json({ error: { message: 'Zugriff verweigert' } }, 403));
    await expect(microsoft.remove(acc, 'c1', handle(), 'one')).rejects.toBeInstanceOf(SyncError);
  });
});
