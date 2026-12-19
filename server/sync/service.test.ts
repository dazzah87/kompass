// Ende-zu-Ende ueber die echte App mit simuliertem Google-Server (fetch wird ersetzt).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SyncAccountPrivate } from '../../shared/types';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, getDb } from '../store';
import { secretKey, unseal } from '../secretBox';
import { testApp } from '../test-utils';
import { clearCache, loadCalendars, pollOnce, remoteEvents } from './service';

let t: ReturnType<typeof testApp>;
let admin: string;
const DAY = 86400_000;
let googleEvents: object[];
const calls: { method: string; url: string; body?: unknown }[] = [];

function fakeGoogle(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input);
  const method = init?.method ?? 'GET';
  calls.push({
    method,
    url,
    body: init?.body && typeof init.body === 'string' && init.body.startsWith('{') ? JSON.parse(init.body) : init?.body,
  });
  const json = (status: number, data: unknown) => Promise.resolve(new Response(status === 204 ? null : JSON.stringify(data), { status }));
  if (url.startsWith('https://oauth2.googleapis.com/token')) return json(200, { access_token: 'neu', expires_in: 3600 });
  if (init?.headers && (init.headers as Record<string, string>).Authorization === 'Bearer abgelaufen')
    return json(401, { error: { message: 'expired' } });
  if (url.includes('/events?')) {
    // wie Google: nur Termine im gefragten Zeitraum (timeMin/timeMax)
    const q = new URL(url).searchParams;
    const lo = Date.parse(q.get('timeMin') ?? '1970-01-01'),
      hi = Date.parse(q.get('timeMax') ?? '2999-01-01');
    const at = (e: { start?: { dateTime?: string; date?: string } }) => Date.parse(e.start?.dateTime ?? e.start?.date ?? '');
    return json(200, {
      defaultReminders: [{ method: 'popup', minutes: 30 }],
      items: (googleEvents as { start?: { dateTime?: string; date?: string } }[]).filter((e) => at(e) >= lo && at(e) < hi),
    });
  }
  if (method === 'POST' || method === 'PATCH') return json(200, { id: 'neu' });
  if (method === 'DELETE') return json(204, null);
  return json(404, {});
}

const account = (over: Partial<SyncAccountPrivate> = {}): SyncAccountPrivate => ({
  id: 'acc1',
  memberId: 'm-2',
  provider: 'google',
  email: 'nutzer@gmail.com',
  defaultCalendarId: 'primary',
  lastSync: null,
  lastError: null,
  lastErrorKind: null,
  calendars: [
    { id: 'primary', name: 'Hauptkalender', enabled: true, writable: true },
    { id: 'feiertage', name: 'Feiertage', enabled: true, writable: false },
  ],
  secret: { accessToken: 'gueltig', refreshToken: 'r', expiresAt: Date.now() + 3600_000 },
  ...over,
});

beforeEach(async () => {
  t = testApp();
  admin = await t.setupAdmin();
  calls.length = 0;
  clearCache();
  googleEvents = [
    { id: 'g1', summary: 'Zahnarzt', start: { dateTime: '2026-12-04T09:00:00Z' }, end: { dateTime: '2026-12-04T10:00:00Z' } },
  ];
  vi.stubGlobal('fetch', vi.fn(fakeGoogle));
  getDb().accounts.push(account());
});
afterEach(() => vi.unstubAllGlobals());

const range = 'from=2026-12-01T00:00:00Z&to=2026-12-08T00:00:00Z';

