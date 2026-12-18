import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SyncAccountPrivate } from '../../shared/types';
import { cleanText } from '../../shared/text';
import { NOTES_MAX } from '../events';
import { fromGoogle, google, googleReminders, notesUnchanged, toGoogle } from './google';
import { fromGraph, toGraph } from './microsoft';
import { emailFromIdToken, finish, startUrl } from './oauth';

const base = { title: 'Training', location: 'Halle', notes: 'Schuhe', repeat: 'none' as const, repeatUntil: null };

describe('Google-Format', () => {
  it('liest ganztägig, mit Uhrzeit, Serien-Vorkommen, abgesagt', () => {
    expect(fromGoogle({ id: 'a', summary: 'Urlaub', start: { date: '2026-12-24' }, end: { date: '2026-12-27' } })).toMatchObject({
      allDay: true,
      start: '2026-12-24',
      end: '2026-12-27',
      recurring: false,
    });
    expect(
      fromGoogle({
        id: 'b_20261207',
        recurringEventId: 'b',
        start: { dateTime: '2026-12-07T17:00:00+01:00' },
        end: { dateTime: '2026-12-07T18:00:00+01:00' },
      }),
    ).toMatchObject({ start: '2026-12-07T16:00:00.000Z', seriesId: 'b', recurring: true, title: '(ohne Titel)' });
    expect(fromGoogle({ id: 'c', status: 'cancelled', start: {}, end: {} })).toBeNull();
  });
  it('liest Erinnerungen: eigene, Standard des Kalenders, ganztägig ohne Standard', () => {
    const timed = { start: { dateTime: '2026-12-07T17:00:00+01:00' } };
    const defaults = [
      { method: 'popup', minutes: 30 },
      { method: 'email', minutes: 30 },
      { method: 'popup', minutes: 10 },
    ];
    expect(
      googleReminders({
        ...timed,
        reminders: {
          useDefault: false,
          overrides: [
            { method: 'popup', minutes: 1440 },
            { method: 'email', minutes: 0 },
          ],
        },
      }),
    ).toEqual([0, 1440]);
    expect(googleReminders({ ...timed, reminders: { useDefault: true } }, defaults)).toEqual([10, 30]);
    // Ganztags-Standard gibt Google nicht heraus – die Standards für Uhrzeit-Termine gelten dort nicht
    expect(googleReminders({ start: { date: '2026-12-24' }, reminders: { useDefault: true } }, defaults)).toEqual([]);
    expect(googleReminders({ start: { date: '2026-12-24' }, reminders: { overrides: [{ minutes: 900 }] } })).toEqual([900]);
    expect(googleReminders({ ...timed, reminders: { overrides: [{ minutes: -5 }, { minutes: 2.5 }, {}] } })).toEqual([]);
    expect(googleReminders(timed, defaults)).toEqual([]);
    expect(googleReminders({ ...timed, reminders: { useDefault: true } }, 'kaputt' as never)).toEqual([]);
    expect(googleReminders({ ...timed, reminders: { overrides: {} as never } })).toEqual([]);
    expect(fromGoogle({ id: 'r', ...timed, end: timed.start, reminders: { useDefault: true } }, defaults)).toMatchObject({
      reminders: [10, 30],
    });
    expect(fromGoogle({ id: 'n', ...timed, end: timed.start, reminders: { useDefault: false } })).not.toHaveProperty('reminders');
  });
  it('schreibt Zeitzone und Serie', () => {
    const g = toGoogle(
      {
        ...base,
        start: '2026-12-07T16:00:00.000Z',
        end: '2026-12-07T17:00:00.000Z',
        allDay: false,
        repeat: 'weekly',
        repeatUntil: '2027-03-31',
      },
      true,
    );
    expect(g).toMatchObject({
      summary: 'Training',
      start: { dateTime: '2026-12-07T16:00:00.000Z', timeZone: 'Europe/Berlin' },
      recurrence: ['RRULE:FREQ=WEEKLY;UNTIL=20270331T215959Z'],
    });
    expect(toGoogle({ ...base, start: '2026-12-24', end: '2026-12-25', allDay: true }, false)).toMatchObject({
      start: { date: '2026-12-24' },
    });
  });
  it('leerer Ort und leere Notiz gehen als "" mit (PATCH lässt fehlende Felder sonst stehen)', () => {
    const g = toGoogle({ ...base, start: '2026-12-24', end: '2026-12-25', allDay: true, location: undefined, notes: undefined }, false);
    expect(JSON.parse(JSON.stringify(g))).toMatchObject({ location: '', description: '' });
  });
});

