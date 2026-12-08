// Erinnerungen aus Google: Hinweis oben (Wand-iPad und App), Antippen öffnet den Termin, „×“ blendet aus.
// Ohne echtes Google-Konto: Termine werden im Browser untergeschoben, das Mitlesen ist in server/sync/*.test.ts geprüft.
import type { Page } from '@playwright/test';
import { test, expect, auth, IPAD, IPHONE, freshData } from './helpers.ts';

freshData();

const at = (h: number, m: number) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.toISOString(); };
const tomorrow = (n = 1) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

async function fakeGoogle(page: Page) {
  const remote = (id: string) => ({ origin: 'remote', calendarId: 'primary', calendarName: 'nutzer1@example.org', remote: { accountId: 'acc1', calendarId: 'primary', eventId: id, recurring: false } });
  await page.route('**/api/events?*', async (r) => {
    const res = await r.fetch();
    const list = (await res.json()) as object[];
    list.push(
      { id: 'acc1:g1', title: 'Zahnarzt', start: at(12, 20), end: at(13, 0), allDay: false, location: 'Praxis', memberIds: ['m-1'], reminders: [30], ...remote('g1') },
      { id: 'acc1:g2', title: 'Ausflug Zoo', start: tomorrow(), end: tomorrow(2), allDay: true, memberIds: [], reminders: [900], ...remote('g2') },
      // Erinnerung erst um 17:00 – noch kein Hinweis
      { id: 'acc1:g3', title: 'Elternabend', start: at(18, 0), end: at(19, 0), allDay: false, memberIds: [], reminders: [60], ...remote('g3') },
    );
    return r.fulfill({ response: res, json: list });
  });
}

for (const [who, name, size] of [['admin', 'iPad', IPAD], ['admin', 'iPhone', IPHONE], ['wall', 'Wand-iPad', IPAD]] as const) {
  test.describe(`Google-Erinnerungen ${name}`, () => {
    test.use({ storageState: auth(who) });
    test('Hinweis oben, Termin öffnen, ausblenden bleibt nach Neuladen', async ({ page }) => {
      await page.setViewportSize(size);
      await fakeGoogle(page);
      await page.goto('/#/calendar');
      const bars = page.locator('.reminder-bar');
      await expect(bars).toHaveCount(2);
      await expect(bars.nth(0)).toContainText('Zahnarzt · in 20 Min.');
      await expect(bars.nth(1)).toContainText('Ausflug Zoo · morgen');
      await expect(page.locator('.reminder-bars')).not.toContainText('Elternabend');
      await page.screenshot({ path: `test-results/erinnerung-${name}.png` });

      await bars.nth(0).getByRole('button', { name: /Zahnarzt/ }).first().click();
      const modal = page.locator('.modal');
      await expect(modal.locator('.ev-reminders')).toHaveText('Erinnerung: 30 Min. vorher');
      await page.screenshot({ path: `test-results/erinnerung-termin-${name}.png` });
      await page.keyboard.press('Escape');
      await expect(modal).toHaveCount(0);

      await page.getByRole('button', { name: 'Erinnerung „Zahnarzt“ ausblenden' }).click();
      await expect(bars).toHaveCount(1);
      await page.reload();
      await expect(page.locator('.reminder-bar')).toHaveCount(1);
      await expect(page.locator('.reminder-bar')).toContainText('Ausflug Zoo');
    });
  });
}
