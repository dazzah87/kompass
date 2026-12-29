// API-Tests je Bereich (Familie, Kalender, Termine, Aufgaben, Suche) ueber die echte App.
import { existsSync, mkdirSync, readdirSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_TODOS } from '../shared/types.ts';
import { photoDir } from './routes/photos.ts';
import { DATA_DIR, getDb } from './store';
import { maintainTodos } from './todoMaintenance.ts';
import { testApp } from './test-utils';

let t: ReturnType<typeof testApp>;
let admin: string;
beforeEach(async () => {
  t = testApp();
  admin = await t.setupAdmin();
});
const get = (path: string) => t.call('GET', path, { cookie: admin });
const send = (method: string, path: string, body?: unknown) => t.call(method, path, { cookie: admin, body });

describe('Einstellungen', () => {
  it('speichert verschachtelte Teil-Änderungen und meldet sie live', async () => {
    const r = await send('PUT', '/settings', { calendar: { defaultView: 'month' }, display: { idleMinutes: 0 } });
    expect(r.json.calendar).toMatchObject({ defaultView: 'month', dayStart: 8 });
    expect(r.json.display.idleMinutes).toBe(0);
    expect((await get('/settings')).json.calendar.defaultView).toBe('month');
  });
});

describe('Personen', () => {
  it('anlegen mit freier Pastellfarbe, ändern, ungültige Farbe ignorieren', async () => {
    const m = (await send('POST', '/members', { name: 'Kind', emoji: '👧' })).json;
    expect(getDb().members.filter((x) => x.color === m.color)).toHaveLength(1);
    const u = (await send('PATCH', `/members/${m.id}`, { name: 'Kind 2', color: 'rot' })).json;
    expect(u).toMatchObject({ name: 'Kind 2', color: m.color });
    expect((await send('POST', '/members', { name: '' })).status).toBe(400);
  });

  it('löschen: Kalender der Person weg, Termine/Aufgaben bleiben für die Familie', async () => {
    const own = (await send('POST', '/calendars', { provider: 'google', url: 'https://calendar.google.com/a.ics', memberId: 'm-1' })).json;
    // „Für wen?“: Wahl an einem Termin ihres Kalenders und eine bei einem fremden Termin mit ihr
    const end = '2099-01-01T00:00:00Z';
    getDb().eventPeople = {
      [`${own.id}:x`]: { memberIds: ['m-1'], end },
      'fremd:y': { memberIds: ['m-1', 'm-2'], end },
      'fremd:z': { memberIds: ['m-1'], end },
    };
    const ev = (
      await send('POST', '/events', { title: 'Arzt', allDay: true, start: '2026-12-10', end: '2026-12-11', memberIds: ['m-1', 'm-2'] })
    ).json;
    const todo = (await send('POST', '/todos', { title: 'Müll', list: 'chores', memberId: 'm-1' })).json;
    await send('DELETE', '/members/m-1');
    const db = getDb();
    expect(db.calendars.some((c) => c.memberId === 'm-1')).toBe(false);
    expect(db.events.find((e) => e.id === ev.id)?.memberIds).toEqual(['m-2']);
    expect(db.todos.find((x) => x.id === todo.id)?.memberId).toBeNull();
    expect(db.eventPeople[`${own.id}:x`]).toBeUndefined(); // Kalender weg ⇒ seine Wahlen weg
    expect(db.eventPeople['fremd:y']?.memberIds).toEqual(['m-2']);
    expect(db.eventPeople['fremd:z']?.memberIds).toEqual([]); // nur sie ⇒ ganze Familie
  });
});

