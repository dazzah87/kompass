// Bereich „Musik“ mit Plex: ein Player (Bühne links, Regal rechts; iPhone Leiste unten). Plex ist hier simuliert (die
// Testumgebung hat keinen Plex-Server, die Antworten des Kompass-Rechners kommen aus page.route); Ton „läuft“ ohne Netz.
import type { Page } from '@playwright/test';
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData, expectWheelScrolls, settled } from './helpers.ts';

freshData();
const SHOTS = process.env.HOME_SHOTS; // Ordner für Bilder (nur auf Wunsch)
const COLORS = ['#3d6b7a', '#b5523b', '#6b5b95', '#88a65e', '#d9a441', '#2f4858'];
const album = (n: number) => ({
  kind: 'album',
  id: String(40 + n),
  title: n === 1 ? 'Ein sehr langer Albumtitel, der nicht in eine Kachel passt' : `Album ${n}`,
  sub: `Band ${n} · 20${10 + n}`,
  cover: `c${n}`,
});
const track = (n: number, playable = true) => ({
  id: String(100 + n),
  title: `Lied ${n}`,
  artist: 'Band 1',
  album: 'Album 1',
  duration: 180_000 + n * 7000,
  cover: 'c1',
  playable,
});

async function simulate(page: Page, configured = true) {
  await page.addInitScript(() => {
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
    // Ton kommt sofort (sonst zeigt die Bühne „Verbinde …“)
    HTMLMediaElement.prototype.play = function () {
      setTimeout(() => this.dispatchEvent(new Event('playing')));
      return Promise.resolve();
    };
  });
  await page.route(/dispatcher\.rndfnk\.com|streamabc\.net|stream\.rs2\.de/, (r) => r.abort());
  await page.route('**/api/home/plex', (r) => r.fulfill({ json: { configured } }));
  const sorts: (string | null)[] = [];
  await page.route('**/api/home/plex/browse/*', (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.endsWith('/album')) sorts.push(u.searchParams.get('sort'));
    return r.fulfill({
      json: {
        items: u.pathname.endsWith('/album')
          ? Array.from({ length: 24 }, (_, i) => album(i + 1))
          : [{ kind: 'artist', id: '30', title: 'Band 1', sub: null, cover: 'c2' }],
      },
    });
  });
  await page.route('**/api/home/plex/open/**', (r) =>
    r.fulfill({ json: { item: album(1), albums: [], tracks: [track(1), track(2, false), track(3), track(4)] } }),
  );
  await page.route('**/api/home/plex/search?*', (r) => r.fulfill({ json: { items: [album(2)], tracks: [track(3)] } }));
  await page.route('**/api/home/plex/cover/*', (r) => {
    const n = Number(r.request().url().split('/c').pop()) || 0;
    const c = COLORS[n % COLORS.length];
    return r.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><rect width="4" height="4" fill="${c}"/><circle cx="2" cy="2" r="1.2" fill="#f4efe6" opacity=".85"/><circle cx="2" cy="2" r=".25" fill="${c}"/></svg>`,
    });
  });
  return sorts;
}

test.describe('Musik mit Plex', () => {
  test.use({ storageState: auth('admin') });
  test.beforeAll(async () => {
    await adminApi('/settings', { features: { home: true } }, 'PUT');
  });
  test.afterAll(async () => {
    await adminApi('/settings', { features: { home: false } }, 'PUT');
  });

  test('ohne Plex: nur Radio im Regal, keine Reiter, keine Suche', async ({ page }) => {
    await simulate(page, false);
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    await expect(page.getByRole('button', { name: 'radioeins' })).toBeVisible();
    await expect(page.getByRole('tablist', { name: 'Quelle' })).toHaveCount(0);
    await expect(page.getByRole('searchbox')).toHaveCount(0);
    // der Hinweis nennt keine Reiter, die es ohne Plex nicht gibt
    await expect(page.getByText('Tippe an, was du hören möchtest')).toBeVisible();
    // die Sender füllen das Regal: groß, mit Namen, alle ohne Scrollen
    const picks = page.locator('.home-station');
    await expect(picks.locator('.home-station-name')).toHaveText(['rbb24 Inforadio', 'radioeins', 'JAM FM', '94,3 rs2']);
    await expect(picks.first().locator('.home-station-name')).toBeVisible();
    for (const height of [IPAD.height, 640]) {
      await page.setViewportSize({ width: 1024, height });
      const [shelf, last] = [
        (await page.locator('.shelf').boundingBox())!,
        (await picks.last().locator('.home-station-name').boundingBox())!,
      ];
      expect(last.y + last.height).toBeLessThanOrEqual(shelf.y + shelf.height);
      expect(last.y + last.height).toBeGreaterThan(shelf.y + shelf.height * 0.75);
      expect(await page.locator('.shelf-body').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
    }
  });

  test(
    'iPad: Album öffnen, Titel antippen ⇒ Bühne zeigt Titel und Quelle, nicht spielbares Format wird übersprungen; Radio beendet Plex',
    { tag: '@safari' },
    async ({ page }) => {
      const sorts = await simulate(page);
      await page.setViewportSize(IPAD);
      await page.goto('/#/home');
      const stage = page.getByRole('region', { name: 'Läuft gerade' });
      // nur Radio, Alben, Interpreten – keine Wiedergabelisten
      await expect(page.getByRole('tablist', { name: 'Quelle' }).getByRole('tab')).toHaveText(['Radio', 'Alben', 'Interpreten']);
      // Radio steht sofort, die Alben lädt das Regal schon im Hintergrund (ohne Tipp auf den Reiter)
      await expect.poll(() => sorts).toEqual(['new']);
      await page.getByRole('tab', { name: 'Alben' }).click();
      await expect(page.locator('.plex-tile')).toHaveCount(24);
      // Alben zuerst „Neueste“, A–Z auf Wunsch
      await expect(page.getByRole('button', { name: 'Neueste' })).toHaveAttribute('aria-pressed', 'true');
      expect(sorts).toEqual(['new']);
      // mindestens 12 Cover ganz sichtbar, ohne zu scrollen
      const body = (await page.locator('.shelf-body').boundingBox())!;
      const arts = await page
        .locator('.plex-tile .plex-art')
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
      expect(arts.filter((r) => r.top >= body.y && r.bottom <= body.y + body.height).length).toBeGreaterThanOrEqual(12);
      const long = page.locator('.plex-tile b').first();
      expect(await long.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true); // gekürzt, nicht übergelaufen
      await page.locator('.plex-tile').first().click();
      await expect(page.getByRole('button', { name: /Lied 2/ })).toBeDisabled();
      await page.getByRole('button', { name: /Lied 1/ }).click();
      await expect(stage.locator('.home-now b')).toHaveText('Lied 1');
      await expect(stage.locator('.stage-src')).toHaveText('Plex');
      await expect(stage.locator('.stage-tint')).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)'); // Farbe des Covers
      await expect(stage.locator('.home-onair')).toHaveText('Band 1 · Album 1');
      await stage.getByRole('button', { name: 'Nächster Titel' }).click();
      await expect(stage.locator('.home-now b')).toHaveText('Lied 3');
      await expect(page.getByRole('button', { name: /Lied 3/ })).toHaveAttribute('aria-current', 'true');
      await page.getByRole('button', { name: 'Alben' }).click(); // zurück
      await page.getByRole('button', { name: 'A–Z' }).click();
      await expect.poll(() => sorts.at(-1)).toBe('title');
      await page.getByRole('tab', { name: 'Radio' }).click();
      await page.getByRole('button', { name: 'radioeins' }).click();
      await expect(stage.locator('.home-now b')).toHaveText('radioeins');
      await expect(stage.locator('.stage-src')).toHaveText('Radio');
      await expect(stage.getByRole('button', { name: 'Nächster Sender' })).toBeEnabled();
    },
  );

  test('Mausrad über einem Cover scrollt das Regal', { tag: '@safari' }, async ({ page }) => {
    await simulate(page);
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    await page.getByRole('tab', { name: 'Alben' }).click();
    await expect(page.locator('.plex-tile')).toHaveCount(24);
    await expectWheelScrolls(page, page.locator('.plex-tile > :first-child').first());
  });

  test('Suche: Titel und Alben, Titel spielt sofort', async ({ page }) => {
    await simulate(page);
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    await page.getByRole('searchbox', { name: 'Plex durchsuchen' }).fill('Lie');
    await expect(page.getByRole('heading', { name: 'Titel' })).toBeVisible();
    await expect(page.locator('.plex-tile')).toHaveCount(1);
    await page.getByRole('button', { name: /Lied 3/ }).click();
    await expect(page.getByRole('region', { name: 'Läuft gerade' }).locator('.home-now b')).toHaveText('Lied 3');
    await page.getByRole('button', { name: 'Suche leeren' }).click();
    await expect(page.getByRole('tab', { name: 'Radio' })).toHaveAttribute('aria-selected', 'true');
  });

  // Titel mit Zuordnung (artistId/albumId), dazu Interpret und Album zum Öffnen
  const simulateLinks = async (page: Page) => {
    await simulate(page);
    const long = { ...track(1), artist: 'Ein Interpret mit sehr langem Namen', artistId: '30', album: album(1).title, albumId: '41' };
    const sampler = { ...track(3), artist: 'Gast', artistId: null, albumId: '41' };
    await page.route('**/api/home/plex/open/**', (r) =>
      r.fulfill({
        json: r.request().url().endsWith('/artist/30')
          ? { item: { kind: 'artist', id: '30', title: 'Band 1', sub: null, cover: 'c2' }, albums: [album(1), album(2)], tracks: [] }
          : { item: album(1), albums: [], tracks: [long, sampler] },
      }),
    );
    await page.route('**/api/home/plex/search?*', (r) => r.fulfill({ json: { items: [], tracks: [long, sampler] } }));
  };

  test('Wand-iPad: vom Player zum Interpreten und zum Album, die Musik läuft weiter', { tag: '@safari' }, async ({ page }) => {
    await simulateLinks(page);
    await page.setViewportSize({ width: 1024, height: 748 });
    await page.goto('/#/home');
    const stage = page.getByRole('region', { name: 'Läuft gerade' });
    const shelf = page.getByRole('region', { name: 'Musik wählen' });
    await page.getByRole('searchbox', { name: 'Plex durchsuchen' }).fill('Lied');
    await page.getByRole('button', { name: /Lied 1/ }).click();
    const [artist, albumBtn] = [
      stage.getByRole('button', { name: /^Interpret öffnen/ }),
      stage.getByRole('button', { name: /^Album öffnen/ }),
    ];
    await expect(artist).toBeVisible();
    // lange Namen: beide Knöpfe bleiben in der Bühne, nebeneinander, die Bühne scrollt nicht
    const [s, a, b] = [(await stage.boundingBox())!, (await artist.boundingBox())!, (await albumBtn.boundingBox())!];
    expect(a.x).toBeGreaterThanOrEqual(s.x);
    expect(b.x + b.width).toBeLessThanOrEqual(s.x + s.width);
    expect(b.x).toBeGreaterThanOrEqual(a.x + a.width);
    expect(await stage.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);

    await artist.click();
    await expect(page.getByRole('searchbox')).toHaveValue(''); // die Suche macht Platz
    await expect(page.getByRole('tab', { name: 'Interpreten' })).toHaveAttribute('aria-selected', 'true');
    await expect(shelf.locator('.plex-head-txt b')).toHaveText('Band 1');
    await settled(page);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/sprung-ipad.png` });
    await albumBtn.click();
    await expect(page.getByRole('tab', { name: 'Alben' })).toHaveAttribute('aria-selected', 'true');
    await expect(shelf.getByRole('button', { name: /Lied 1/ })).toHaveAttribute('aria-current', 'true');
    await expect(stage.getByRole('button', { name: 'Pause' })).toBeVisible();
    // zurück führt in die Liste; derselbe Sprung geht danach noch einmal und beginnt oben
    await shelf.getByRole('button', { name: 'Alben', exact: true }).click();
    await expect(page.locator('.plex-tile')).toHaveCount(24);
    await page.locator('.shelf-body').evaluate((e) => e.scrollTo(0, 200));
    await albumBtn.click();
    await expect(shelf.getByRole('button', { name: /Lied 1/ })).toBeVisible();
    expect(await page.locator('.shelf-body').evaluate((e) => e.scrollTop)).toBe(0);
    // Sampler: Interpret ohne Zuordnung ist Text, kein Knopf
    await shelf.getByRole('button', { name: /Lied 3/ }).click();
    await expect(stage.locator('.home-links')).toContainText('Gast');
    await expect(artist).toHaveCount(0);
    await expect(albumBtn).toBeVisible();
  });

  test(
    'iPhone: Sprung schließt den Player, auch von der Startseite; danach öffnet „Musik“ wieder normal',
    { tag: '@safari' },
    async ({ page }) => {
      await simulateLinks(page);
      await page.setViewportSize(IPHONE);
      await page.goto('/#/home');
      await page.getByRole('searchbox', { name: 'Plex durchsuchen' }).fill('Lied');
      await page.getByRole('button', { name: /Lied 1/ }).click();
      const bar = page.getByRole('group', { name: 'Player' });
      const sheet = page.getByRole('dialog', { name: 'Player' });
      await bar.getByRole('button', { name: /Player öffnen/ }).click();
      await expect(sheet.getByRole('button', { name: /^Album öffnen/ })).toBeVisible();
      await settled(page);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/sprung-iphone.png` });
      await sheet.getByRole('button', { name: /^Album öffnen/ }).click();
      await expect(sheet).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Alle abspielen' })).toBeInViewport();

      await page.evaluate(() => void (location.hash = '#/start'));
      await bar.getByRole('button', { name: /Player öffnen/ }).click();
      await sheet.getByRole('button', { name: /^Interpret öffnen/ }).click();
      await expect(sheet).toHaveCount(0);
      await expect(page).toHaveURL(/#\/home$/);
      await expect(page.locator('.plex-head-txt b')).toHaveText('Band 1');
      await page.evaluate(() => void (location.hash = '#/start'));
      await expect(page.locator('.plex-head-txt')).toHaveCount(0);
      await page.evaluate(() => void (location.hash = '#/home'));
      await expect(page.getByRole('tab', { name: 'Radio' })).toHaveAttribute('aria-selected', 'true');
    },
  );

  test('iPhone: Player-Leiste unten, antippen öffnet die Bühne', { tag: '@safari' }, async ({ page }) => {
    await simulate(page);
    await page.setViewportSize(IPHONE);
    await page.goto('/#/home');
    await expect(page.getByRole('region', { name: 'Läuft gerade' })).toHaveCount(0);
    await page.getByRole('tab', { name: 'Alben' }).click();
    await page.locator('.plex-tile').first().click();
    await page.getByRole('button', { name: 'Alle abspielen' }).click();
    const bar = page.getByRole('group', { name: 'Player' });
    await expect(bar).toContainText('Lied 1');
    const box = await bar.boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(IPHONE.width);
    await bar.getByRole('button', { name: /Player öffnen/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Player' });
    await expect(sheet.getByRole('button', { name: 'Nächster Titel' })).toBeVisible();
    await settled(page);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/musik-iphone-offen.png` });
  });

  test('Einstellungen: Karte „Plex“ nur mit Musik; Verbinden zeigt die Antwort von Plex, der Schlüssel bleibt verdeckt', async ({
    page,
  }) => {
    await page.route('**/api/plex/connect', (r) => r.fulfill({ status: 400, json: { error: 'Plex-Schlüssel stimmt nicht' } }));
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings?tab=features');
    const card = page.locator('#plex-settings');
    await expect(card).toContainText('Nicht verbunden');
    await card.getByRole('button', { name: 'Plex verbinden' }).click();
    await expect(card.getByLabel('Adresse des Plex-Servers')).toHaveValue('http://127.0.0.1:32400');
    await expect(card.getByLabel('Plex-Schlüssel (X-Plex-Token)')).toHaveAttribute('type', 'password');
    await card.getByLabel('Plex-Schlüssel (X-Plex-Token)').fill('abcdefgh1234');
    await card.getByRole('button', { name: 'Plex verbinden' }).click();
    await expect(card.getByText('Plex-Schlüssel stimmt nicht')).toBeVisible();
  });

  test('Bilder iPad (hell, dunkel) und iPhone', async ({ page }) => {
    test.skip(!SHOTS, 'nur mit HOME_SHOTS');
    await simulate(page);
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    await page.getByRole('tab', { name: 'Alben' }).click();
    await page.locator('.plex-tile').nth(2).click();
    await page.getByRole('button', { name: /Lied 3/ }).click();
    await page.getByRole('button', { name: 'Alben' }).click();
    await settled(page);
    await page.screenshot({ path: `${SHOTS}/musik-ipad-hell.png` });
    await page.locator('.plex-tile').nth(2).click();
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark';
    });
    await settled(page);
    await page.screenshot({ path: `${SHOTS}/musik-ipad-dunkel-album.png` });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'light';
    });
    await page.setViewportSize({ width: IPHONE.width, height: IPHONE.height });
    await page.getByRole('tab', { name: 'Alben' }).click();
    await settled(page);
    await page.screenshot({ path: `${SHOTS}/musik-iphone.png` });
  });
});
