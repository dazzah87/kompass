// Live-Abgleich zwischen Geräten: eine Änderung am Handy erscheint am Wand-iPad ohne Neuladen (src/hooks/live.ts).
import { test, expect, auth, IPAD, IPHONE, freshData, addEventToday, adminApi, preparePage } from './helpers.ts';

freshData();

test.describe('Live-Abgleich', () => {
  test.use({ storageState: auth('wall') });

  test('Termin, Einstellung, Aufgabe und Person vom Handy erscheinen sofort am Wand-iPad', async ({ page, browser }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.blk').first()).toBeVisible();
    await page.evaluate(() => {
      (window as unknown as { sameLoad: boolean }).sameLoad = true;
    }); // weg nach einem Neuladen
    const phone = await browser.newContext({ storageState: auth('admin'), viewport: IPHONE, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
    try {
      const mobile = await phone.newPage();
      await preparePage(mobile);
      await mobile.goto('/#/calendar');
      const send = (path: string, method: string, body: unknown) =>
        mobile.evaluate(
          async ({ path, method, body }) => {
            const r = await fetch(`/api${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
            if (!r.ok) throw new Error(`${method} ${path}: ${r.status}`);
            return r.json() as Promise<{ id: string }>;
          },
          { path, method, body },
        );

      // Termin (Thema „events“) ⇒ Kalender
      await addEventToday(mobile, 'Live-Termin', 13, 0, 60);
      await expect(page.getByText('Live-Termin').first()).toBeVisible();
      // Einstellung (Thema „settings“) ⇒ Leiste bekommt „Nummern“
      const nav = page.locator('nav');
      await expect(nav.getByRole('button', { name: 'Lokales' })).toHaveCount(0);
      await send('/settings', 'PUT', { features: { contacts: true } });
      await expect(nav.getByRole('button', { name: 'Lokales' })).toBeVisible();

      // Aufgabe (Thema „todos“) ⇒ Aufgaben-Spalte; Person (Thema „members“) ⇒ Spaltenkopf
      await nav.getByRole('button', { name: 'Aufgaben' }).click();
      const members = (await mobile.evaluate(() => fetch('/api/members').then((r) => r.json()))) as { id: string; name: string }[];
      const kid = members[2]!;
      await expect(page.locator('h2', { hasText: kid.name }).first()).toBeVisible();
      await send('/todos', 'POST', { title: 'Live-Aufgabe', list: 'chores', memberId: kid.id });
      await expect(page.getByText('Live-Aufgabe')).toBeVisible();
      await send(`/members/${kid.id}`, 'PATCH', { name: 'Nutzer Live' });
      await expect(page.locator('h2', { hasText: 'Nutzer Live' })).toBeVisible();

      expect(await page.evaluate(() => (window as unknown as { sameLoad?: boolean }).sameLoad), 'Wand-iPad nie neu geladen').toBe(true);
    } finally {
      await phone.close();
    }
  });

  test('Aufgabe vom Handy genau beim Öffnen von „Aufgaben“ erscheint trotzdem', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const live = page.waitForResponse((r) => r.url().endsWith('/api/stream'));
    await page.goto('/#/calendar');
    await live;
    // erster Abruf der Aufgaben: Antwort steht schon fest, kommt aber erst nach der Änderung an
    let first = true;
    await page.route('**/api/todos', async (r) => {
      if (!first || r.request().method() !== 'GET') return r.continue();
      first = false;
      const old = await r.fetch();
      await adminApi('/todos', { title: 'Gerade eben', list: 'chores', memberId: 'm-3' });
      await page.waitForTimeout(300); // die Meldung „geändert“ ist da, während der Abruf noch läuft
      await r.fulfill({ response: old });
    });
    await page.locator('nav').getByRole('button', { name: 'Aufgaben' }).click();
    await expect(page.getByText('Gerade eben')).toBeVisible();
  });
});