describe('Kalender-Konten', () => {
  it('erkennt iCloud am Link, auch wenn "Anderer" gewählt wurde', async () => {
    const r = await send('POST', '/calendars', {
      provider: 'ics',
      url: 'webcal://p42-caldav.icloud.com/published/2/abc',
      account: 'nutzer@icloud.com',
    });
    expect(r.json).toMatchObject({ provider: 'icloud', name: 'nutzer@icloud.com' });
  });

  it('umhängen, abschalten, löschen; Limit gilt auch beim Umhängen', async () => {
    const add = (memberId: string) =>
      send('POST', '/calendars', { provider: 'outlook', url: 'https://outlook.live.com/a/calendar.ics', memberId });
    for (let i = 0; i < 5; i++) await add('m-2');
    const other = (await add('m-1')).json;
    expect((await send('PATCH', `/calendars/${other.id}`, { memberId: 'm-2' })).status).toBe(400);
    expect((await send('PATCH', `/calendars/${other.id}`, { enabled: false })).json.enabled).toBe(false);
    await send('DELETE', `/calendars/${other.id}`);
    expect(getDb().calendars.some((c) => c.id === other.id)).toBe(false);
  });

  it('mehreren Personen zuordnen: Kalender bleibt, wo er verbunden wurde; Unbekannte fallen weg; gelöschte Person verschwindet', async () => {
    const cal = (await send('POST', '/calendars', { provider: 'ics', url: 'https://verein.example/a.ics', memberId: null })).json;
    expect(cal).toMatchObject({ memberId: null, memberIds: [] });
    const r = await send('PATCH', `/calendars/${cal.id}`, { memberIds: ['m-1', 'm-2', 'm-1', 'gibts-nicht'] });
    expect(r.json).toMatchObject({ memberId: null, memberIds: ['m-1', 'm-2'] });
    expect((await send('PATCH', `/calendars/${cal.id}`, { memberIds: ['m-1'] })).json).toMatchObject({
      memberId: null,
      memberIds: ['m-1'],
    });
    await send('PATCH', `/calendars/${cal.id}`, { memberIds: ['m-1', 'm-2'] });
    await send('DELETE', '/members/m-1');
    expect(getDb().calendars.find((c) => c.id === cal.id)?.memberIds).toEqual(['m-2']);
    const own = (await send('POST', '/calendars', { provider: 'ics', url: 'https://verein.example/b.ics', memberId: 'm-2' })).json;
    expect(own.memberIds).toEqual(['m-2']);
  });
});

describe('Termine', () => {
  const day = (d: number, h: number) => new Date(2026, 11, d, h).toISOString();

  it('Serie: liefert Vorkommen, einzelnes auslassen, ganze Serie löschen', async () => {
    const ev = (
      await send('POST', '/events', { title: 'Training', start: day(2, 17), end: day(2, 18), repeat: 'weekly', memberIds: ['m-3'] })
    ).json;
    const list = async () =>
      (await get(`/events?from=${day(1, 0)}&to=${day(31, 0)}`)).json.filter((e: { local?: { id: string } }) => e.local?.id === ev.id);
    expect(await list()).toHaveLength(5); // 2., 9., 16., 23., 30.
    expect((await send('POST', `/events/${ev.id}/skip`, { date: '2026-12-16' })).status).toBe(200);
    expect(await list()).toHaveLength(4);
    await send('DELETE', `/events/${ev.id}/skip/2026-12-16`); // Rueckgaengig
    expect(await list()).toHaveLength(5);
    await send('POST', `/events/${ev.id}/skip`, { date: '2026-12-16' });
    expect((await send('POST', `/events/${ev.id}/skip`, { date: '16.12.' })).status).toBe(400);
    await send('DELETE', `/events/${ev.id}`);
    expect(await list()).toHaveLength(0);
  });

  it('Einzeltermin auslassen geht nicht, unbekannte IDs -> 404', async () => {
    const ev = (await send('POST', '/events', { title: 'Einmal', start: day(4, 9), end: day(4, 10) })).json;
    expect((await send('POST', `/events/${ev.id}/skip`, { date: '2026-12-04' })).status).toBe(400);
    expect((await send('PATCH', '/events/gibt-es-nicht', { title: 'x' })).status).toBe(404);
  });

  it('zwei Geräte ändern denselben Termin: der zweite bekommt 409 mit dem aktuellen Stand statt still zu überschreiben', async () => {
    const ev = (await send('POST', '/events', { title: 'Arzt', start: day(4, 9), end: day(4, 10) })).json;
    const opened = '2026-12-01T08:00:00.000Z'; // beide Geräte haben den Termin mit diesem Stand geöffnet
    getDb().events.find((e) => e.id === ev.id)!.updatedAt = opened;
    const first = await send('PATCH', `/events/${ev.id}`, { title: 'Arzt 10 Uhr', baseUpdatedAt: opened });
    expect(first.status).toBe(200);
    const second = await send('PATCH', `/events/${ev.id}`, { title: 'Zahnarzt', baseUpdatedAt: opened });
    expect(second.status).toBe(409);
    expect(second.json).toMatchObject({ error: expect.stringMatching(/anderen Gerät geändert/), current: { title: 'Arzt 10 Uhr' } });
    expect(getDb().events.find((e) => e.id === ev.id)!.title).toBe('Arzt 10 Uhr');
    // bewusst überschreiben (zweites „Speichern“) bzw. ältere Clients ohne Stand: geht wie bisher
    expect((await send('PATCH', `/events/${ev.id}`, { title: 'Zahnarzt' })).json.title).toBe('Zahnarzt');
  });

  it('Zeitraum wird geprüft: ein Jahr geht (Urlaubsansicht), deutlich mehr oder rückwärts nicht', async () => {
    expect((await get('/events?from=kaputt&to=2026-12-01')).status).toBe(400);
    expect((await get('/events?from=2027-01-01T00:00:00Z&to=2028-01-01T00:00:00Z')).status).toBe(200);
    expect((await get('/events?from=2027-01-01T00:00:00Z&to=2028-06-01T00:00:00Z')).status).toBe(400);
    expect((await get('/events?from=2027-02-01T00:00:00Z&to=2027-01-01T00:00:00Z')).status).toBe(400);
  });
});

