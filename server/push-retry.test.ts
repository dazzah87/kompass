// Neue Versuche bei gestörter Zustellung laufen neben der Prüfrunde: ein gestörtes Handy hält die anderen nicht auf.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetPushFailures, setRetryDelays, setSender } from './push/send.ts';
import { checkReminders } from './push/service.ts';
import { getDb } from './store.ts';
import { testApp } from './test-utils';
import { phone } from './test-push.ts';

vi.mock('./macSleep.ts', () => ({ macSleepMinutes: async () => null }));

const at = Math.ceil(Date.now() / 60_000) * 60_000 + 30 * 86_400_000;
const good = phone();
const bad = phone();
let badStatus = 403;
let sentTo: string[] = [];
const tries = (p: ReturnType<typeof phone>) => sentTo.filter((u) => u === p.sub.endpoint).length;

beforeEach(async () => {
  const t = testApp();
  const admin = await t.setupAdmin();
  const parent = await t.userCookie(admin, 'eltern1', 'member');
  for (const c of getDb().calendars) if (c.provider === 'demo') c.enabled = false;
  for (const p of [good, bad]) await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: p.sub });
  const me = getDb().users.find((u) => u.id === parent.user.id)!;
  me.reminders.weekly = false; // sonst käme je nach Testtag die Wochenvorschau dazu
  const start = at + 60 * 60_000;
  await t.call('POST', '/events', {
    cookie: admin,
    body: {
      title: 'Zahnarzt',
      start: new Date(start).toISOString(),
      end: new Date(start + 3600_000).toISOString(),
      allDay: false,
      memberIds: [parent.user.memberId],
      reminders: [60],
    },
  });
  getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
  sentTo = [];
  resetPushFailures();
  setSender(async (url) => {
    sentTo.push(url);
    return { status: url === bad.sub.endpoint ? badStatus : 201 };
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});
const soon = () => new Promise((r) => setTimeout(r, 60));

describe('Neue Versuche nach gescheiterter Zustellung', () => {
  it('Dienst gestört (503): die Runde ist sofort fertig, der neue Versuch kommt später', async () => {
    badStatus = 503;
    setRetryDelays([30, 30]);
    await checkReminders(at);
    expect(tries(bad)).toBe(1); // nicht auf die neuen Versuche gewartet
    expect(tries(good)).toBe(1);
    badStatus = 201;
    await vi.waitFor(() => expect(tries(bad)).toBe(2));
    await soon();
    expect(tries(bad)).toBe(2); // angekommen ⇒ kein dritter
    expect(tries(good)).toBe(1);
  });

  it('endgültig abgelehnt (403): kein neuer Versuch', async () => {
    badStatus = 403;
    setRetryDelays([0, 0]);
    await checkReminders(at);
    await soon();
    expect(tries(bad)).toBe(1);
  });

  it('inzwischen abgemeldet: der neue Versuch entfällt', async () => {
    badStatus = 503;
    setRetryDelays([20, 20]);
    await checkReminders(at);
    getDb().pushSubs = getDb().pushSubs.filter((s) => s.endpoint !== bad.sub.endpoint);
    await soon();
    expect(tries(bad)).toBe(1);
  });
});
