// „Wer fährt, wer holt ab?“: freiwillig bei Terminen mit Kind – im Termin wählen, im Kalender ein kleines Auto.
import { test, expect, auth, IPAD, adminApi, addEventToday, chooseView, freshData } from './helpers.ts';

freshData();

test.describe('Wer fährt?', () => {
  test.use({ storageState: auth('admin') });

  test('iPad: Bringen und Abholen eintragen, Auto am Termin, wieder herausnehmen', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const kid = await addEventToday(page, 'Schwimmkurs', 15, 0, 60, ['m-3']);
    const adult = await addEventToday(page, 'Zahnarzt Erwachsene', 9, 0, 30, ['m-2']);
    try {
      await page.reload();
      await chooseView(page, 'Woche');
      // Termin ohne Kind: nichts zum Fahrdienst
      await page.locator('.blk', { hasText: 'Zahnarzt Erwachsene' }).click();
      await expect(page.locator('.modal')).toBeVisible();
      await expect(page.getByRole('group', { name: 'Wer fährt? (freiwillig)' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Schließen' }).click();

      await page.locator('.blk', { hasText: 'Schwimmkurs' }).click();
      const group = page.getByRole('group', { name: 'Wer fährt? (freiwillig)' });
      await expect(group).toBeVisible();
      const bring = group.locator('.ride-row', { hasText: 'Bringt' }).getByRole('button', { name: 'Nutzer 2' });
      const fetch = group.locator('.ride-row', { hasText: 'Holt ab' }).getByRole('button', { name: 'Nutzer 2' });
      await expect(bring).toHaveAttribute('aria-pressed', 'false'); // anfangs leer
      // Fenster geht animiert auf: Größe erst danach messen
      await expect.poll(async () => (await bring.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      // Kinder stehen nicht zur Wahl
      await expect(group.getByRole('button', { name: 'Nutzer 3' })).toHaveCount(0);
      const saved = page.waitForResponse((r) => r.url().endsWith('/api/events/rides') && r.ok());
      await bring.click();
      await saved;
      await expect(bring).toHaveAttribute('aria-pressed', 'true');
      await page.screenshot({ path: 'test-results/fahrdienst-ipad.png' });
      await page.getByRole('button', { name: 'Schließen' }).click();

      const mark = page.locator('.blk', { hasText: 'Schwimmkurs' }).getByRole('img', { name: 'Bringt Nutzer 2' });
      await expect(mark).toBeVisible();
      await page.locator('.blk', { hasText: 'Schwimmkurs' }).screenshot({ path: 'test-results/fahrdienst-termin.png' });

      // Nochmal antippen nimmt es heraus ⇒ kein Auto mehr
      await page.locator('.blk', { hasText: 'Schwimmkurs' }).click();
      await expect(fetch).toHaveAttribute('aria-pressed', 'false');
      const cleared = page.waitForResponse((r) => r.url().endsWith('/api/events/rides') && r.ok());
      await bring.click();
      await cleared;
      await page.getByRole('button', { name: 'Schließen' }).click();
      await expect(page.locator('.blk', { hasText: 'Schwimmkurs' }).getByRole('img', { name: /Bringt/ })).toHaveCount(0);
    } finally {
      await adminApi(`/events/${kid}`, undefined, 'DELETE');
      await adminApi(`/events/${adult}`, undefined, 'DELETE');
    }
  });
});
