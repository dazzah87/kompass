// Ring um Play/Pause: bei Plex füllt er sich bis zum Ende des Titels, beim Radio (kein Ende) ist er geschlossen, solange es
// läuft. In „Musik“ und in der Musik-Karte der Startseite. Der Ton ist simuliert: `seek` setzt die Stelle im Titel.
import type { Page } from '@playwright/test';
import { test, expect, auth, adminApi, IPHONE, freshData, settled } from './helpers.ts';

freshData();
const SHOTS = process.env.HOME_SHOTS; // Ordner für Bilder (nur auf Wunsch)
const WALL = { width: 1024, height: 748 };
const LENGTH = 200; // Sekunden

async function simulate(page: Page) {
  await page.addInitScript(() => {
    const proto = HTMLMediaElement.prototype;
    Object.defineProperty(proto, 'src', { configurable: true, get: () => '', set: () => {} });
    proto.play = function () {
      Object.assign(window, { player: this });
      setTimeout(() => this.dispatchEvent(new Event('playing')), 50);
      return Promise.resolve();
    };
  });
  await page.route('**/api/home/onair/*', (r) => r.fulfill({ json: { artist: null, title: null } }));
  await page.route('**/api/home/plex', (r) => r.fulfill({ json: { configured: true } }));
  await page.route('**/api/home/plex/browse/*', (r) => r.fulfill({ json: { items: [] } }));
  await page.route('**/api/home/plex/cover/*', (r) => r.fulfill({ status: 404 }));
  const track = { id: '1', title: 'Lied 1', artist: 'Band 1', album: 'Album 1', duration: LENGTH * 1000, cover: null, playable: true };
  await page.route('**/api/home/plex/search?*', (r) => r.fulfill({ json: { items: [], tracks: [track] } }));
}
const seek = (page: Page, at: number) =>
  page.evaluate((t) => {
    const a = (window as unknown as { player: HTMLAudioElement }).player;
    Object.defineProperty(a, 'currentTime', { configurable: true, get: () => t });
    a.dispatchEvent(new Event('timeupdate'));
  }, at);
const playLied = async (page: Page) => {
  await page.getByRole('searchbox', { name: 'Plex durchsuchen' }).fill('Lied');
  await page.getByRole('button', { name: /Lied 1/ }).click();
};
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => void (document.documentElement.dataset.theme = t), theme);
    await settled(page);
    await page.screenshot({ path: `${SHOTS}/${name}-${theme}.png` });
  }
};

test.describe('Ring um Play/Pause', () => {
  test.use({ storageState: auth('admin') });
  test.beforeAll(() => adminApi('/settings', { features: { home: true } }, 'PUT'));
  test.afterAll(() => adminApi('/settings', { features: { home: false } }, 'PUT'));

  test('Wand-iPad: folgt dem Titel, auch auf der Startseite; Radio ⇒ geschlossen', { tag: '@safari' }, async ({ page }) => {
    await simulate(page);
    await page.setViewportSize(WALL);
    await page.goto('/#/home');
    const stage = page.getByRole('region', { name: 'Läuft gerade' });
    await expect(stage.locator('.home-ring')).toHaveCount(0); // nichts geladen ⇒ kein Ring
    await playLied(page);
    const bar = page.getByRole('progressbar', { name: 'Fortschritt im Titel' });
    await expect(bar).toHaveAttribute('aria-valuenow', '0');
    await seek(page, LENGTH / 4);
    await expect(bar).toHaveAttribute('aria-valuenow', '25');
    await expect(bar).toHaveAttribute('aria-valuetext', '0:50 von 3:20');
    await expect(bar.locator('.home-ring-part')).toHaveAttribute('stroke-dasharray', '25 100');
    // erst messen, wenn der Ton da ist: beim Verbinden dreht sich der Ring, gedreht ist sein Rahmen größer
    await expect(stage.locator('.home-ring.busy')).toHaveCount(0);
    // der Ring liegt mit Abstand um den Knopf, die Bühne scrollt dadurch nicht
    const [ring, btn] = [(await bar.boundingBox())!, (await stage.getByRole('button', { name: 'Pause' }).boundingBox())!];
    expect(Math.round(ring.width - btn.width)).toBe(14);
    expect(Math.round(btn.x - ring.x)).toBe(7);
    expect(await stage.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
    await shot(page, 'musik');

    await page.evaluate(() => void (location.hash = '#/start'));
    const card = page.locator('.bd-music');
    await expect(card.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
    await seek(page, LENGTH * 0.6);
    await expect(card.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '60');
    const pause = (await card.getByRole('button', { name: 'Pause' }).boundingBox())!;
    expect(Math.min(pause.width, pause.height)).toBeGreaterThanOrEqual(44);
    await shot(page, 'start');

    await page.evaluate(() => void (location.hash = '#/home'));
    await page.getByRole('tab', { name: 'Radio' }).click();
    await page.getByRole('button', { name: 'radioeins' }).click();
    await expect(bar).toHaveCount(0); // ohne Ende kein „Fortschritt“
    await expect(stage.locator('.home-ring:not(.busy) .home-ring-part')).toHaveAttribute('stroke-dasharray', '100 100');
    await shot(page, 'radio');
    await stage.getByRole('button', { name: 'Pause' }).click();
    await expect(stage.locator('.home-ring-part')).toHaveCount(0);
  });

  test('iPhone: Ring in der Player-Leiste', async ({ page }) => {
    await simulate(page);
    await page.setViewportSize(IPHONE);
    await page.goto('/#/home');
    await playLied(page);
    await seek(page, LENGTH / 2);
    await expect(page.locator('.mini-player').getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
    await shot(page, 'iphone');
  });
});
