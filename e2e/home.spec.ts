// Bereich „Home“: über Einstellungen an/aus; ohne Verbindungen Radio auf diesem Gerät; mit Sonos und Home Connect
// (hier simuliert: die Testumgebung erreicht beide Dienste nicht) Räume, Befehle, Lautstärke, Restzeit der Geräte.
import { existsSync, readFileSync } from 'node:fs';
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

test.describe('Home', () => {
  test.use({ storageState: auth('admin') });
  test.beforeAll(async () => { await adminApi('/settings', { features: { home: true } }, 'PUT'); });
  test.afterAll(async () => { await adminApi('/settings', { features: { home: false } }, 'PUT'); });

  test('ohne Verbindungen: Radio auf diesem Gerät, Hinweis für Eltern, Einstellungen zeigen die Anleitung', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/home');
    const music = page.getByRole('region', { name: 'Musik' });
    await expect(page.getByRole('note')).toContainText('Einstellungen → Funktionen → Home');
    await expect(music.getByRole('button', { name: /Lautsprecher/ })).toHaveCount(0); // nur dieses Gerät
    await expect(music.getByRole('button', { name: 'radioeins' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Haushalt' })).toHaveCount(0);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Funktionen' }).click();
    await expect(page.getByText('Auf dem Kompass-Rechner noch nicht eingerichtet').first()).toBeVisible();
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
    await expect(page.getByRole('article', { name: 'Waschmaschine' })).toContainText(/noch 1 Std\. 1[12] Min\./);
    await expect(page.getByRole('article', { name: 'Trockner' })).toContainText('Fertig – bitte ausräumen');
  });

  test('AirPlay: Knopf nur in Safari mit Boxen in der Nähe, öffnet die Apple-Auswahl', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/home');
    await expect(page.getByRole('button', { name: 'radioeins' })).toBeVisible();
    await expect(page.getByRole('button', { name: /AirPlay/ })).toHaveCount(0); // Chromium: keine AirPlay-Auswahl
    // Safari nachbilden: Auswahl vorhanden, Boxen gefunden; Auswahl schaltet auf AirPlay
    await page.addInitScript(() => {
      const w = window as unknown as { picked: number };
      w.picked = 0;
      const proto = HTMLMediaElement.prototype as HTMLMediaElement & { webkitShowPlaybackTargetPicker: () => void; webkitCurrentPlaybackTargetIsWireless: boolean };
      proto.webkitShowPlaybackTargetPicker = function () {
        w.picked++;
        Object.defineProperty(this, 'webkitCurrentPlaybackTargetIsWireless', { value: true });
        this.dispatchEvent(new Event('webkitcurrentplaybacktargetiswirelesschanged'));
      };
      const add = proto.addEventListener;
      proto.addEventListener = function (this: HTMLMediaElement, type: string, fn: EventListenerOrEventListenerObject, o?: boolean | AddEventListenerOptions) {
        add.call(this, type, fn, o);
        if (type === 'webkitplaybacktargetavailabilitychanged') setTimeout(() => this.dispatchEvent(Object.assign(new Event(type), { availability: 'available' })), 50);
      } as typeof proto.addEventListener;
    });
    await page.reload();
    await page.getByRole('button', { name: 'Über AirPlay abspielen' }).click();
    await expect(page.getByRole('button', { name: 'AirPlay: Box wechseln' })).toBeVisible();
    if (SHOTS) await page.locator('.home-music').screenshot({ path: `${SHOTS}/airplay-iphone.png` });
    expect(await page.evaluate(() => (window as unknown as { picked: number }).picked)).toBe(1);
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
    await page.getByRole('heading', { name: 'Home', exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/einstellung-ipad.png` });
  });
});
