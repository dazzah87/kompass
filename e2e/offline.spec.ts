// Letzter Stand bei Ausfall: Kompass-Rechner nicht erreichbar ⇒ die App zeigt weiter den zuletzt geladenen Stand
// (mit Hinweis „Stand von …“), Blättern geht im Vorrat; abgemeldet ⇒ nichts bleibt auf dem Gerät.
import { LIVE_PING_MS, LIVE_STALE_MS } from '../shared/live.ts';
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData, noon } from './helpers.ts';

freshData();

const at = (daysFromToday: number, h: number) => { const d = new Date(); d.setDate(d.getDate() + daysFromToday); d.setHours(h, 0, 0, 0); return d; };

test.describe('Letzter Stand bei Ausfall', () => {
  test.use({ storageState: auth('admin') });

  test.beforeAll(async () => {
    await adminApi('/events', { title: 'Offline heute', start: at(0, 10).toISOString(), end: at(0, 11).toISOString(), allDay: false, memberIds: [] });
    await adminApi('/events', { title: 'Offline nächste Woche', start: at(7, 10).toISOString(), end: at(7, 11).toISOString(), allDay: false, memberIds: [] });
  });

  for (const [name, size] of [['iPad', IPAD], ['iPhone', IPHONE]] as const) {
    test(`Rechner weg: letzter Stand sofort da, Hinweis, Blättern im Vorrat (${name})`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/#/calendar');
      await expect(page.getByText('Offline heute').first()).toBeVisible();
      await expect.poll(() => page.evaluate(() => localStorage.getItem('pk.snapshot')?.includes('Offline nächste Woche') ?? false), { timeout: 10_000 }).toBe(true);

      // Kompass-Rechner nicht erreichbar (keine Antwort – wie Mac im Ruhezustand)
      await page.route('**/api/**', (r) => r.abort('connectionrefused'));
      await page.reload();
      await expect(page.getByText('Offline heute').first()).toBeVisible(); // ohne Server, aus dem gemerkten Stand
      const bar = page.getByRole('status').filter({ hasText: 'Keine Verbindung zum Kompass-Rechner' });
      await expect(bar).toBeVisible({ timeout: 10_000 });
      await expect(bar).toContainText(/Stand von \d\d:\d\d Uhr/);
      await page.screenshot({ path: `test-results/offline-${name}.png` });
      // iPad (Woche): nächste Woche nie angesehen, aber im Vorrat (2 Monate)
      if (name === 'iPad') {
        await page.getByRole('button', { name: 'Weiter' }).click();
        await expect(page.getByText('Offline nächste Woche').first()).toBeVisible();
      }

      // wieder erreichbar ⇒ Hinweis verschwindet
      await page.unroute('**/api/**');
      await expect(bar).toBeHidden({ timeout: 15_000 });
    });
  }

  test('abgemeldet (z. B. Sitzung abgelaufen) ⇒ gemerkter Stand wird vom Gerät gelöscht', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('pk.snapshot') !== null), { timeout: 10_000 }).toBe(true);
    await page.route('**/api/auth/status', (r) => r.fulfill({ json: { setupRequired: false, user: null } }));
    await page.reload();
    await expect(page.getByRole('button', { name: /Anmelden/ })).toBeVisible();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('pk.snapshot'))).toBeNull();
  });
});

test.describe('Live-Verbindung mit Herzschlag', () => {
  test.use({ storageState: auth('admin') });
  test('bleibt der Herzschlag aus (Safari hält tote Verbindungen offen), verbindet die App sich selbst neu', async ({ page }) => {
    await page.clock.install({ time: noon() });
    let streams = 0;
    page.on('request', (r) => { if (new URL(r.url()).pathname === '/api/stream') streams++; });
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect.poll(() => streams).toBe(1);
    // Uhr im Browser läuft 85 s vor, der Server pingt in Echtzeit ⇒ kein Lebenszeichen in dieser Zeit = tote Verbindung
    await page.clock.runFor(LIVE_STALE_MS + LIVE_PING_MS);
    await expect.poll(() => streams).toBe(2);
  });
});
