// Bereich „HomeKit“: über Einstellungen an/aus; Radio auf diesem Gerät, in Safari per AirPlay auf Boxen.
// Streams und Logos sind hier simuliert (die Testumgebung erreicht die Sender nicht).
import { existsSync, readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import type { Page } from '@playwright/test';
import { test, expect, auth, adminApi, addEventToday, IPAD, IPHONE, freshData } from './helpers.ts';

freshData();
const SHOTS = process.env.HOME_SHOTS; // Ordner für Bilder (nur auf Wunsch)
const LOGOS = 'public/senderlogos'; // nur lokal für Bilder, nicht im Repo

async function simulate(page: Page) {
  await page.route(/dispatcher\.rndfnk\.com|streamabc\.net|stream\.rs2\.de/, (r) => r.abort());
  await page.route('**/api/home/logo/*', (r) => {
    const file = { info: 'rbbInforadio', eins: 'radioeins', jam: 'jamfm', rs2: 'rs2' }[r.request().url().split('/').pop() ?? ''] ?? '';
    const path = `${LOGOS}/${file}.png`;
    return existsSync(path) ? r.fulfill({ body: readFileSync(path), contentType: 'image/png' }) : r.fulfill({ status: 404, json: {} });
  });
}

/** Einfarbiges PNG (w×h) – wie die quadratischen Senderlogos mit eigener Hintergrundfarbe */
function png(w: number, h: number, [r, g, b]: [number, number, number]): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf: Buffer) => { let c = 0xffffffff; for (const x of buf) c = crcTable[(c ^ x) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => { const t = Buffer.from(type); const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: h }, () => row)))), chunk('IEND', Buffer.alloc(0))]);
}