describe('Aufgaben & Listen', () => {
  it('Aufgaben sind begrenzt, Doppeltes auf der Einkaufsliste geht weiter', async () => {
    const all = getDb().todos;
    const milk = { id: 'x', title: 'Milch', list: 'shopping', done: false } as (typeof all)[number];
    getDb().todos = Array.from({ length: MAX_TODOS }, () => milk);
    const add = (title: string) => t.call('POST', '/todos', { cookie: admin, body: { title, list: 'shopping' } });
    expect((await add('Brot')).json.error).toMatch(/Höchstens/);
    expect((await add('Milch')).status).toBe(200);
    getDb().todos = all;
  });
  it('To-Do für mehrere Personen: anlegen, ändern, Person löschen – Aufgaben bleiben bei einer Person', async () => {
    const a = (await send('POST', '/members', { name: 'A' })).json.id as string;
    const b = (await send('POST', '/members', { name: 'B' })).json.id as string;
    const todo = (await send('POST', '/todos', { title: 'Keller', list: 'todo', memberIds: [a, 'unbekannt', b, a] })).json;
    expect(todo).toMatchObject({ memberId: a, alsoIds: [b] });
    const one = (await send('PATCH', `/todos/${todo.id}`, { memberIds: [b] })).json;
    expect(one.memberId).toBe(b);
    expect(one.alsoIds).toBeUndefined();
    await send('PATCH', `/todos/${todo.id}`, { memberIds: [a, b] });
    const chore = (await send('POST', '/todos', { title: 'Zimmer', list: 'chores', memberId: a, memberIds: [a, b] })).json;
    expect(chore.memberId).toBe(a);
    expect(chore.alsoIds).toBeUndefined();
    await send('DELETE', `/members/${a}`);
    expect(getDb().todos.find((x) => x.id === todo.id)).toMatchObject({ memberId: b });
    expect(getDb().todos.find((x) => x.id === todo.id)!.alsoIds).toBeUndefined();
    expect(getDb().todos.find((x) => x.id === chore.id)!.memberId).toBeNull();
  });

  it('Einkaufsliste: gleicher offener Eintrag wird nicht doppelt angelegt (Groß/klein egal)', async () => {
    const first = await t.call('POST', '/todos', { cookie: admin, body: { title: 'Hafermilch', list: 'shopping' } });
    expect(first.status).toBe(201);
    const again = await t.call('POST', '/todos', { cookie: admin, body: { title: 'hafermilch ', list: 'shopping' } });
    expect(again.status).toBe(200);
    expect(again.json).toMatchObject({ id: first.json.id, duplicate: true });
    // abgehakt -> neu eintragen ist wieder erlaubt; in anderen Listen keine Sperre
    await t.call('PATCH', `/todos/${first.json.id}`, { cookie: admin, body: { done: true } });
    expect((await t.call('POST', '/todos', { cookie: admin, body: { title: 'Hafermilch', list: 'shopping' } })).status).toBe(201);
    expect((await t.call('POST', '/todos', { cookie: admin, body: { title: 'Hafermilch', list: 'todo' } })).status).toBe(201);
    expect((await t.call('POST', '/todos', { cookie: admin, body: { title: 'Hafermilch', list: 'todo' } })).status).toBe(201);
  });

  it('monatliche Aufgaben werden am Monatsersten wieder offen', async () => {
    const r = await t.call('POST', '/todos', { cookie: admin, body: { title: 'Filter wechseln', list: 'chores', repeat: 'monthly' } });
    expect(r.json.repeat).toBe('monthly');
    const todo = getDb().todos.find((x) => x.id === r.json.id)!;
    todo.done = true;
    todo.doneAt = '2027-03-30T10:00:00.000Z';
    maintainTodos(new Date('2027-03-31T12:00:00'));
    expect(todo.done).toBe(true);
    maintainTodos(new Date('2027-04-01T08:00:00'));
    expect(todo.done).toBe(false);
  });

  it('anlegen, abhaken, umbenennen, löschen, Erledigte einer Liste entfernen', async () => {
    const a = (await send('POST', '/todos', { title: 'Milch', list: 'shopping' })).json;
    const b = (await send('POST', '/todos', { title: 'Müll', list: 'chores', repeat: 'weekly' })).json;
    expect((await send('PATCH', `/todos/${a.id}`, { done: true })).json.doneAt).not.toBeNull();
    expect((await send('PATCH', `/todos/${b.id}`, { title: 'Altpapier', done: true })).json.title).toBe('Altpapier');
    await send('POST', '/todos/clear-done', { list: 'shopping' });
    const ids = getDb().todos.map((x) => x.id);
    expect(ids).not.toContain(a.id);
    expect(ids).toContain(b.id); // andere Liste + wiederkehrend bleibt
    // nur die sichtbaren (Personen-Filter): ausgeblendete Erledigte bleiben
    const c1 = (await send('POST', '/todos', { title: 'Brot', list: 'shopping' })).json;
    const c2 = (await send('POST', '/todos', { title: 'Käse', list: 'shopping' })).json;
    await send('PATCH', `/todos/${c1.id}`, { done: true });
    await send('PATCH', `/todos/${c2.id}`, { done: true });
    await send('POST', '/todos/clear-done', { list: 'shopping', ids: [c1.id] });
    expect(getDb().todos.map((x) => x.id)).toEqual(expect.arrayContaining([c2.id]));
    expect(getDb().todos.map((x) => x.id)).not.toContain(c1.id);
    expect((await send('POST', '/todos', { title: ' ' })).status).toBe(400);
    expect((await send('POST', '/todos', { title: 'x', list: 'quatsch' })).status).toBe(400); // unbekannte Liste: Fehler statt still „todo“
    expect((await send('POST', '/todos', { title: 'x' })).json.list).toBe('todo');
    // Protokollzeile nennt Feld und Adresse; ein Zeilenumbruch aus der Adresse kann keine zweite Zeile fälschen
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = await send('PATCH', '/todos/x%0A[sync]%20gefälscht', { done: 'ja' });
    expect(r).toMatchObject({ status: 400, json: { error: 'Ungültige Angabe: „done“' } });
    expect(warn.mock.calls[0]![0]).toMatch(/^\[eingabe\] PATCH "/);
    expect(warn.mock.calls[0]![0]).not.toContain('\n');
    warn.mockRestore();
  });
});

describe('Suche', () => {
  it('verlangt 2 Zeichen und findet in allen Bereichen (alle Wörter müssen passen)', async () => {
    expect((await get('/search?q=a')).status).toBe(400);
    await send('POST', '/todos', { title: 'Spätzle mit Soße', list: 'todo' });
    await send('POST', '/todos', { title: 'Soße kaufen', list: 'shopping' });
    const r = (await get('/search?q=sosse spatzle')).json;
    expect(r.todos).toHaveLength(1);
  });
});

describe('Profilfotos', () => {
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const put = (body: BodyInit, type = 'image/jpeg') =>
    t.app.request('/api/members/m-1/photo', { method: 'PUT', headers: { cookie: admin, 'content-type': type }, body });

  it('hochladen, abrufen (gleiche Bytes), ersetzen, löschen', async () => {
    const r = await put(jpg);
    expect(r.status).toBe(200);
    const v1 = (await r.json()).photo;
    const img = await t.app.request('/api/members/m-1/photo', { headers: { cookie: admin } });
    expect(img.headers.get('content-type')).toBe('image/jpeg');
    expect(new Uint8Array(await img.arrayBuffer())).toEqual(jpg);
    const v2 = (await (await put(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).json()).photo;
    expect(v2).not.toBe(v1); // neue Version -> Browser laedt neu
    expect((await t.app.request('/api/members/m-1/photo', { headers: { cookie: admin } })).headers.get('content-type')).toBe('image/png');
    await send('DELETE', '/members/m-1/photo');
    expect((await get('/members/m-1/photo')).status).toBe(404);
  });

  it('neues Foto lässt sich nicht schreiben ⇒ das alte bleibt', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    await put(jpg);
    // Speicherfehler nachstellen: am Ziel liegt ein Ordner
    const blocked = join(DATA_DIR, 'photos', 'm-1.png');
    mkdirSync(blocked);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await put(png, 'image/png')).status).toBe(500);
    err.mockRestore();
    rmdirSync(blocked);
    const img = await t.app.request('/api/members/m-1/photo', { headers: { cookie: admin } });
    expect(new Uint8Array(await img.arrayBuffer())).toEqual(jpg);
    expect(readdirSync(join(DATA_DIR, 'photos')).filter((f) => f.includes('m-1'))).toEqual(['m-1.jpg']); // keine Reste
    // Gegenprobe: klappt es, bleibt nur das neue
    expect((await put(png, 'image/png')).status).toBe(200);
    expect(readdirSync(join(DATA_DIR, 'photos')).filter((f) => f.includes('m-1'))).toEqual(['m-1.png']);
    await send('DELETE', '/members/m-1/photo');
  });

  it('lehnt Nicht-Bilder und zu große Dateien ab, Display darf nicht hochladen', async () => {
    expect((await put('<svg onload=alert(1)>', 'image/svg+xml')).status).toBe(400);
    expect((await put(new Uint8Array(2 * 1024 * 1024 + 1).fill(0xff))).status).toBe(400);
    const ipad = await t.userCookie(admin, 'ipad', 'display');
    const r = await t.app.request('/api/members/m-1/photo', {
      method: 'PUT',
      headers: { cookie: ipad.cookie, 'content-type': 'image/jpeg' },
      body: jpg,
    });
    expect(r.status).toBe(403);
  });

  it('Person löschen entfernt auch das Foto', async () => {
    await put(jpg);
    await send('DELETE', '/members/m-1');
    expect((await get('/members/m-1/photo')).status).toBe(404);
  });
});

