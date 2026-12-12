// Bereich „Home“ (Vorschau mit Beispieldaten): über Einstellungen an/aus, Musik-Karte bedienbar, Geräte mit Restzeit.
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData } from './helpers.ts';

freshData();
const SHOTS = process.env.HOME_SHOTS; // Ordner für Vorschau-Bilder (nur auf Wunsch)

test.describe('Home', () => {
  test.use({ storageState: auth('admin') });
  test.beforeAll(async () => { await adminApi('/settings', { features: { home: true } }, 'PUT'); });
  test.afterAll(async () => { await adminApi('/settings', { features: { home: false } }, 'PUT'); });

  test('Musik steuern, Sender wählen, Geräte mit Restzeit', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    const music = page.getByRole('region', { name: 'Musik' });
    await expect(music.getByText('radioeins').first()).toBeVisible();
    await music.getByRole('button', { name: 'Pause' }).click();
    await expect(music.getByText('Pausiert')).toBeVisible();
    await music.getByRole('button', { name: 'rbb24 Inforadio' }).click();
    await expect(music.locator('.home-now b')).toHaveText('rbb24 Inforadio');
    await expect(music.getByRole('button', { name: 'Pause' })).toBeVisible();
    await music.getByRole('button', { name: 'Lautsprecher: Wohnzimmer' }).click();
    await page.getByRole('button', { name: 'Küche' }).click();
    await expect(music.getByRole('button', { name: 'Lautsprecher: Küche' })).toBeVisible();
    await music.getByRole('button', { name: 'Lauter' }).click();
    await expect(music.getByRole('slider', { name: 'Lautstärke' })).toHaveValue('40');
    await expect(page.getByRole('article', { name: 'Waschmaschine' })).toContainText('noch 1 Std. 12 Min.');
    await expect(page.getByRole('article', { name: 'Trockner' })).toContainText('Fertig – bitte ausräumen');
  });

  test('Vorschau-Bilder iPad und iPhone, hell und dunkel', async ({ page }) => {
    test.skip(!SHOTS, 'nur mit HOME_SHOTS');
    for (const [name, size] of [['ipad', IPAD], ['iphone', IPHONE]] as const) {
      await page.setViewportSize(name === 'iphone' ? { width: size.width, height: 1330 } : size); // iPhone: ganze Seite auf einem Bild
      await page.goto('/#/home');
      await expect(page.getByRole('region', { name: 'Musik' })).toBeVisible();
      for (const theme of ['light', 'dark']) {
        await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/home-${name}-${theme === 'light' ? 'hell' : 'dunkel'}.png` });
      }
    }
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.getByRole('switch', { name: 'Home' }).scrollIntoViewIfNeeded();
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
    await page.screenshot({ path: `${SHOTS}/einstellung-ipad.png` });
  });
});