describe('Sync mit Google (simuliert)', () => {
  it('zeigt Termine in der Farbe der Person, mit Verweis zum Bearbeiten', async () => {
    const r = await t.call('GET', `/events?${range}`, { cookie: admin });
    const e = r.json.find((x: { origin: string }) => x.origin === 'remote');
    expect(e).toMatchObject({ title: 'Zahnarzt', memberIds: ['m-2'], remote: { accountId: 'acc1', calendarId: 'primary', eventId: 'g1' } });
  });

  it('bringt die Google-Erinnerungen mit (Standard des Kalenders bzw. eigene)', async () => {
    googleEvents = [
      {
        id: 'g1',
        summary: 'Zahnarzt',
        start: { dateTime: '2026-12-04T09:00:00Z' },
        end: { dateTime: '2026-12-04T10:00:00Z' },
        reminders: { useDefault: true },
      },
      {
        id: 'g2',
        summary: 'Elternabend',
        start: { dateTime: '2026-12-05T17:00:00Z' },
        end: { dateTime: '2026-12-05T18:00:00Z' },
        reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 60 }] },
      },
      {
        id: 'g3',
        summary: 'Ohne',
        start: { dateTime: '2026-12-06T17:00:00Z' },
        end: { dateTime: '2026-12-06T18:00:00Z' },
        reminders: { useDefault: false },
      },
    ];
    const r = await t.call('GET', `/events?${range}`, { cookie: admin });
    const by = (id: string) => r.json.find((x: { id: string }) => x.id === `acc1:${id}`);
    expect(by('g1').reminders).toEqual([30]);
    expect(by('g2').reminders).toEqual([60]);
    expect(by('g3')).not.toHaveProperty('reminders');
  });
  it('neuer Termin landet im gewählten Google-Kalender (inkl. Serie)', async () => {
    const r = await t.call('POST', '/sync/events', {
      cookie: admin,
      body: {
        accountId: 'acc1',
        calendarId: 'primary',
        title: 'Training',
        start: '2026-12-07T16:00:00Z',
        end: '2026-12-07T17:00:00Z',
        repeat: 'weekly',
      },
    });
    expect(r.status).toBe(201);
    const post = calls.find((c) => c.method === 'POST' && c.url.includes('/calendars/primary/events'));
    expect(post?.body).toMatchObject({ summary: 'Training', recurrence: ['RRULE:FREQ=WEEKLY'] });
  });

  it('nochmal Speichern nach Zeitüberschreitung legt keinen zweiten Termin an (Google)', async () => {
    const ids = new Set<string>();
    let slow = true;
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'POST' && String(input).includes('/calendars/primary/events')) {
          const id = JSON.parse(String(init.body)).id as string;
          const dup = ids.has(id);
          ids.add(id); // Google legt an – die Antwort geht aber beim ersten Mal unterwegs verloren
          if (slow) {
            slow = false;
            return Promise.reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' }));
          }
          if (dup)
            return Promise.resolve(
              new Response(JSON.stringify({ error: { message: 'The requested identifier already exists.' } }), { status: 409 }),
            );
        }
        if (init?.method === 'PATCH' && [...ids].some((id) => String(input).endsWith(`/events/${id}`))) {
          calls.push({ method: 'PATCH', url: String(input), body: JSON.parse(String(init.body)) });
          return Promise.resolve(new Response('{}', { status: 200 }));
        }
        return fakeGoogle(input, init);
      }),
    );
    const body = {
      accountId: 'acc1',
      calendarId: 'primary',
      title: 'Training',
      start: '2026-12-07T16:00:00Z',
      end: '2026-12-07T17:00:00Z',
      writeId: 'formular-1234567890ab',
    };
    const first = await t.call('POST', '/sync/events', { cookie: admin, body });
    expect(first.status).toBe(502);
    expect(first.json.error).toMatch(/noch einmal speichern/);
    expect((await t.call('POST', '/sync/events', { cookie: admin, body })).status).toBe(201);
    expect(ids.size).toBe(1); // ein Termin, nicht zwei
    expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({ summary: 'Training' }); // auf den Stand des Formulars gebracht
    expect([...ids][0]).toMatch(/^[0-9a-f]{64}$/); // Googles erlaubte Zeichen (base32hex)
  });

  it('Termin kam trotz Zeitüberschreitung an: steht sofort im Kalender (kein zweites Anlegen in neuem Formular)', async () => {
    expect((await t.call('GET', `/events?${range}`, { cookie: admin })).json.some((e: { title: string }) => e.title === 'Training')).toBe(
      false,
    );
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'POST' && String(input).includes('/calendars/primary/events')) {
          googleEvents.push({
            id: 'neu1',
            summary: 'Training',
            start: { dateTime: '2026-12-05T16:00:00Z' },
            end: { dateTime: '2026-12-05T17:00:00Z' },
          });
          return Promise.reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' })); // angekommen, Antwort verloren
        }
        return fakeGoogle(input, init);
      }),
    );
    const body = {
      accountId: 'acc1',
      calendarId: 'primary',
      title: 'Training',
      start: '2026-12-05T16:00:00Z',
      end: '2026-12-05T17:00:00Z',
      writeId: 'formular-1234567890ab',
    };
    const r = await t.call('POST', '/sync/events', { cookie: admin, body });
    expect(r.json.error).toMatch(/vielleicht ist der Termin schon da/);
    expect(r.json.error).not.toMatch(/Minute/);
    expect((await t.call('GET', `/events?${range}`, { cookie: admin })).json.some((e: { title: string }) => e.title === 'Training')).toBe(
      true,
    );
  });

  it('Anbieter fällt ganz aus: nach fehlgeschlagenem Speichern bleiben die bekannten Termine sichtbar', async () => {
    expect((await t.call('GET', `/events?${range}`, { cookie: admin })).json.some((e: { title: string }) => e.title === 'Zahnarzt')).toBe(
      true,
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' }))),
    );
    const body = {
      accountId: 'acc1',
      calendarId: 'primary',
      title: 'Training',
      start: '2026-12-05T16:00:00Z',
      end: '2026-12-05T17:00:00Z',
      writeId: 'formular-1234567890ab',
    };
    expect((await t.call('POST', '/sync/events', { cookie: admin, body })).status).toBe(502);
    expect((await t.call('GET', `/events?${range}`, { cookie: admin })).json.some((e: { title: string }) => e.title === 'Zahnarzt')).toBe(
      true,
    );
  });

  it('Netzfehler nach Verbinden/Neu laden: kein „neuer Versuch in 1 Minute“ (da wiederholt nichts)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('fetch failed'))),
    );
    const r = await t.call('POST', '/sync/accounts/acc1/refresh', { cookie: admin });
    expect(r.json.error).toMatch(/noch einmal versuchen/);
    expect(r.json.error).not.toMatch(/Minute/);
  });

  it('zweites Löschen eines schon gelöschten Google-Termins (410) gilt als erledigt', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
        init?.method === 'DELETE'
          ? Promise.resolve(new Response(JSON.stringify({ error: { message: 'Resource has been deleted' } }), { status: 410 }))
          : fakeGoogle(input, init),
      ),
    );
    const ref = { accountId: 'acc1', calendarId: 'primary', eventId: 'g1', recurring: false };
    expect(
      (await t.call('POST', '/sync/events/delete', { cookie: admin, body: { ref, scope: 'one', start: '2026-12-04T09:00:00Z' } })).status,
    ).toBe(200);
  });

  it('nur Eltern dürfen Online-Kalender ändern, das Wand-Display nicht', async () => {
    const { cookie: wall } = await t.userCookie(admin, 'wand', 'display');
    const ev = { title: 'x', start: '2026-12-07T16:00:00Z', end: '2026-12-07T17:00:00Z' };
    const ref = { accountId: 'acc1', calendarId: 'primary', eventId: 'g1', recurring: false };
    expect((await t.call('POST', '/sync/events', { cookie: wall, body: { accountId: 'acc1', calendarId: 'primary', ...ev } })).status).toBe(
      403,
    );
    expect((await t.call('PATCH', '/sync/events', { cookie: wall, body: { ref, ...ev } })).status).toBe(403);
    expect((await t.call('POST', '/sync/events/delete', { cookie: wall, body: { ref, scope: 'one', start: ev.start } })).status).toBe(403);
    expect(calls.filter((c) => c.method !== 'GET')).toHaveLength(0);
  });

  it('schreibt nicht in schreibgeschützte Kalender und nicht in fremde Konten', async () => {
    const ev = { title: 'x', start: '2026-12-07T16:00:00Z', end: '2026-12-07T17:00:00Z' };
    expect(
      (await t.call('POST', '/sync/events', { cookie: admin, body: { accountId: 'acc1', calendarId: 'feiertage', ...ev } })).status,
    ).toBe(403);
    expect(
      (await t.call('POST', '/sync/events', { cookie: admin, body: { accountId: 'gibts-nicht', calendarId: 'primary', ...ev } })).status,
    ).toBe(404);
  });

  it('löscht ein Vorkommen oder die ganze Serie', async () => {
    const ref = { accountId: 'acc1', calendarId: 'primary', eventId: 'b_20261207', seriesId: 'b', recurring: true };
    await t.call('POST', '/sync/events/delete', { cookie: admin, body: { ref, scope: 'one', start: '2026-12-07T16:00:00Z' } });
    await t.call('POST', '/sync/events/delete', { cookie: admin, body: { ref, scope: 'series', start: '2026-12-07T16:00:00Z' } });
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.url.split('/').pop())).toEqual(['b_20261207', 'b']);
  });

  it('erneuert abgelaufene Tokens automatisch', async () => {
    getDb().accounts[0]!.secret = { accessToken: 'abgelaufen', refreshToken: 'r', expiresAt: Date.now() - 1 };
    await new Promise((r) => setTimeout(r, 400)); // ausstehendes Speichern aus dem Test-Aufbau abwarten
    await t.call('GET', `/events?${range}`, { cookie: admin });
    // zwei Kalender laden parallel, erneuert wird trotzdem nur einmal
    expect(calls.filter((c) => c.url.startsWith('https://oauth2.googleapis.com/token'))).toHaveLength(1);
    expect(getDb().accounts[0]!.secret.accessToken).toBe('neu');
    // und dauerhaft gespeichert (ueberlebt einen Neustart)
    await new Promise((r) => setTimeout(r, 400)); // Speichern ist um 300 ms verzoegert
    const onDisk = readFileSync(join(DATA_DIR, 'db.json'), 'utf8');
    expect(onDisk).not.toMatch(/accessToken/); // nur verschlüsselt auf der Platte (server/secretBox.ts)
    expect(unseal(JSON.parse(onDisk).accounts[0].secret, secretKey(DATA_DIR)).accessToken).toBe('neu');
  });

  it('Abgleich erkennt Änderungen von außen (z. B. am Handy eingetragen)', async () => {
    await pollOnce();
    expect(await pollOnce()).toBe(false);
    // relativ zu heute: ein festes Datum fällt irgendwann aus dem Abgleich-Fenster (rund um jetzt) heraus
    const soon = new Date(Date.now() + 3 * DAY).toISOString().slice(0, 10);
    googleEvents = [...googleEvents, { id: 'g2', summary: 'Neu vom Handy', start: { date: soon }, end: { date: soon } }];
    expect(await pollOnce()).toBe(true);
  });

  it('gibt Zugangsdaten nie heraus und zählt Konten zum 5er-Limit', async () => {
    const list = await t.call('GET', '/sync/accounts', { cookie: admin });
    expect(JSON.stringify(list.json)).not.toMatch(/gueltig|refreshToken|secret/);
    const exp = await t.call('GET', '/admin/export', { cookie: admin });
    expect(JSON.stringify(exp.json)).not.toMatch(/gueltig|"secret"/);
    for (let i = 0; i < 4; i++)
      await t.call('POST', '/calendars', {
        cookie: admin,
        body: { provider: 'ics', url: `https://example.org/${i}.ics`, memberId: 'm-2' },
      });
    expect(
      (await t.call('POST', '/calendars', { cookie: admin, body: { provider: 'ics', url: 'https://example.org/x.ics', memberId: 'm-2' } }))
        .status,
    ).toBe(400);
  });

  it('Person löschen trennt auch ihre Konten', async () => {
    await t.call('DELETE', '/members/m-2', { cookie: admin });
    expect(getDb().accounts).toHaveLength(0);
  });

  it('Zugang vom Anbieter abgelehnt (401), obwohl er noch gültig schien: einmal erneuern und wiederholen', async () => {
    getDb().accounts[0]!.secret = { accessToken: 'abgelaufen', refreshToken: 'r', expiresAt: Date.now() + 3600_000 };
    const ev = await remoteEvents(new Date('2026-12-01'), new Date('2026-12-08'));
    expect(ev.map((e) => e.title)).toContain('Zahnarzt');
    expect(calls.filter((c) => c.url.startsWith('https://oauth2.googleapis.com/token'))).toHaveLength(1);
  });

  it('ein kaputtes Konto blockiert die anderen nicht; Fehler wird gemeldet und verschwindet wieder', async () => {
    getDb().accounts.push(
      account({
        id: 'acc2',
        memberId: null,
        email: 'kaputt@gmail.com',
        calendars: [{ id: 'k', name: 'Schule', enabled: true, writable: true }],
      }),
    );
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
        String(input).includes('/calendars/k/') ? Promise.resolve(new Response('{}', { status: 500 })) : fakeGoogle(input, init),
      ),
    );
    const ev = await remoteEvents(new Date('2026-12-01'), new Date('2026-12-08'));
    expect(new Set(ev.map((e) => e.title))).toEqual(new Set(['Zahnarzt'])); // die anderen kommen trotzdem
    expect(ev[0]).toMatchObject({ memberIds: ['m-2'], calendarName: 'nutzer@gmail.com' });
    const broken = getDb().accounts.find((a) => a.id === 'acc2')!;
    expect(broken.lastError).toBeTruthy();
    await pollOnce(); // auch der Abgleich meldet den Fehler, statt abzubrechen
    expect(broken.lastError).toBeTruthy();
    vi.stubGlobal('fetch', vi.fn(fakeGoogle));
    clearCache('acc2');
    const again = await remoteEvents(new Date('2026-12-01'), new Date('2026-12-08'));
    expect(broken.lastError).toBeNull();
    // Termin aus einem Neben-Kalender: „Konto · Kalender“, ohne Person
    expect(again.find((e) => e.calendarId === 'k')).toMatchObject({ calendarName: 'kaputt@gmail.com · Schule', memberIds: [] });
  });

  it('ein kaputter und ein guter Kalender im selben Konto: Fehler bleibt stehen, statt bei jedem Abgleich zu flackern', async () => {
    const acc = getDb().accounts[0]!;
    acc.calendars = [
      { id: 'k', name: 'Schule', enabled: true, writable: true },
      { id: 'primary', name: 'Hauptkalender', enabled: true, writable: true },
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
        String(input).includes('/calendars/k/') ? Promise.resolve(new Response('{}', { status: 500 })) : fakeGoogle(input, init),
      ),
    );
    await pollOnce();
    expect(acc.lastError).toBeTruthy();
    const ev = await remoteEvents(new Date('2026-12-01'), new Date('2026-12-08'));
    expect(ev.map((e) => e.title)).toContain('Zahnarzt'); // der gute Kalender kommt trotzdem
    expect(acc.lastError).toBeTruthy();
  });

  it('Abgleich meldet Fehler, Kalender-Abruf aus dem Zwischenspeicher löscht ihn nicht wieder (kein Flackern)', async () => {
    const acc = getDb().accounts[0]!;
    await remoteEvents(new Date('2026-12-01'), new Date('2026-12-08')); // füllt den Zwischenspeicher
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('{}', { status: 503 }))),
    );
    await pollOnce();
    expect(acc.lastError).toBeTruthy();
    const ev = await remoteEvents(new Date('2026-12-01'), new Date('2026-12-08')); // Treffer im Zwischenspeicher, kein neuer Abruf
    expect(ev.map((e) => e.title)).toContain('Zahnarzt');
    expect(acc.lastError).toBeTruthy();
    vi.stubGlobal('fetch', vi.fn(fakeGoogle));
    await pollOnce(); // noch in der Pause (503) ⇒ keine Abfrage, Fehler bleibt
    expect(acc.lastError).toBeTruthy();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3 * 60_000);
    try {
      await pollOnce(); // erst ein echter erfolgreicher Abruf nimmt den Fehler weg
      expect(acc.lastError).toBeNull();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('Anbieter bremst (429): Pause statt Abfrage jede Minute, Retry-After zählt, danach wieder normal', async () => {
    const acc = getDb().accounts[0]!;
    acc.calendars = [acc.calendars[0]!];
    await remoteEvents(new Date('2026-12-01'), new Date('2026-12-08'));
    const throttled = vi.fn(() =>
      Promise.resolve(new Response('{"error":{"message":"Rate Limit Exceeded"}}', { status: 429, headers: { 'Retry-After': '300' } })),
    );
    vi.stubGlobal('fetch', throttled);
    const t0 = Date.now();
    const at = vi.spyOn(Date, 'now');
    try {
      at.mockReturnValue(t0);
      await pollOnce();
      expect(throttled).toHaveBeenCalledTimes(1);
      expect(acc.lastError).toMatch(/^Anbieter bremst gerade zu viele Abfragen – Kompass pausiert den Abgleich bis \d\d:\d\d Uhr$/);
      const msg = acc.lastError;
      for (const min of [1, 2, 3, 4]) {
        at.mockReturnValue(t0 + min * 60_000);
        await pollOnce();
      }
      expect(throttled).toHaveBeenCalledTimes(1); // 5 Min. Pause (Retry-After) – keine weiteren Abfragen
      expect(acc.lastError).toBe(msg); // gleiche Meldung, kein Speichern/Neuladen jede Minute
      at.mockReturnValue(t0 + 4 * 60_000);
      const ev = await remoteEvents(new Date('2026-12-01'), new Date('2026-12-08'));
      expect(ev.map((e) => e.title)).toContain('Zahnarzt'); // letzter Stand bleibt sichtbar
      expect(throttled).toHaveBeenCalledTimes(1);
      vi.stubGlobal('fetch', vi.fn(fakeGoogle));
      at.mockReturnValue(t0 + 5 * 60_000);
      await pollOnce();
      expect(acc.lastError).toBeNull();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('Anbieter kurz gestört: letzter guter Stand bleibt sichtbar, Fehler steht am Konto', async () => {
    const acc = getDb().accounts[0]!;
    await remoteEvents(new Date('2026-12-01'), new Date('2026-12-08'));
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('{}', { status: 503 }))),
    );
    const later = Date.now() + 10 * 60_000; // Zwischenspeicher abgelaufen ⇒ es wird neu gefragt
    vi.spyOn(Date, 'now').mockReturnValue(later);
    try {
      const ev = await remoteEvents(new Date('2026-12-01'), new Date('2026-12-08'));
      expect(ev.map((e) => e.title)).toContain('Zahnarzt');
      expect(acc.lastError).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('Anbieter gestört, gefragt ist mehr als der letzte Stand (z. B. ein Jahr): Termine bleiben, der Kalender gilt als fehlend', async () => {
    await remoteEvents(new Date('2026-12-01'), new Date('2026-12-08'));
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('{}', { status: 503 }))),
    );
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 10 * 60_000);
    try {
      const week: string[] = [];
      expect((await remoteEvents(new Date('2026-12-01'), new Date('2026-12-08'), week)).map((e) => e.title)).toContain('Zahnarzt');
      expect(week).toEqual([]); // Woche ist ganz im letzten Stand
      const year: string[] = [];
      expect((await remoteEvents(new Date('2026-01-01'), new Date('2027-01-01'), year)).map((e) => e.title)).toContain('Zahnarzt');
      expect(year).toContain('nutzer@gmail.com (Hauptkalender)');
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('zwischengespeichert: zweiter Abruf im selben Zeitraum fragt Google nicht erneut', async () => {
    await remoteEvents(new Date('2026-12-01'), new Date('2026-12-08'));
    const n = calls.length;
    await remoteEvents(new Date('2026-12-02'), new Date('2026-12-05')); // liegt im schon geladenen Fenster
    expect(calls.length).toBe(n);
  });

  it('Kalenderliste neu laden: Auswahl bleibt, Standard-Kalender nur, wenn beschreibbar', async () => {
    const acc = getDb().accounts[0]!;
    acc.calendars[0]!.enabled = false;
    acc.defaultCalendarId = 'weg';
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
        String(input).includes('/calendarList')
          ? Promise.resolve(
              new Response(
                JSON.stringify({
                  items: [
                    { id: 'primary', summary: 'nutzer@gmail.com', primary: true, accessRole: 'owner' },
                    { id: 'familie', summary: 'Familie', accessRole: 'owner' },
                    { id: 'feiertage', summary: 'Feiertage', accessRole: 'reader' },
                  ],
                }),
                { status: 200 },
              ),
            )
          : fakeGoogle(input, init),
      ),
    );
    await loadCalendars(acc);
    expect(acc.calendars.find((c) => c.id === 'primary')!.enabled).toBe(false); // Auswahl erhalten
    expect(acc.defaultCalendarId).toBe('familie'); // erster beschreibbarer, eingeschalteter
  });

  it('Jahresabfrage (Urlaubsansicht) daneben: Abgleich meldet keine Schein-Änderung, echte Änderungen sofort', async () => {
    const year = async () => remoteEvents(new Date(Date.now() - DAY), new Date(Date.now() + 360 * DAY));
    googleEvents = [...googleEvents, { id: 'g8', summary: 'Sommerurlaub', start: { date: '2027-07-12' }, end: { date: '2027-07-25' } }];
    await year();
    expect(await pollOnce()).toBe(false); // nur das kleinere Fenster – nichts hat sich geändert
    expect(await pollOnce()).toBe(false);
    const soon = new Date(Date.now() + 3 * DAY).toISOString().slice(0, 10);
    googleEvents = [...googleEvents, { id: 'g9', summary: 'Neu vom Handy', start: { date: soon }, end: { date: soon } }];
    expect(await pollOnce()).toBe(true);
    expect((await year()).map((e) => e.title)).toContain('Neu vom Handy'); // nicht der alte Jahresstand
  });
});

describe('Google: mehr als 5 Seiten', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearCache();
  });
  it('Termine bleiben, das Konto meldet „zu groß“ statt still abzuschneiden', async () => {
    testApp();
    vi.stubGlobal('fetch', (input: RequestInfo | URL) =>
      Promise.resolve(
        new Response(
          JSON.stringify(
            String(input).includes('/events?')
              ? {
                  items: [
                    {
                      id: 'e1',
                      summary: 'Viel',
                      start: { dateTime: new Date().toISOString() },
                      end: { dateTime: new Date(Date.now() + 3600_000).toISOString() },
                    },
                  ],
                  nextPageToken: 'weiter',
                }
              : {},
          ),
          { status: 200 },
        ),
      ),
    );
    const acc = account({ calendars: [{ id: 'primary', name: 'Hauptkalender', enabled: true, writable: true }] });
    getDb().accounts = [acc];
    const events = await remoteEvents(new Date(Date.now() - DAY), new Date(Date.now() + DAY));
    expect(events.length).toBeGreaterThan(0);
    expect(acc.lastError).toMatch(/zu groß/);
  });
});