describe('Familienfotos (Ruhemodus)', () => {
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 4, 5, 6]);
  const post = (body: BodyInit, cookie = admin) =>
    t.app.request('/api/album', { method: 'POST', headers: { cookie, 'content-type': 'image/jpeg' }, body });

  it('hochladen, abrufen (gleiche Bytes), löschen – Liste steht in den Einstellungen', async () => {
    const r = await post(jpg);
    expect(r.status).toBe(200);
    const [id] = (await r.json()).display.photos.ids;
    expect(id).toMatch(/^[a-z0-9]{12}$/);
    const img = await t.app.request(`/api/album/${id}`, { headers: { cookie: admin } });
    expect(img.headers.get('content-type')).toBe('image/jpeg');
    expect(new Uint8Array(await img.arrayBuffer())).toEqual(jpg);
    expect(existsSync(join(photoDir(), `album-${id}.jpg`))).toBe(true);
    expect((await send('DELETE', `/album/${id}`)).json.display.photos.ids).toEqual([]);
    expect(existsSync(join(photoDir(), `album-${id}.jpg`))).toBe(false);
    expect((await get(`/album/${id}`)).status).toBe(404);
    expect((await send('DELETE', `/album/${id}`)).status).toBe(404);
  });

  it('Einstellungen speichern ändert die Liste nie; Personenfotos sind über /album nicht erreichbar', async () => {
    const ids = (await (await post(jpg)).json()).display.photos.ids;
    await send('PUT', '/settings', { display: { photos: { on: true, ids: [] } } });
    expect(getDb().settings.display.photos).toEqual({ on: true, ids });
    await t.app.request('/api/members/m-1/photo', { method: 'PUT', headers: { cookie: admin, 'content-type': 'image/jpeg' }, body: jpg });
    expect((await get('/album/m-1')).status).toBe(404);
    expect((await get('/album/..%2Fx')).status).toBe(404);
  });

  it('lehnt Nicht-Bilder und mehr als 40 Fotos ab, Wand-iPad darf nicht hochladen', async () => {
    expect((await post('<svg/>')).status).toBe(400);
    // echte Fotos sind ~0,5 MB – größer als die Grenze für JSON (256 KB), bis 2 MB erlaubt
    const half = new Uint8Array(512 * 1024);
    half.set(jpg);
    expect((await post(half)).status).toBe(200);
    const over = new Uint8Array(2 * 1024 * 1024 + 1);
    over.set(jpg);
    expect((await post(over)).status).toBe(400);
    const ipad = await t.userCookie(admin, 'ipad', 'display');
    expect((await post(jpg, ipad.cookie)).status).toBe(403);
    getDb().settings.display.photos.ids = Array.from({ length: 40 }, (_, i) => `foto${String(i).padStart(4, '0')}`);
    expect((await post(jpg)).status).toBe(400);
  });
});

