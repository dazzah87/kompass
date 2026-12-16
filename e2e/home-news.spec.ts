// Bereich „Musik“: „Kurz gemeldet“ – Meldungen zum Thema des Nachrichtensenders (Server-Antwort simuliert, die Testumgebung
// erreicht weder Sender noch Feeds).
import type { Page } from '@playwright/test';
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData, noon } from './helpers.ts';

freshData();
const SHOTS = process.env.HOME_SHOTS; // Ordner für Bilder (nur auf Wunsch)

const TOPIC = 'G20-Gipfel hat in Miami begonnen';
const g20 = {
  title: 'G20-Treffen in Miami eröffnet',
  text: 'Die Staats- und Regierungschefs beraten über Handel und Klima. Erste Ergebnisse werden am Abend erwartet.',
  at: '2026-12-14T18:00:00Z',
  source: 'tagesschau',
};
const NEWS = {
  entries: [
    { topic: TOPIC, at: '2026-12-14T19:58:00Z', items: [g20] },
    {
      topic: 'Westendbrücke: Kran hebt Bauteile über die Ringbahn',
      at: '2026-12-14T19:41:00Z',
      items: [
        {
          title: 'Westendbrücke: Teile werden eingehoben',
          text: 'Kurz vor Weihnachten hebt ein großer Kran Bauteile über die Ringbahn.',
          at: '2026-12-14T17:50:00Z',
          source: 'rbb24',
        },
      ],
    },
    // Beitrag begann früher, die Meldung kam aber erst später ⇒ steht über der Westendbrücke, mit der Zeit der Meldung
    {
      topic: 'Kredite · Rechnungshof',
      at: '2026-12-14T19:20:00Z',
      found: '2026-12-14T19:50:00Z',
      items: [{ title: 'Rechnungshof: Land plant Kredite', text: 'Das Land will mehr Geld leihen.', at: null, source: 'tagesschau' }],
    },
    { topic: 'Interview mit der Wirtschaftssenatorin', at: '2026-12-14T19:31:00Z', items: [] },
  ],
  current: true,
  ear: 'live',
  updated: noon().toISOString(), // Uhr der App steht in den Tests auf 12:00 – sonst wäre der Stand nach Mitternacht „Nicht aktuell“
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
    r.fulfill({ json: r.request().url().endsWith('/info') ? { artist: null, title: TOPIC } : { artist: null, title: null } }),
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

  test('iPad: Themen aus dem Radio neben dem Player, nur beim Nachrichtensender, ohne Links', async ({ page }) => {
    await simulate(page);
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    const news = page.getByRole('region', { name: 'Kurz gemeldet' });
    await expect(news).toHaveCount(0);
    await page.getByRole('button', { name: 'rbb24 Inforadio' }).click();
    // je Thema ein Eintrag mit einer Meldung, neuestes oben; das laufende trägt rechts ein rotes „Live“, die anderen ihre Uhrzeit
    const topics = news.locator('.news-topic-entry');
    // Überschrift = Titel der Meldung (nur einmal); ältere Themen ohne Meldung fallen weg, gehörte Stichworte nie zu sehen
    await expect(topics.locator('.news-topic')).toHaveText([
      g20.title,
      'Rechnungshof: Land plant Kredite',
      'Westendbrücke: Teile werden eingehoben',
    ]);
    const live = topics.first().locator('.news-tag');
    await expect(live).toHaveText('Live');
    await expect(live).toHaveCSS('background-color', 'rgb(198, 61, 49)');
    const [tag, title] = [await live.boundingBox(), await topics.first().locator('.news-topic').boundingBox()];
    expect(tag!.x).toBeGreaterThan(title!.x + title!.width - 1);
    await expect(topics.first().locator('.news-item p')).toHaveText(g20.text);
    await expect(topics.first().getByText(g20.title)).toHaveCount(1);
    await expect(topics.nth(1).locator('.news-tag')).toHaveText(/^\d\d:\d\d$/);
    // eine Uhrzeit je Eintrag (rechts im Kopf), als schlichter Text – unter der Meldung nur die Quelle
    await expect(topics.nth(1).locator('.news-tag')).toHaveCSS('border-top-left-radius', '0px');
    await expect(topics.locator('.news-item .muted').first()).toHaveText(/^[a-z0-9]+$/);
    const found = await page.evaluate(() =>
      new Date('2026-12-14T19:50:00Z').toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
    );
    await expect(topics.nth(1).locator('.news-tag')).toHaveText(found);
    await expect(news.locator('a')).toHaveCount(0);
    await expect(news.locator('.card-head .sub')).toHaveText(/^Erkennt Themen · Stand \d\d:\d\d$/);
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

  test('Zustand des Mithörens steht im Kopf', async ({ page }) => {
    await simulate(page);
    let ear = 'live';
    await page.route('**/api/home/news/*', (r) => r.fulfill({ json: { ...NEWS, ear } }));
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    await page.getByRole('button', { name: 'rbb24 Inforadio' }).click();
    const sub = page.getByRole('region', { name: 'Kurz gemeldet' }).locator('.card-head .sub');
    await expect(sub).toHaveText(/^Erkennt Themen · Stand \d\d:\d\d$/);
    ear = 'pause';
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(sub).toHaveText(/^Erkennung gestört · Stand \d\d:\d\d$/, { timeout: 20_000 });
  });

  test('laufendes Thema ohne Meldung: nur „sucht …“, keine Stichworte; Musik/Werbung ⇒ Eintrag weg', async ({ page }) => {
    await simulate(page);
    let current = true;
    await page.route('**/api/home/news/*', (r) =>
      r.fulfill({
        json: {
          ...NEWS,
          current,
          entries: [{ topic: 'Brandenburgs Neuverschuldung zu hoch', at: '2026-12-14T20:00:00Z', items: [] }, ...NEWS.entries],
        },
      }),
    );
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    await page.getByRole('button', { name: 'rbb24 Inforadio' }).click();
    const news = page.getByRole('region', { name: 'Kurz gemeldet' });
    const first = news.locator('.news-topic-entry').first();
    // gehörte Stichworte (oft ungenau erkannt) stehen nie da, nur der Hinweis, dass Kompass sucht
    await expect(first.locator('.news-topic')).toHaveText('Kompass sucht die Meldung dazu …');
    await expect(first.locator('.news-tag')).toHaveText('Live');
    // Hinweis und „Live“ auf einer Höhe (Mitte an Mitte)
    const [w, l] = [await first.locator('.news-topic').boundingBox(), await first.locator('.news-tag').boundingBox()];
    expect(Math.abs(w!.y + w!.height / 2 - (l!.y + l!.height / 2))).toBeLessThan(1.5);
    await expect(news).not.toContainText('Neuverschuldung');
    current = false;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(first.locator('.news-topic')).toHaveText(NEWS.entries[0]!.items[0]!.title, { timeout: 20_000 });
    await expect(first.locator('.news-tag')).toHaveText(/^\d\d:\d\d$/);
  });

  test('iPhone: Meldungen unter dem Regal', async ({ page }) => {
    await simulate(page);
    await page.setViewportSize(IPHONE);
    await page.goto('/#/home');
    await page.getByRole('button', { name: 'rbb24 Inforadio' }).click();
    const news = page.getByRole('region', { name: 'Kurz gemeldet' });
    await expect(news.locator('.news-topic-entry')).toHaveCount(3);
    if (SHOTS) {
      await news.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${SHOTS}/kurz-gemeldet-iphone.png` });
    }
  });
});
