// Farbe für „Alle“: Einstellungen → Familie, wirkt auf Spalte „Alle“, Knopf „Alle“ oben und Termine ohne Person.
import { test, expect, adminApi, auth, IPAD, IPHONE, freshData } from './helpers.ts';

freshData();

test.describe('Farbe für „Alle“', () => {
  test.use({ storageState: auth('admin') });
  test.afterEach(async () => {
    await adminApi('/settings', { familyColor: '' }, 'PUT');
  });

  for (const [name, size] of [
    ['iPad', IPAD],
    ['iPhone', IPHONE],
  ] as const) {
    test(`anfangs Grau, „Eigene“ wählt eine Farbe, gilt überall und lässt sich zurücksetzen (${name})`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/#/settings');
      await page.locator('.tab', { hasText: 'Familie' }).click();
      const card = page.locator('.card', { has: page.getByRole('heading', { name: 'Farbe für „Alle“' }) });
      await expect(card.getByRole('radio', { name: 'Grau' })).toHaveAttribute('aria-checked', 'true');
      await expect(card.getByRole('radiogroup', { name: 'Farbe', exact: true })).toHaveCount(0);
      const root = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--family'));
      expect(await root()).toBe('');

      await card.getByRole('radio', { name: 'Eigene' }).click();
      await card.getByRole('radio', { name: 'Meeresgrün' }).click();
      await expect(card.getByRole('radio', { name: 'Meeresgrün' })).toHaveAttribute('aria-checked', 'true');
      await expect.poll(root).toBe('#80d6d0');

      // Knopf „Alle“ oben: Ring in der Farbe (bei Grau ohne Ring)
      const allBtn = page.locator('.family-bar > .ring-btn').locator('.face');
      if (name === 'iPad') {
        await page.goto('/#/calendar');
        await expect(allBtn).not.toHaveCSS('outline-color', 'rgba(0, 0, 0, 0)');
      }
      await page.goto('/#/chores');
      const col = page.locator('.board > section', { has: page.getByRole('heading', { name: 'Alle', exact: true }) });
      await expect(col).toHaveAttribute('style', /--c: ?#80d6d0/);

      await adminApi('/settings', { familyColor: '' }, 'PUT');
      await page.reload();
      await expect.poll(root).toBe('');
      if (name === 'iPad') {
        await page.goto('/#/calendar');
        await expect(allBtn).toHaveCSS('outline-color', 'rgba(0, 0, 0, 0)');
      }
    });
  }
});