describe('Stundenplan', () => {
  const plan = {
    periods: [
      { start: '08:00', end: '08:45' },
      { start: '08:50', end: '09:35' },
    ],
    cells: { '1-0': { subject: 'Mathe', room: '12' }, '5-1': { subject: 'Sport' } },
  };
  it('Eltern legen an, alle sehen ihn, Display darf nicht ändern', async () => {
    const t = testApp();
    const admin = await t.setupAdmin();
    expect((await t.call('PUT', '/timetables/m-3', { cookie: admin, body: plan })).status).toBe(200);
    const { cookie: display } = await t.userCookie(admin, 'wand', 'display');
    expect((await t.call('GET', '/timetables', { cookie: display })).json).toEqual([{ memberId: 'm-3', validFrom: null, ...plan }]);
    expect((await t.call('PUT', '/timetables/m-3', { cookie: display, body: plan })).status).toBe(403);
  });

  it('prüft Eingaben und Person; Person löschen entfernt den Plan', async () => {
    const t = testApp();
    const admin = await t.setupAdmin();
    expect((await t.call('PUT', '/timetables/gibts-nicht', { cookie: admin, body: plan })).status).toBe(404);
    expect((await t.call('PUT', '/timetables/m-3', { cookie: admin, body: { periods: [{ start: 'x', end: 'y' }] } })).status).toBe(400);
    await t.call('PUT', '/timetables/m-3', { cookie: admin, body: plan });
    await t.call('DELETE', '/members/m-3', { cookie: admin });
    expect((await t.call('GET', '/timetables', { cookie: admin })).json).toEqual([]);
  });
});
