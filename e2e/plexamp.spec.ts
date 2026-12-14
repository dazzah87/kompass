// HomeKit-Karte „Plexamp“: zeigt, was auf dem eigenen Plex-Server läuft, und öffnet die App. Plex ist hier simuliert
// (die Testumgebung hat keinen Plex-Server); Verbinden unter Einstellungen → Funktionen.
import type { Page } from '@playwright/test';
import { test, expect, auth, adminApi, IPAD, freshData } from './helpers.ts';

freshData();

const SHOTS = process.env.HOME_SHOTS; // Ordner für Bilder (nur auf Wunsch)
const NOW = [
  { key: '1', title: 'Ein langer Liedtitel, der nicht in eine Zeile passt, auch am iPad nicht', artist: 'Band 1', album: 'Album 1', player: 'iPhone', playing: true, cover: 'c1' },
  { key: '2', title: 'Lied 2', artist: 'Band 2', album: null, player: 'Wohnzimmer', playing: false, cover: null },
];
const IPAD_UA = 'Mozilla/5.0 (iPad; CPU OS 16_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1';
const plex = (page: Page, body: unknown) => page.route('**/api/home/plex', (r) => r.fulfill({ json: body }));

test.describe('Plexamp', () => {
  test.use({ storageState: auth('admin') });
  test.beforeAll(async () => { await adminApi('/settings', { features: { home: true } }, 'PUT'); });
  test.afterAll(async () => { await adminApi('/settings', { features: { home: false } }, 'PUT'); });

  test('ohne Verbindung keine Karte; verbunden: Titel, Interpret, Gerät, Pausiert, Knopf „Plexamp öffnen“ nur auf Apple-Geräten', async ({ page }) => {
    await plex(page, { configured: false, now: [], error: null });
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    await expect(page.getByRole('region', { name: 'Musik' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Plexamp' })).toHaveCount(0);

    await page.unroute('**/api/home/plex');
    await plex(page, { configured: true, now: NOW, error: null });
    await page.reload();
    const card = page.getByRole('region', { name: 'Plexamp' });
    await expect(card.getByRole('listitem')).toHaveCount(2);
    await expect(card.getByRole('listitem').first()).toContainText('Band 1 – Album 1');
    await expect(card.getByRole('listitem').nth(1)).toContainText('Pausiert · Wohnzimmer');
    // Chromium unter Linux ist kein Apple-Gerät: dort fehlt der Knopf (plexamp:// liefe ins Leere)
    await expect(card.getByRole('link', { name: 'Plexamp öffnen' })).toHaveCount(0);
    const title = card.locator('.plex-track b').first();
    expect(await title.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true); // gekürzt (…), nicht übergelaufen
    const box = await card.boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(IPAD.width);
  });

  test('am iPad (Safari) öffnet der Knopf die App, am Wand-iPad fehlt er; Fehler von Plex steht in der Karte', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: auth('admin'), viewport: IPAD, userAgent: IPAD_UA });
    const page = await ctx.newPage();
    await plex(page, { configured: true, now: [], error: 'Plex-Server nicht erreichbar' });
    await page.goto('/#/home');
    const card = page.getByRole('region', { name: 'Plexamp' });
    await expect(card.getByRole('link', { name: 'Plexamp öffnen' })).toHaveAttribute('href', 'plexamp://');
    await expect(card).toContainText('Plex-Server nicht erreichbar');
    await ctx.close();
    // Gegenprobe Wand-iPad: Karte ja, Knopf nein (dort ist Plexamp meist nicht installiert)
    const wall = await browser.newContext({ storageState: auth('wall'), viewport: IPAD, userAgent: IPAD_UA });
    const wp = await wall.newPage();
    await plex(wp, { configured: true, now: NOW, error: null });
    await wp.goto('/#/home');
    await expect(wp.getByRole('region', { name: 'Plexamp' }).getByRole('listitem')).toHaveCount(2);
    await expect(wp.getByRole('link', { name: 'Plexamp öffnen' })).toHaveCount(0);
    await wall.close();
  });

  test('Einstellungen: Karte nur mit HomeKit; Verbinden zeigt die Antwort von Plex, der Schlüssel bleibt verdeckt', async ({ page }) => {
    await page.route('**/api/plex/connect', (r) => r.fulfill({ status: 400, json: { error: 'Plex-Schlüssel stimmt nicht' } }));
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings?tab=features');
    const card = page.locator('#plex-settings');
    await expect(card).toContainText('Nicht verbunden');
    await card.getByRole('button', { name: 'Verbinden' }).click();
    await expect(card.getByLabel('Adresse des Plex-Servers')).toHaveValue('http://127.0.0.1:32400');
    await expect(card.getByLabel('Plex-Schlüssel (X-Plex-Token)')).toHaveAttribute('type', 'password');
    await card.getByLabel('Plex-Schlüssel (X-Plex-Token)').fill('abcdefgh1234');
    await card.getByRole('button', { name: 'Verbinden' }).click();
    await expect(card.getByText('Plex-Schlüssel stimmt nicht')).toBeVisible();
    if (SHOTS) await card.screenshot({ path: `${SHOTS}/plex-einstellung-ipad.png` });
  });

  test('Bild iPad', async ({ browser }) => {
    test.skip(!SHOTS, 'nur mit HOME_SHOTS');
    const ctx = await browser.newContext({ storageState: auth('admin'), viewport: IPAD, userAgent: IPAD_UA });
    const page = await ctx.newPage();
    await page.route(/dispatcher\.rndfnk\.com|streamabc\.net|stream\.rs2\.de/, (r) => r.abort());
    await page.route('**/api/home/plex/cover/*', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><rect width="2" height="2" fill="#3d6b7a"/><circle cx="1" cy="1" r=".5" fill="#e8c26a"/></svg>' }));
    await plex(page, { configured: true, now: NOW, error: null });
    await page.goto('/#/home');
    await expect(page.getByRole('region', { name: 'Plexamp' }).locator('img')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/plex-ipad.png` });
    await ctx.close();
  });
});
