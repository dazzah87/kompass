// Entwurf Startseite: alle eingeschalteten Bereiche als Kacheln; gleichzeitige Termine stehen unter einer Uhrzeit.
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData, midweek } from './helpers.ts';

freshData();
test.use({ storageState: auth('admin') });

test('Startseite zeigt nur eingeschaltete Bereiche, Kopf öffnet den Bereich', { tag: '@safari' }, async ({ page }) => {
  await adminApi('/settings', { features: { home: false, contacts: true, vacation: false } }, 'PUT');
  await page.setViewportSize(IPAD);
  await page.goto('/#/start');
  const heads = page.locator('.st-head h2');
  await expect(heads).toHaveText(['Heute', 'Aufgaben', 'Listen', 'Lokales']); // Schule steht in „Heute“
  // Uhrzeit und Datum nur einmal: in der Kopfzeile
  await expect(page.locator('.clock')).toHaveCount(1);
  await page.locator('.st-head', { hasText: 'Aufgaben' }).click();
  await expect(page).toHaveURL(/#\/chores$/);
});

test('Schultag steht in „Heute“, Tipp öffnet den Stundenplan; ohne Kalender wieder eigene Kachel', async ({ page }) => {
  await page.clock.setSystemTime(new Date(midweek().setHours(7, 0))); // vor Schulbeginn an einem Schultag
  await page.setViewportSize(IPAD);
  await page.goto('/#/start');
  const row = page.locator('.st-ev', { hasText: 'Schule' });
  await expect(row).toContainText(/\d+ Std\. · bis \d\d:\d\d/);
  await row.click();
  await expect(page).toHaveURL(/#\/school$/);
  await adminApi('/settings', { features: { calendar: false } }, 'PUT');
  await page.goto('/#/start');
  await expect(page.locator('.st-head h2').first()).toHaveText('Schule');
  await adminApi('/settings', { features: { calendar: true } }, 'PUT');
});

test('gleichzeitige Termine unter einer Uhrzeit, auch am iPhone', async ({ page }) => {
  const s = new Date();
  s.setHours(12, 30, 0, 0); // nach „Termin 12“ (läuft um 12:00), vor den übrigen Testterminen
  const e = new Date(+s + 60 * 60_000);
  for (const [title, who] of [
    ['Fußball', 'm-3'],
    ['Elternabend', 'm-2'],
  ] as const)
    await adminApi('/events', { title, start: s.toISOString(), end: e.toISOString(), allDay: false, memberIds: [who] });
  await page.setViewportSize(IPHONE);
  await page.goto('/#/start');
  const group = page.locator('.st-group', { has: page.locator('.st-time', { hasText: '12:30' }) });
  await expect(group.locator('.st-ev b')).toHaveText(['Fußball', 'Elternabend']);
  await group.locator('.st-ev', { hasText: 'Fußball' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('Kacheln überlappen nie; „Kompakt“ unter Anzeige zeigt je Bereich eine Zeile', async ({ page }) => {
  await adminApi('/settings', { features: { contacts: true, vacation: true } }, 'PUT');
  await page.setViewportSize(IPAD);
  await page.goto('/#/start');
  const tiles = page.locator('.st-tile');
  await expect(tiles.first()).toBeVisible();
  // nach dem Laden (Kacheln wachsen, das Raster passt sich an): keine zwei Kacheln übereinander
  const overlaps = () =>
    tiles.evaluateAll((els) => {
      const r = els.map((e) => e.getBoundingClientRect());
      return r.filter((a, i) => r.slice(i + 1).some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom))
        .length;
    });
  await expect(page.locator('.st-tile', { hasText: 'Lokales' })).toBeVisible();
  await expect.poll(overlaps).toBe(0);
  await page.goto('/#/settings');
  await page.locator('.tab', { hasText: 'Anzeige' }).click();
  await page.locator('.set-row', { hasText: 'Darstellung' }).getByRole('radio', { name: 'Kompakt' }).click();
  await page.goto('/#/start');
  const chores = page.locator('.st-tile', { has: page.locator('h2', { hasText: 'Aufgaben' }) });
  await expect(chores).toHaveClass(/short/);
  await expect(chores.locator('.st-line-val')).toHaveText(/offen|erledigt/);
  await expect(chores.locator('.st-body')).toHaveCount(0);
  await adminApi('/settings', { features: { contacts: false, vacation: false } }, 'PUT');
});
