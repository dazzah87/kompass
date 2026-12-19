// Feindliche und kaputte Eingaben an JEDE Route: der Server darf nie abstuerzen (500),
// keine Prototypen verbiegen und die Datei muss danach noch gueltig sein.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { DATA_DIR, flush, getDb } from './store';
import { testApp } from './test-utils';

const t = testApp();
let admin = '';
let ids = { id: '', eventId: '', memberId: '' };
beforeAll(async () => {
  admin = await t.setupAdmin();
  const todo = await t.call('POST', '/todos', { cookie: admin, body: { title: 'Milch', list: 'shopping' } });
  const ev = await t.call('POST', '/events', {
    cookie: admin,
    body: { title: 'Arzt', start: '2026-12-04T09:00:00.000Z', end: '2026-12-04T10:00:00.000Z', allDay: false, memberIds: [] },
  });
  ids = { id: todo.json.id, eventId: ev.json.id, memberId: getDb().members[0]!.id };
});

const BODIES: unknown[] = [
  null,
  [],
  'text',
  42,
  true,
  {},
  {
    title: { $ne: 1 },
    name: ['a'],
    start: {},
    end: Number.POSITIVE_INFINITY,
    allDay: 'ja',
    memberIds: 'm-1',
    color: '#zzzzzz',
    list: 'x'.repeat(5000),
  },
  { title: 'x'.repeat(100_000).slice(0, 200_000) },
  JSON.parse('{"__proto__": {"polluted": true}, "constructor": {"prototype": {"polluted": true}}}'),
  {
    memberIds: Array.from({ length: 1000 }, (_, i) => `m-${i}`),
    periods: Array.from({ length: 500 }, () => ({ start: '25:99', end: 'x' })),
  },
  { start: '2026-02-30', end: '2026-02-31', allDay: true, repeat: 'hourly', repeatUntil: 'gestern' },
  { title: '<script>alert(1)</script>', name: '\u0000\u202e', emoji: '💥'.repeat(50), username: '../../etc/passwd', password: 'a' },
];

const routes = () =>
  [
    ...new Set(
      t.app.routes
        .filter((r) => r.method !== 'ALL' && r.method !== 'GET' && r.path.startsWith('/api/'))
        .map((r) => `${r.method} ${r.path}`),
    ),
  ].filter((r) => !['POST /api/auth/logout', 'POST /api/auth/setup'].includes(r));
const fill = (p: string) =>
  p
    .replace('/api', '')
    .replace(':provider', 'google')
    .replace(':date', '2026-12-04')
    .replace(':slot', 'dinner')
    .replace(':memberId', ids.memberId)
    .replace(':id', ids.eventId)
    .replace(/:[a-zA-Z]+/g, 'unbekannt');

describe('kaputte und feindliche Eingaben', () => {
  it('kein Absturz (500) bei irgendeiner Route und irgendeinem Inhalt', async () => {
    const crashes: string[] = [];
    for (const route of routes()) {
      const [method = '', path = ''] = route.split(' ');
      for (const body of BODIES) {
        const r = await t.call(method, fill(path).replace(ids.eventId, route.includes('/todos/') ? ids.id : ids.eventId), {
          cookie: admin,
          body,
        });
        if (r.status >= 500) crashes.push(`${route} ← ${JSON.stringify(body)?.slice(0, 60)}: ${r.status}`);
      }
    }
    expect(crashes).toEqual([]);
  });

  it('kein kaputtes JSON / falscher Inhaltstyp führt zum Absturz', async () => {
    for (const raw of ['{', '{"a":', '\u0000', 'null', '[1,2', '"' + 'x'.repeat(1000)]) {
      const r = await t.app.request('/api/todos', {
        method: 'POST',
        headers: { cookie: admin, 'content-type': 'application/json' },
        body: raw,
      });
      expect(r.status, raw).toBeLessThan(500);
      // Fehler im gewohnten Format, damit die App die Meldung zeigen kann
      if (!r.ok) expect(await r.json(), raw).toHaveProperty('error');
    }
    const r = await t.app.request('/api/todos', {
      method: 'POST',
      headers: { cookie: admin, 'content-type': 'text/plain' },
      body: 'Milch',
    });
    expect(r.status).toBeLessThan(500);
  });

  it('keine Prototyp-Verschmutzung', () => {
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect((Object.prototype as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('Daten bleiben gültig und speicherbar', () => {
    flush();
    const raw = readFileSync(join(DATA_DIR, 'db.json'), 'utf8');
    expect(raw).not.toContain('\n  '); // ohne Einrückung: Datei und jede Sicherung rund 30 % kleiner
    const saved = JSON.parse(raw);
    expect(saved.version).toBe(getDb().version);
    for (const td of saved.todos) expect(typeof td.title).toBe('string');
    for (const e of saved.events) {
      expect(typeof e.title).toBe('string');
      expect(Array.isArray(e.memberIds)).toBe(true);
    }
    for (const m of saved.members) expect(m.color).toMatch(/^#[0-9a-f]{6}$/i);
    // Steuerzeichen/Richtungs-Tricks kommen nie in die Datei (<script> darf als reiner Text stehen – die Oberflaeche fuehrt nichts aus)
    expect(JSON.stringify(saved)).not.toMatch(/\\u0000|\u202e/);
  });
});
