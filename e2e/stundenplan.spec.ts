// Stundenplan: eigener Punkt in der Leiste, Pläne je Kind.
import { test, expect, auth, IPAD, freshData } from './helpers.ts';

freshData();

test.describe('Stundenplan', () => {
  test.use({ storageState: auth('admin') });

  test('Stundenplan als eigener Punkt in der Leiste, direkt unter Kalender', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.nav-btn').first()).toBeVisible();
    const nav = (await page.locator('.nav-btn:visible').allInnerTexts()).map((t) => t.trim());
    expect(nav.slice(0, 4)).toEqual(['Kalender', 'Stundenplan', 'Aufgaben', 'Listen']);
    await expect(page.getByLabel('Ansicht', { exact: true })).toBeVisible();
    await page.locator('.nav-btn', { hasText: 'Stundenplan' }).click();
    await expect(page.locator('.tt-cell', { hasText: 'Mathe' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bearbeiten' })).toBeVisible();
    await expect(page).toHaveURL(/#\/school$/);
    await expect(page.getByLabel('Ansicht', { exact: true })).toHaveCount(0); // Stundenplan blaettert nur wochenweise
  });

  test('Stundenplan lässt sich unter Allgemein → Funktionen abschalten: weg aus Leiste und Einstellungen, Plan bleibt', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Allgemein' }).click();
    const sw = page.getByRole('switch', { name: 'Stundenplan' });
    await expect(sw).toBeChecked();
    await sw.click();
    await expect(sw).not.toBeChecked();
    try {
      await expect(page.locator('.nav-btn:visible', { hasText: 'Stundenplan' })).toHaveCount(0);
      await page.locator('.tab', { hasText: 'Kinder' }).click();
      await expect(page.locator('.card h2', { hasText: 'Stundenplan' })).toHaveCount(0);
      await page.goto('/#/school'); // alter Link landet im Kalender
      await expect(page).toHaveURL(/#\/calendar$/);
    } finally {
      await page.goto('/#/settings');
      await page.locator('.tab', { hasText: 'Allgemein' }).click();
      await page.getByRole('switch', { name: 'Stundenplan' }).click();
    }
    await expect(page.locator('.nav-btn:visible', { hasText: 'Stundenplan' })).toHaveCount(1);
    await page.goto('/#/school');
    await expect(page.locator('.tt-cell', { hasText: 'Mathe' }).first()).toBeVisible(); // Plan war nur ausgeblendet
  });

  test('Stundenplan: kein „Weiteres Kind“; neuen Plan legt man bei der Person an', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/school');
    await expect(page.locator('.tt-cell', { hasText: 'Mathe' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Weiteres Kind|anlegen/ })).toHaveCount(0);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Familie' }).click();
    await page.getByRole('button', { name: /Nutzer 3/ }).click();
    await expect(page.getByRole('link', { name: 'Stundenplan ansehen' })).toBeVisible();
    await page.getByRole('button', { name: /Nutzer 1/ }).click();
    await page.getByRole('link', { name: 'Stundenplan anlegen' }).click();
    await expect(page).toHaveURL(/#\/school$/);
    await expect(page.locator('.tt-name', { hasText: 'Stundenplan von Nutzer 1' })).toBeVisible();
  });

  test('Stundenplan: „Neuer Plan ab …“ verlangt ein Datum', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/school');
    await page.getByRole('button', { name: /Neuer Plan ab/ }).click();
    await expect(page.locator('.tt-name', { hasText: 'Neuer Stundenplan von Nutzer 3' })).toBeVisible();
    await expect(page.locator('.tt-cell.edit input').first()).toHaveValue('Mathe'); // Kopie des aktuellen Plans
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.locator('.note.err')).toHaveText(/ab wann/);
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(page.locator('.tt-cell', { hasText: 'Mathe' }).first()).toBeVisible();
  });

  test('A/B-Wochen: B-Woche bearbeiten, „Diese Woche ist A“; Anzeige wechselt mit der Woche', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/school');
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await page.getByRole('switch', { name: 'A/B-Wochen' }).click();
    await page.getByRole('radiogroup', { name: 'Woche bearbeiten' }).getByRole('radio', { name: 'B-Woche' }).click();
    await page.getByLabel('Montag, 1. Stunde', { exact: true }).fill('Kunst');
    await page.getByRole('radiogroup', { name: 'Diese Woche ist' }).getByRole('radio', { name: 'A-Woche' }).click();
    await page.screenshot({ path: 'test-results/ab-editor-ipad.png' });
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.locator('.tt-week')).toHaveText('A-Woche');
    await expect(page.locator('.tt-cell', { hasText: 'Kunst' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Weiter', exact: true }).click();
    await expect(page.locator('.tt-week')).toHaveText('B-Woche');
    await expect(page.locator('.tt-cell', { hasText: 'Kunst' }).first()).toBeVisible();
    await page.screenshot({ path: 'test-results/ab-view-ipad.png' });
  });
});
