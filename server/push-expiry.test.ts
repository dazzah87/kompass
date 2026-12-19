// Anmeldung eines Handys läuft ab: vorher Bescheid ans Gerät, danach Hinweis am Zahnrad (bis es wieder angemeldet ist).
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { addDay, localDay, zonedTime } from '../shared/zone.ts';
import { TZ } from './config.ts';
import { resetEnded, setSender } from './push/send.ts';
import { checkReminders } from './push/service.ts';
import { getDb } from './store.ts';
import { testApp } from './test-utils';
import { decrypt, phone } from './test-push.ts';

vi.mock('./macSleep.ts', () => ({ macSleepMinutes: async () => null }));

const t = testApp();
let admin = '';
let parent = { cookie: '', user: { id: '', memberId: '' } };
const sent: Buffer[] = [];
setSender(async (_url, init) => {
  sent.push(Buffer.from(init.body as Uint8Array));
  return { status: 201 };
});

beforeAll(async () => {
  admin = await t.setupAdmin();
  parent = await t.userCookie(admin, 'eltern1', 'member');
  for (const c of getDb().calendars) if (c.provider === 'demo') c.enabled = false;
});

const sessionOf = (userId: string) =>
  getDb()
    .sessions.filter((s) => s.userId === userId)
    .at(-1)!;

describe('Anmeldung läuft ab', () => {
  it('7 Tage vorher um 18 Uhr: Nachricht ans Gerät selbst', async () => {
    getDb().pushSubs = [];
    const dev = phone();
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: dev.sub });
    const day = addDay(localDay(Date.now(), TZ), 1);
    const at = zonedTime(day, '18:00', TZ);
    sessionOf(parent.user.id).expiresAt = new Date(zonedTime(addDay(day, 7), '10:00', TZ)).toISOString();
    sent.length = 0;
    getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
    await checkReminders(at);
    const msg = sent.map((b) => decrypt(b, dev)).find((m) => m.tag === 'anmeldung');
    expect(msg.title).toBe('Bitte Kompass einmal öffnen');
    expect(msg.body).toMatch(/läuft am \d+\.\d+\. ab/);
    // Gegenprobe: eine Minute später nicht noch einmal
    sent.length = 0;
    await checkReminders(at + 60_000);
    expect(sent.map((b) => decrypt(b, dev)).filter((m) => m.tag === 'anmeldung')).toEqual([]);
  });

  it('abgelaufen ⇒ Hinweis am Zahnrad, bis das Gerät wieder angemeldet ist; Abmelden gibt keinen', async () => {
    getDb().pushSubs = [];
    resetEnded();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const dev = phone();
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: dev.sub });
    const s = sessionOf(parent.user.id);
    const keep = s.expiresAt;
    s.expiresAt = new Date(Date.now() - 1000).toISOString();
    const probs = (await t.call('GET', '/problems', { cookie: admin })).json as { id: string; title: string }[];
    expect(probs.find((p) => p.id.startsWith('push-ended:'))?.title).toMatch(/^Erinnerungen auf „.+“ \(.+\) beendet$/);
    // wieder angemeldet (neues Abo, gleiches Gerät) ⇒ Hinweis weg
    s.expiresAt = keep;
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: phone().sub });
    expect(
      ((await t.call('GET', '/problems', { cookie: admin })).json as { id: string }[]).some((p) => p.id.startsWith('push-ended:')),
    ).toBe(false);
    // Abmelden (Sitzung weg) ist gewollt ⇒ kein Hinweis
    getDb().sessions = getDb().sessions.filter((x) => x.id !== s.id);
    expect(
      ((await t.call('GET', '/problems', { cookie: admin })).json as { id: string }[]).some((p) => p.id.startsWith('push-ended:')),
    ).toBe(false);
    warn.mockRestore();
  });
});