describe('Microsoft-Format', () => {
  it('ganztägig: rundet auf den richtigen Tag (Mitternacht UTC oder Ortszeit)', () => {
    const ev = (s: string, e: string) => fromGraph({ id: 'x', isAllDay: true, start: { dateTime: s }, end: { dateTime: e } });
    expect(ev('2026-12-24T00:00:00.0000000', '2026-12-25T00:00:00.0000000')).toMatchObject({ start: '2026-12-24', end: '2026-12-25' });
    expect(ev('2026-12-23T23:00:00.0000000', '2026-12-24T23:00:00.0000000')).toMatchObject({ start: '2026-12-24', end: '2026-12-25' });
  });
  it('mit Uhrzeit (UTC ohne "Z"), Serien-Vorkommen, abgesagt', () => {
    expect(
      fromGraph({
        id: 'o',
        type: 'occurrence',
        seriesMasterId: 'm',
        isAllDay: false,
        start: { dateTime: '2026-12-07T16:00:00.0000000' },
        end: { dateTime: '2026-12-07T17:00:00.0000000' },
      }),
    ).toMatchObject({ start: '2026-12-07T16:00:00.000Z', seriesId: 'm', recurring: true });
    expect(fromGraph({ id: 'c', isCancelled: true, isAllDay: false, start: { dateTime: '' }, end: { dateTime: '' } })).toBeNull();
  });
  it('schreibt Ortszeit mit Windows-Zeitzone und Wochenserie am richtigen Wochentag', () => {
    const g = toGraph(
      { ...base, start: '2026-12-07T16:00:00.000Z', end: '2026-12-07T17:00:00.000Z', allDay: false, repeat: 'biweekly', repeatUntil: null },
      true,
    );
    expect(g.start).toEqual({ dateTime: '2026-12-07T17:00:00', timeZone: 'W. Europe Standard Time' });
    expect(g.recurrence).toEqual({
      pattern: { type: 'weekly', interval: 2, daysOfWeek: ['monday'] },
      range: { type: 'noEnd', startDate: '2026-12-07' },
    });
    expect(
      toGraph({ ...base, start: '2027-01-31', end: '2027-02-01', allDay: true, repeat: 'monthly', repeatUntil: '2027-12-31' }, true)
        .recurrence,
    ).toEqual({
      pattern: { type: 'absoluteMonthly', interval: 1, dayOfMonth: 31 },
      range: { type: 'endDate', startDate: '2027-01-31', endDate: '2027-12-31' },
    });
  });
});

