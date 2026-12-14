// Bereich „Musik“: „Kurz gemeldet“ – Meldungen zum Thema des Nachrichtensenders (Server-Antwort simuliert, die Testumgebung
// erreicht weder Sender noch Feeds).
import type { Page } from '@playwright/test';
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData } from './helpers.ts';

freshData();
const SHOTS = process.env.HOME_SHOTS; // Ordner für Bilder (nur auf Wunsch)

const NEWS = {
  topic: 'G20-Gipfel hat in Miami begonnen',
  items: [
    { title: 'Neue Euroscheine zeigen Vögel', text: null, at: '2026-12-14T18:30:00Z', source: 'rbb24', hit: false, heard: null },
    {
      title: 'G20-Treffen in Miami eröffnet',
      text: 'Die Staats- und Regierungschefs beraten über Handel und Klima. Erste Ergebnisse werden am Abend erwartet.',
      at: '2026-12-14T18:00:00Z',
      source: 'tagesschau',
      hit: true,
      heard: '2026-12-14T19:58:00Z',
    },
    {
      title: 'Westendbrücke: Teile werden eingehoben',
      text: 'Kurz vor Weihnachten hebt ein großer Kran Bauteile über die Ringbahn.',
      at: '2026-12-14T17:50:00Z',
      source: 'rbb24',
      hit: false,
      heard: '2026-12-14T19:31:00Z',
    },
    {
      title: 'Proteste am Rande des Gipfels',
      text: 'Vor dem Tagungsort demonstrieren mehrere tausend Menschen.',
      at: '2026-12-14T17:10:00Z',
      source: 'tagesschau',
      hit: true,
      heard: '2026-12-14T19:58:00Z',
    },
  ],
  updated: new Date().toISOString(),
};

async function simulate(page: Page) {
  await page.route(/dispatcher\.rndfnk\.com|streamabc\.net|stream\.rs2\.de/, (r) => r.abort());
  await page.route('**/api/home/logo/*', (r) => r.fulfill({ status: 404, json: {} }));
  await page.addInitScript(() => {
    // Ton „läuft“ ohne Netz
    const store = new WeakMap<object, string>();
    Object.defineProperty(HTMLMediaElement.prototype, 'src', {
      configurable: true,
      get() {
        return store.get(this) ?? '';
      },
      set(v: string) {
        store.set(this, v);
      },
    });
    HTMLMediaElement.prototype.play = () => Promise.resolve();
  });
  await page.route('**/api/home/onair/*', (r) =>
    r.fulfill({ json: r.request().url().endsWith('/info') ? { artist: null, title: NEWS.topic } : { artist: null, title: null } }),
  );
  await page.route('**/api/home/news/*', (r) => r.fulfill({ json: NEWS }));
}

test.describe('Home: Kurz gemeldet', () => {
  test.use({ storageState: auth('admin') });
  test.beforeAll(async () => {
    await adminApi('/settings', { features: { home: true } }, 'PUT');
  });
  test.afterAll(async () => {
    await adminApi('/settings', { features: { home: false } }, 'PUT');
  });

  test('iPad: Meldungen zum Thema neben dem Player, nur beim Nachrichtensender, ohne Links', async ({ page }) => {
    await simulate(page);
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    const news = page.getByRole('region', { name: 'Kurz gemeldet' });
    await expect(news).toHaveCount(0);
    await page.getByRole('button', { name: 'rbb24 Inforadio' }).click();
    // neueste oben, Meldungen zum Radio-Thema markiert
    await expect(news.locator('.news-item b')).toHaveText(NEWS.items.map((n) => n.title));
    await expect(news.locator('.news-item').nth(1).locator('.news-tag')).toHaveText('Gerade im Radio');
    await expect(news.locator('.news-item').nth(2).locator('.news-tag')).toHaveText(/^Im Radio um \d\d:\d\d$/);
    await expect(news.locator('.news-item').first().locator('.news-tag')).toHaveCount(0);
    await expect(news.locator('a')).toHaveCount(0);
    await expect(news.locator('.card-head .sub')).toHaveText(/^Stand \d\d:\d\d$/);
    // Meldungen stehen rechts neben dem Player unter den Sendern und passen ganz auf den Bildschirm
    const stage = await page.getByRole('region', { name: 'Läuft gerade' }).boundingBox();
    const shelf = await page.getByRole('region', { name: 'Musik wählen' }).boundingBox();
    const box = await news.boundingBox();
    expect(box!.x).toBeGreaterThan(stage!.x + stage!.width - 1);
    expect(box!.y).toBeGreaterThan(shelf!.y + shelf!.height - 1);
    expect(box!.y + box!.height).toBeLessThanOrEqual(IPAD.height);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/kurz-gemeldet-ipad.png` });
    await page.getByRole('region', { name: 'Läuft gerade' }).getByRole('button', { name: 'Nächster Sender' }).click();
    await expect(news).toHaveCount(0);
  });

  test('nur im Reiter Radio: bei Alben verschwindet die Karte, zurück bei Radio', async ({ page }) => {
    await simulate(page);
    await page.route('**/api/home/plex', (r) => r.fulfill({ json: { configured: true } }));
    await page.route('**/api/home/plex/browse/*', (r) => r.fulfill({ json: { items: [] } }));
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    await page.getByRole('button', { name: 'rbb24 Inforadio' }).click();
    const news = page.getByRole('region', { name: 'Kurz gemeldet' });
    await expect(news).toBeVisible();
    await page.getByRole('tab', { name: 'Alben' }).click();
    await expect(news).toHaveCount(0);
    await page.getByRole('tab', { name: 'Radio' }).click();
    await expect(news).toBeVisible();
  });

  test('Quellen lange nicht erreicht ⇒ „Nicht aktuell“ mit dem letzten Stand', async ({ page }) => {
    await simulate(page);
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    const pageNow = await page.evaluate(() => Date.now()); // Uhr der App ist in den Tests fest gestellt
    await page.route('**/api/home/news/*', (r) => r.fulfill({ json: { ...NEWS, updated: new Date(pageNow - 40 * 60_000).toISOString() } }));
    await page.getByRole('button', { name: 'rbb24 Inforadio' }).click();
    const sub = page.getByRole('region', { name: 'Kurz gemeldet' }).locator('.card-head .sub');
    await expect(sub).toHaveText(/^Nicht aktuell · Stand \d\d:\d\d$/);
  });

  test('iPhone: Meldungen unter dem Regal', async ({ page }) => {
    await simulate(page);
    await page.setViewportSize(IPHONE);
    await page.goto('/#/home');
    await page.getByRole('button', { name: 'rbb24 Inforadio' }).click();
    const news = page.getByRole('region', { name: 'Kurz gemeldet' });
    await expect(news.locator('.news-item')).toHaveCount(4);
    if (SHOTS) {
      await news.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${SHOTS}/kurz-gemeldet-iphone.png` });
    }
  });
});
