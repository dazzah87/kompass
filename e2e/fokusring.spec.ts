// Fokusring: nach Speichern im Fenster (per Finger geöffnet) kein Rahmen um den Eintrag, mit Tastatur weiterhin.
import { test, expect, auth, IPAD, freshData } from './helpers.ts';

freshData();

test.describe('Fokusring nach Fenster', () => {
  test.use({ storageState: auth('admin') });

  const ringed = (page: import('@playwright/test').Page) =>
    page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return !!el && el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none';
    });

  test('Eintrag antippen, Titel tippen, Speichern ⇒ kein Rahmen', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/lists');
    await page.getByLabel('Neues To-Do …').fill('Ring-Test');
    await page.getByLabel('Neues To-Do …').press('Enter');
    const row = page.locator('.item', { hasText: 'Ring-Test' });
    await row.getByRole('button', { name: '„Ring-Test“ bearbeiten' }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Titel').click();
    await page.keyboard.type(' 2'); // Bildschirmtastatur: echte Tastenanschläge
    // Safari (iPad) fokussiert Knöpfe beim Antippen nicht: der Fokus bleibt im Titelfeld, wenn „Speichern“ auslöst
    await dlg.getByRole('button', { name: 'Speichern' }).evaluate((b: HTMLButtonElement) => b.click());
    await expect(dlg).toHaveCount(0);
    await expect(page.locator('.item', { hasText: 'Ring-Test 2' })).toBeVisible();
    expect(await ringed(page)).toBe(false);
  });

  test('mit Tastatur geöffnet ⇒ Rahmen bleibt sichtbar', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/lists');
    await page.getByLabel('Neues To-Do …').fill('Tasten-Test');
    await page.getByLabel('Neues To-Do …').press('Enter');
    const txt = page.locator('.item', { hasText: 'Tasten-Test' }).getByRole('button', { name: '„Tasten-Test“ bearbeiten' });
    await txt.focus();
    await page.keyboard.press('Enter');
    const dlg = page.getByRole('dialog');
    await page.keyboard.press('Escape');
    await expect(dlg).toHaveCount(0);
    await expect(txt).toBeFocused();
    expect(await ringed(page)).toBe(true);
  });

  test('Leiste: nach Tastendruck und Mausklick kein Rahmen, mit Tab wieder', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/lists');
    await page.keyboard.press('Shift'); // am Mac: irgendeine Taste vorher – dann blieb der Ring nach dem Klick stehen
    const tab = page.getByRole('navigation', { name: 'Navigation' }).getByRole('button', { name: 'Aufgaben', exact: true });
    await tab.focus();
    await tab.click();
    expect(await ringed(page)).toBe(false);
    await page.keyboard.press('Tab');
    expect(await ringed(page)).toBe(true);
  });
});