describe('OAuth', () => {
  it('Anmelde-Adresse mit PKCE (S256) und eindeutigem state', () => {
    process.env.GOOGLE_CLIENT_ID = 'cid';
    const a = new URL(startUrl('google', 'https://kompass.example', 'm-1', 's-1'));
    const b = new URL(startUrl('google', 'https://kompass.example', 'm-1', 's-1'));
    expect(a.searchParams.get('code_challenge_method')).toBe('S256');
    expect(a.searchParams.get('redirect_uri')).toBe('https://kompass.example/api/sync/oauth/google/callback');
    expect(a.searchParams.get('access_type')).toBe('offline');
    expect(a.searchParams.get('state')).not.toBe(b.searchParams.get('state'));
  });
  it('nur die Sitzung, die das Verbinden gestartet hat, darf es abschließen', async () => {
    process.env.GOOGLE_CLIENT_ID = 'cid';
    const state = new URL(startUrl('google', 'https://kompass.example', 'm-1', 's-1')).searchParams.get('state')!;
    await expect(finish('google', 'code', state, 's-2')).rejects.toThrow(/abgelaufen/);
  });
  it('liest die E-Mail aus dem ID-Token', () => {
    const token = (claims: object) => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.y`;
    expect(emailFromIdToken(token({ email: 'nutzer@gmail.com' }))).toBe('nutzer@gmail.com');
    expect(emailFromIdToken(token({ preferred_username: 'nutzer@outlook.de' }))).toBe('nutzer@outlook.de');
    expect(emailFromIdToken('kaputt')).toBe('');
  });
});

describe('Fehlertexte', async () => {
  const { SyncError, errorText } = await import('./adapter');
  it('übersetzt Netzfehler, behält eigene Meldungen', () => {
    expect(errorText(new TypeError('fetch failed'))).toMatch(/nicht erreichbar/);
    // Programmfehler bleiben sichtbar statt als Netzfehler zu verschwinden
    expect(errorText(new TypeError("Cannot read properties of undefined (reading 'id')"))).toMatch(/Cannot read properties/);
    expect(errorText(Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' }))).toMatch(/nicht erreichbar/);
    // Programmfehler bzw. kaputte Adresse vom Anbieter: Text bleiben, nicht als Netzausfall tarnen
    expect(errorText(Object.assign(new TypeError('Invalid URL'), { code: 'ERR_INVALID_URL' }))).toBe('Invalid URL');
    expect(errorText(new SyncError('Bitte neu anmelden', 401, true))).toBe('Bitte neu anmelden');
  });
  it('„neuer Versuch in 1 Minute“ nur beim Abgleich, der wirklich jede Minute läuft', () => {
    const timeout = Object.assign(new Error('Zeitüberschreitung beim Abruf'), { name: 'TimeoutError' });
    expect(errorText(timeout, true)).toMatch(/neuer Versuch in 1 Minute/);
    expect(errorText(timeout)).toMatch(/noch einmal versuchen/);
    expect(errorText(timeout)).not.toMatch(/Minute/);
  });
});

describe('Google: Beschreibung beim Ändern', () => {
  const long = 'Einladung zum Elternabend mit Videolink. '.repeat(40); // > 1000 Zeichen
  it('unverändert (auch gekürzt auf 1000 Zeichen im Formular) ⇒ nicht mitschicken', () => {
    expect(notesUnchanged(long.slice(0, 1000), long)).toBe(true);
    expect(notesUnchanged('Turnbeutel', 'Turnbeutel')).toBe(true);
    expect(notesUnchanged(null, undefined)).toBe(true);
  });
  it('Windows-Zeilenumbrüche und Steuerzeichen bei Google: gekürzte Notiz gilt trotzdem als unverändert', () => {
    // Kompass speichert die Notiz bereinigt (\r\n ⇒ \n, ohne Steuerzeichen) – der Vergleich muss Googles Text genauso sehen
    const crlf = 'Zeile mit Videolink\r\n\u0007'.repeat(80);
    expect(notesUnchanged(cleanText(crlf, NOTES_MAX, true), crlf)).toBe(true);
  });
  it('Gegenprobe: wirklich geändert oder bewusst gekürzt ⇒ mitschicken', () => {
    expect(notesUnchanged('Neue Notiz', long)).toBe(false);
    expect(notesUnchanged(long.slice(0, 200), long)).toBe(false);
    expect(notesUnchanged('', 'Turnbeutel')).toBe(false);
  });
});

describe('Google: Verschieben', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('holt die Beschreibung und lässt sie beim Verschieben stehen, wenn die Notiz nicht geändert wurde', async () => {
    const long = 'Einladung mit Videolink. '.repeat(60);
    const calls: { method: string; body: Record<string, unknown> | null }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : null });
        return new Response(JSON.stringify(init?.method === 'PATCH' ? {} : { description: long }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }),
    );
    const acc = { id: 'g1', provider: 'google', secret: { accessToken: 'tok', expiresAt: Date.now() + 3600_000 } } as SyncAccountPrivate;
    const t = { id: 'e1', recurring: false, start: '2026-12-07T09:00:00.000Z', allDay: false };
    await google.update(acc, 'c1', t, {
      ...base,
      start: '2026-12-07T10:00:00.000Z',
      end: '2026-12-07T11:00:00.000Z',
      allDay: false,
      notes: long.slice(0, 1000),
    });
    expect(calls.map((c) => c.method)).toEqual(['GET', 'PATCH']);
    expect(calls[1]!.body).not.toHaveProperty('description');
    expect(calls[1]!.body).toMatchObject({ summary: 'Training' });
  });
});
