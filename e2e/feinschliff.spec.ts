// UI-Review Dez. 2026: verborgene frühe Termine, Stundenplan am Wochenende, iPhone-Kopfzeile, Nummern-Vorschläge, Hinweise am iPhone.
import { test, expect, auth, IPAD, IPHONE, adminApi, addEventToday, freshData, withProblems } from './helpers.ts';

freshData();
test.beforeEach(async () => { await adminApi('/test/reset'); });

test.describe('Feinschliff', () => {
  test.use({ storageState: auth('admin') });

  test('Woche: „↑ N früher“, wenn Termine oben verborgen sind; Antippen scrollt nach oben', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await addEventToday(page, 'Frühsport', 5, 0, 45);
    await page.reload();
    const body = page.locator('.tg-body');
    await expect(body.locator('.blk', { hasText: 'Frühsport' })).toHaveCount(1);
    await body.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    const hint = page.locator('.tg-earlier button');
    await expect(hint).toContainText('früher');
    expect(await hint.evaluate((e) => parseFloat(getComputedStyle(e).borderTopLeftRadius) >= e.getBoundingClientRect().height / 2), 'Pille (Kreis & Kante)').toBe(true);
    await hint.click();
    await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBe(0);
    await expect(hint).toHaveCount(0); // ganz oben: nichts mehr verborgen (Gegenprobe)
  });

  test('Schalter sind Pillen wie alles zum Antippen (Formstil „Kreis & Kante“)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    const sw = page.locator('.switch').first();
    await expect(sw).toBeVisible();
    expect(await sw.evaluate((e) => parseFloat(getComputedStyle(e).borderTopLeftRadius) >= e.getBoundingClientRect().height / 2)).toBe(true);
  });

  test('Schule: am Sonntag die kommende Woche, zurückblättern geht', async ({ page }) => {
    const sunday = new Date(); sunday.setDate(sunday.getDate() + ((7 - sunday.getDay()) % 7)); sunday.setHours(18, 0, 0, 0);
    await page.clock.install({ time: sunday });
    await page.setViewportSize(IPAD);
    await page.goto('/#/school');
    const monday = new Date(sunday); monday.setDate(sunday.getDate() + 1);
    const head = page.locator('.tt').getByText(`${monday.getDate()}.${monday.getMonth() + 1}.`, { exact: true });
    await expect(head).toBeVisible();
    await page.getByRole('button', { name: 'Zurück', exact: true }).click();
    await expect(head).toHaveCount(0);
    await page.getByRole('button', { name: 'Heute', exact: true }).click();
    await expect(head).toBeVisible();
  });

  test('iPhone: Datum mit Abstand zu den Pfeilen, Personen links in ihrer Zeile', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    const pill = (await page.locator('.pills .pill.on').boundingBox())!;
    const next = (await page.getByRole('button', { name: 'Weiter', exact: true }).boundingBox())!;
    expect(next.x - (pill.x + pill.width)).toBeGreaterThanOrEqual(4);
    const bar = (await page.locator('.family-bar').boundingBox())!;
    const ctrl = (await page.locator('.hdr-ctrl').boundingBox())!;
    expect(Math.abs(bar.x - ctrl.x)).toBeLessThanOrEqual(2);
  });

  test('iPhone: Nummern-Vorschlag bricht nie mitten in der Nummer um', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await adminApi('/settings', { features: { contacts: true } }, 'PUT');
    await page.goto('/#/contacts');
    const nums = page.locator('.contacts-bar .ct-nobreak');
    await expect(nums.first()).toBeVisible();
    for (const n of await nums.all()) {
      const lines = await n.evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; });
      expect(lines).toBe(1);
    }
  });

  test('iPhone: Knopf eines Hinweises steht unter dem Text', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await withProblems(page, () => [{ id: 'x', action: 'features', title: 'Testhinweis', detail: 'Ein längerer Text, der am iPhone über mehrere Zeilen läuft und Platz braucht.' }]);
    await page.goto('/#/settings');
    const row = page.locator('.problem', { hasText: 'Testhinweis' });
    const text = (await row.locator('.grow').boundingBox())!;
    const btn = (await row.locator('.btn').boundingBox())!;
    expect(btn.y).toBeGreaterThanOrEqual(text.y + text.height - 1);
    expect(Math.abs(btn.x - text.x)).toBeLessThanOrEqual(2);
  });
});
