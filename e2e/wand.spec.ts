// Wand-Display (Kinder): abhaken ja, löschen und bearbeiten nein.
import { test, expect, auth, IPAD, IPHONE, freshData } from './helpers.ts';

freshData();

test.describe('Wand-Display (Kinder)', () => {
  test.use({ storageState: auth('wall') });

  test('Aufgaben abhaken ja, löschen nein', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    const check = page.getByRole('button', { name: 'Erledigt' }).first();
    await check.click();
    await expect(page.getByRole('button', { name: 'Wieder öffnen' }).first()).toBeVisible();
    await expect(page.locator('.item .del')).toHaveCount(0);
  });

  test('sieht den Stundenplan, kann ihn aber nicht bearbeiten', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    await page.locator('.nav-btn', { hasText: 'Stundenplan' }).click();
    await expect(page.locator('.tt-line', { hasText: 'Mathe' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bearbeiten' })).toHaveCount(0);
  });
});