test.describe('Home', () => {
  test.use({ storageState: auth('admin') });
  test.beforeAll(async () => { await adminApi('/settings', { features: { home: true } }, 'PUT'); });
  test.afterAll(async () => { await adminApi('/settings', { features: { home: false } }, 'PUT'); });

  test('Radio auf diesem Gerät: Sender starten und stoppen – keine Raumwahl, kein Haushalt, keine Einstellungskarte', async ({ page }) => {
    await simulate(page);
    const old: string[] = [];
    page.on('request', (r) => { if (/\/api\/home\/(status|sonos|appliances|oauth)/.test(r.url())) old.push(r.url()); });
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    const music = page.getByRole('region', { name: 'Musik' });
    await expect(music.locator('.home-now b')).toHaveText('Nichts läuft');
    await music.getByRole('button', { name: 'radioeins' }).click();
    await expect(music.locator('.home-now b')).toHaveText('radioeins');
    await music.getByRole('button', { name: 'Nächster Sender' }).click();
    await expect(music.locator('.home-now b')).toHaveText('JAM FM');
    await music.getByRole('button', { name: 'Stopp' }).click();
    await expect(music.locator('.home-now b')).toHaveText('Nichts läuft');
    await expect(music.getByRole('button', { name: /Lautsprecher/ })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Haushalt' })).toHaveCount(0);
    await expect(page.getByRole('note')).toHaveCount(0);
    await page.goto('/#/settings?tab=features');
    await expect(page.getByRole('switch', { name: 'HomeKit' })).toBeVisible(); // Schalter in der Liste bleibt
    await expect(page.locator('#home-settings')).toHaveCount(0);
    expect(old).toEqual([]);
  });

  test('Läuft gerade: Interpret und Titel unter dem Sender, nur solange er spielt', async ({ page }) => {
    await simulate(page);
    await page.addInitScript(() => { // Ton „läuft“ ohne Netz: keine Adresse laden, Abspielen klappt sofort
      const store = new WeakMap<object, string>();
      Object.defineProperty(HTMLMediaElement.prototype, 'src', { configurable: true, get() { return store.get(this) ?? ''; }, set(v: string) { store.set(this, v); } });
      HTMLMediaElement.prototype.play = () => Promise.resolve();
    });
    await page.route('**/api/home/onair/*', (r) => r.fulfill({ json: r.request().url().endsWith('/eins') ? { artist: 'Band', title: 'Lied' } : { artist: null, title: null } }));
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    const music = page.getByRole('region', { name: 'Musik' });
    await music.getByRole('button', { name: 'radioeins' }).click();
    await expect(music.locator('.home-onair')).toHaveText('Band – Lied');
    await music.getByRole('button', { name: 'Nächster Sender' }).click(); // JAM FM sagt nichts ⇒ „Läuft“
    await expect(music.locator('.home-onair')).toHaveCount(0);
    await expect(music.locator('.home-now-txt')).toContainText('Läuft');
  });

  test('Karte „Heute“: was noch kommt, offene Aufgaben – am iPad neben der Musik, am iPhone darunter', async ({ page }) => {
    await page.clock.install({ time: new Date(new Date().setHours(10, 0, 0, 0)) });
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    const id = await addEventToday(page, 'Turnen heute', 10, 15, 10); // vor den Testterminen (ab 11 Uhr)
    await page.reload();
    const day = page.getByRole('region', { name: 'Heute' });
    await expect(day.locator('.home-day-list')).toContainText('10:15Turnen heute');
    await expect(day.locator('.home-day-head')).toHaveText(/^Noch \d+ Termine? heute$/);
    await expect(day.locator('.home-day-chores')).toContainText(/Aufgaben (offen|für heute erledigt)/);
    const [m, d] = [await page.getByRole('region', { name: 'Musik' }).boundingBox(), await day.boundingBox()];
    expect(d!.x).toBeGreaterThan(m!.x + m!.width - 1); // nebeneinander
    await page.setViewportSize(IPHONE);
    const [m2, d2] = [await page.getByRole('region', { name: 'Musik' }).boundingBox(), await day.boundingBox()];
    expect(d2!.y).toBeGreaterThan(m2!.y + m2!.height - 1); // untereinander
    await adminApi(`/events/${id}`, undefined, 'DELETE');
  });

  test('AirPlay: Knopf nur in Safari, öffnet die Apple-Auswahl', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/home');
    await expect(page.getByRole('button', { name: 'radioeins' })).toBeVisible();
    await expect(page.getByRole('button', { name: /AirPlay/ })).toHaveCount(0); // Chromium: keine AirPlay-Auswahl
    // Safari nachbilden: Auswahl vorhanden; Auswahl schaltet auf AirPlay
    await page.addInitScript(() => {
      const w = window as unknown as { picked: number };
      w.picked = 0;
      const proto = HTMLMediaElement.prototype as HTMLMediaElement & { webkitShowPlaybackTargetPicker: () => void; webkitCurrentPlaybackTargetIsWireless: boolean };
      proto.webkitShowPlaybackTargetPicker = function () {
        w.picked++;
        Object.defineProperty(this, 'webkitCurrentPlaybackTargetIsWireless', { value: true });
        this.dispatchEvent(new Event('webkitcurrentplaybacktargetiswirelesschanged'));
      };
    });
    await page.reload();
    await page.getByRole('button', { name: 'Über AirPlay abspielen' }).click();
    await expect(page.getByRole('button', { name: 'AirPlay: Box wechseln' })).toBeVisible();
    if (SHOTS) await page.locator('.home-music').screenshot({ path: `${SHOTS}/airplay-iphone.png` });
    expect(await page.evaluate(() => (window as unknown as { picked: number }).picked)).toBe(1);
  });

  test('Senderknopf: Fokus-Ring liegt rund um das Logo (Knopf so hoch wie breit)', async ({ page }) => {
    for (const size of [IPAD, IPHONE]) {
      await page.setViewportSize(size);
      await page.goto('/#/home');
      const b = await page.getByRole('button', { name: 'radioeins' }).boundingBox();
      expect(Math.abs(b!.width - b!.height)).toBeLessThan(1);
    }
  });

  test('Senderlogo füllt den Knopf: quadratisch ganz in seiner Farbe, breit auf seiner Eckfarbe', async ({ page }) => {
    await page.route('**/api/home/logo/*', (r) => {
      const id = r.request().url().split('/').pop();
      return r.fulfill({ body: id === 'info' ? png(180, 180, [34, 85, 160]) : png(300, 100, [255, 255, 255]), contentType: 'image/png' });
    });
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    const info = page.getByRole('button', { name: 'rbb24 Inforadio' }).locator('.home-cover');
    await expect(info).toHaveClass(/full/);
    await expect(info).toHaveCSS('background-color', 'rgb(34, 85, 160)');
    const eins = page.getByRole('button', { name: 'radioeins' }).locator('.home-cover');
    await expect(eins).not.toHaveClass(/full/);
    await expect(eins).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    if (SHOTS) await page.locator('.home-stations').screenshot({ path: `${SHOTS}/sender-fuellen.png` });
  });

  test('Bilder iPad und iPhone, hell und dunkel', async ({ page }) => {
    test.skip(!SHOTS, 'nur mit HOME_SHOTS');
    await simulate(page);
    for (const [name, size] of [['ipad', IPAD], ['iphone', { width: IPHONE.width, height: 1100 }]] as const) {
      await page.setViewportSize(size);
      await page.goto('/#/home');
      await page.getByRole('button', { name: 'radioeins' }).click();
      for (const theme of ['light', 'dark']) {
        await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/home-${name}-${theme === 'light' ? 'hell' : 'dunkel'}.png` });
      }
    }
  });
});
