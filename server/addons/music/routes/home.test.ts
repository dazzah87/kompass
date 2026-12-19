// API „Musik“: Senderlogo, „Läuft gerade“, Kurzmeldungen und Mitschrift – die Abrufe selbst sind nachgestellt
// (eigene Tests: daneben und unter server/addons/news/), hier zählen Schalter, Rollen und Antwortköpfe.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb } from '../../../store.ts';
import { testApp } from '../../../test-utils.ts';

vi.mock('../logos.ts', () => ({ stationLogo: vi.fn(async () => ({ data: Buffer.from('png'), type: 'image/png' })) }));
vi.mock('../onAir.ts', () => ({ onAir: vi.fn(async () => ({ artist: 'Band', title: 'Lied' })) }));
vi.mock('../../news/news.ts', () => ({ newsFor: vi.fn(async () => ({ topics: [] })) }));
vi.mock('../../news/mitschrift.ts', () => ({ readMitschrift: vi.fn(async () => '{"t":"x"}\n'), writeMitschrift: vi.fn() }));
import { stationLogo } from '../logos.ts';

describe('API: Musik', () => {
  let t: ReturnType<typeof testApp>;
  let admin: string;
  beforeEach(async () => {
    t = testApp();
    admin = await t.setupAdmin();
    getDb().settings.features.home = true;
  });
  const get = (path: string, cookie = admin) => t.app.request(`/api${path}`, { headers: { cookie } });

  it('Logo: Bild mit Kopfzeilen; unbekannter Sender oder kein Logo ⇒ 404', async () => {
    const r = await get('/home/logo/info');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/png');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await get('/home/logo/gibts-nicht')).status).toBe(404);
    vi.mocked(stationLogo).mockResolvedValueOnce(null);
    expect((await get('/home/logo/info')).status).toBe(404);
  });

  it('„Läuft gerade“ und Kurzmeldungen: nie aus dem Zwischenspeicher; Meldungen nur beim Nachrichtensender', async () => {
    const on = await get('/home/onair/info');
    expect(await on.json()).toEqual({ artist: 'Band', title: 'Lied' });
    expect(on.headers.get('cache-control')).toBe('no-store');
    expect((await get('/home/onair/gibts-nicht')).status).toBe(404);
    expect((await get('/home/news/info')).status).toBe(200);
    expect((await get('/home/news/gibts-nicht')).status).toBe(404);
  });

  it('Mitschrift nur für den Verwalter, als Datei zum Herunterladen', async () => {
    const r = await get('/home/mitschrift');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-disposition')).toMatch(/^attachment; filename="mitschrift-\d{4}-\d\d-\d\d\.jsonl"$/);
    expect(await r.text()).toBe('{"t":"x"}\n');
    const parent = (await t.userCookie(admin, 'nutzer2', 'member')).cookie;
    expect((await get('/home/mitschrift', parent)).status).toBe(403);
  });

  it('Musik ausgeschaltet ⇒ alles 404; ohne Anmeldung 401', async () => {
    getDb().settings.features.home = false;
    for (const p of ['/home/logo/info', '/home/onair/info', '/home/news/info', '/home/mitschrift']) expect((await get(p)).status).toBe(404);
    expect((await t.app.request('/api/home/onair/info')).status).toBe(401);
  });
});
