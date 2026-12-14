// Bedienung mit Maus oder Trackpad (iPad mit Tastatur-Hülle, Rechner): das Mausrad scrollt auch dann, wenn der Zeiger
// über einem Kindelement steht (Termin, Karte, Schalter). Läuft auch mit Safaris Technik (@safari).
import { test, expect, auth, IPAD, freshData, expectWheelScrolls, addEventToday, chooseView } from './helpers.ts';

freshData();
test.use({ storageState: auth('admin') });

test('Mausrad über einem Termin scrollt die Woche', { tag: '@safari' }, async ({ page }) => {
  // „Groß“: eine Stunde ist so hoch, dass das Raster nicht auf den Bildschirm passt
  await page.addInitScript(() => localStorage.setItem('pk.prefs', JSON.stringify({ density: 'large' })));
  await page.setViewportSize(IPAD);
  await page.goto('/#/calendar');
  await chooseView(page, 'Woche');
  await addEventToday(page, 'Mausrad-Test', 9, 0, 60);
  const ev = page.locator('.tg-body').getByText('Mausrad-Test').first();
  await expect(ev).toBeVisible();
  await expectWheelScrolls(page, ev);
});

test('Mausrad über einem Schalter scrollt die Einstellungen', { tag: '@safari' }, async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/settings');
  const sw = page.locator('.pane .switch').first();
  await expect(sw).toBeVisible();
  await expectWheelScrolls(page, sw);
});
