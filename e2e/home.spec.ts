// Bereich „Home“: über Einstellungen an/aus; ohne Verbindungen Radio auf diesem Gerät; mit Sonos und Home Connect
// (hier simuliert: die Testumgebung erreicht beide Dienste nicht) Räume, Befehle, Lautstärke, Restzeit der Geräte.
import { existsSync, readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import type { Page } from '@playwright/test';
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData } from './helpers.ts';

freshData();
const SHOTS = process.env.HOME_SHOTS; // Ordner für Bilder (nur auf Wunsch)
const LOGOS = 'public/senderlogos'; // nur lokal für Bilder, nicht im Repo

async function simulate(page: Page, sent: unknown[]) {
  const now = Date.now();
  await page.route('**/api/home/status', (r) => r.fulfill({ json: { sonos: { configured: true, connected: true, error: null }, homeConnect: { configured: true, connected: true, error: null } } }));
  await page.route('**/api/home/sonos', (r) => r.fulfill({ json: { error: null, rooms: [
    { id: 'g1', name: 'Wohnzimmer', state: 'playing', title: 'radioeins', subtitle: null, stationId: 'eins', volume: 35, fixedVolume: false },
    { id: 'g2', name: 'Küche', state: 'idle', title: null, subtitle: null, stationId: null, volume: 20, fixedVolume: false },
    { id: 'g3', name: 'Bad', state: 'idle', title: null, subtitle: null, stationId: null, volume: 15, fixedVolume: false, error: 'Was hier läuft, ist gerade nicht abrufbar' },
  ] } }));
  await page.route('**/api/home/sonos/*', (r) => { sent.push(r.request().postDataJSON()); return r.fulfill({ json: { ok: true } }); });
  await page.route('**/api/home/appliances', (r) => r.fulfill({ json: { now, items: [
    { id: 'w', name: 'Waschmaschine', kind: 'washer', connected: true, state: 'running', left: 4320, progress: 60, at: now },
    { id: 't', name: 'Trockner', kind: 'dryer', connected: true, state: 'done', left: null, progress: null, at: now },
  ] } }));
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

  test('ohne Verbindungen: Radio auf diesem Gerät, Hinweis für Eltern, Einstellungen zeigen die Anleitung', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    const music = page.getByRole('region', { name: 'Musik' });
    await expect(page.getByRole('note')).not.toContainText('Radio spielt'); // nichts behaupten, was nicht läuft
    await expect(music.getByRole('button', { name: /Lautsprecher/ })).toHaveCount(0); // nur dieses Gerät
    await expect(music.getByRole('button', { name: 'radioeins' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Haushalt' })).toHaveCount(0);
    // Direktlink: öffnet Einstellungen → Funktionen bei der Karte „Home“, auch wenn zuletzt ein anderer Reiter offen war
    await page.evaluate(() => localStorage.setItem('pk.settingsTab', 'display'));
    await page.getByRole('link', { name: 'Einstellungen → HomeKit' }).click();
    await expect(page.locator('.tab.on')).toContainText('Funktionen');
    await expect(page.locator('#home-settings')).toBeInViewport();
    await expect(page.getByText('Noch nicht eingerichtet').first()).toBeVisible();
    // statt eines grauen „Verbinden“: Link zur Anleitung des jeweiligen Abschnitts
    await expect(page.locator('#home-settings').getByRole('button', { name: 'Verbinden' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Anleitung Sonos' })).toHaveAttribute('href', /docs\/HOME\.md#sonos$/);
    await expect(page.getByRole('link', { name: 'Anleitung Home Connect' })).toHaveAttribute('href', /#home-connect-bosch-siemens$/);
    if (SHOTS) await page.locator('#home-settings').screenshot({ path: `${SHOTS}/einstellung-anleitung.png` });
    await expect(page).toHaveURL(/#\/settings$/);
  });

  test('mit Sonos und Home Connect: Raum wechseln, Pause, Sender, Lautstärke; Restzeit der Geräte', async ({ page }) => {
    const sent: unknown[] = [];
    await simulate(page, sent);
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    const music = page.getByRole('region', { name: 'Musik' });
    await expect(music.locator('.home-now b')).toHaveText('radioeins');
    await music.getByRole('button', { name: 'Pause' }).click();
    await music.getByRole('button', { name: 'rbb24 Inforadio' }).click();
    await music.getByRole('button', { name: 'Nächster Sender' }).click();
    await music.getByRole('button', { name: 'Lauter' }).click();
    await expect.poll(() => sent).toEqual([{ action: 'pause' }, { action: 'station', station: 'info' }, { action: 'station', station: 'jam' }, { action: 'volume', volume: 40 }]);
    await music.getByRole('button', { name: 'Lautsprecher: Wohnzimmer' }).click();
    await page.getByRole('button', { name: 'Küche' }).click();
    await expect(music.getByRole('button', { name: 'Lautsprecher: Küche' })).toBeVisible();
    await expect(music.locator('.home-now b')).toHaveText('Nichts läuft');
    // Raum antwortet nicht: nicht „Nichts läuft“ behaupten
    await music.getByRole('button', { name: 'Lautsprecher: Küche' }).click();
    await page.getByRole('button', { name: 'Bad' }).click();
    await expect(music.locator('.home-now b')).toHaveText('Unbekannt');
    await expect(music.locator('.home-now-txt')).toContainText('gerade nicht abrufbar');
    await expect(page.getByRole('article', { name: 'Waschmaschine' })).toContainText(/noch 1 Std\. 1[12] Min\./);
    await expect(page.getByRole('article', { name: 'Trockner' })).toContainText('Fertig – bitte ausräumen');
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
    await simulate(page, []);
    await page.addInitScript(() => localStorage.setItem('pk.homeRoom', 'g1'));
    for (const [name, size] of [['ipad', IPAD], ['iphone', { width: IPHONE.width, height: 1100 }]] as const) {
      await page.setViewportSize(size);
      await page.goto('/#/home');
      await expect(page.getByRole('article', { name: 'Trockner' })).toBeVisible();
      for (const theme of ['light', 'dark']) {
        await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/home-${name}-${theme === 'light' ? 'hell' : 'dunkel'}.png` });
      }
    }
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Funktionen' }).click();
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
    await page.getByRole('heading', { name: 'HomeKit', exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/einstellung-ipad.png` });
  });
});
