// Personentyp „Verwandte“ (optional): Schalter unter Einstellungen → Familie; Verwandte zählen nicht als Kind.
import { test, expect, adminApi, auth, IPAD, IPHONE, freshData } from './helpers.ts';

freshData();

test.describe('Verwandte', () => {
  test.use({ storageState: auth('admin') });

  for (const [name, size] of [
    ['iPad', IPAD],
    ['iPhone', IPHONE],
  ] as const) {
    test(`${name}: Person als Verwandte markieren und wieder lösen`, async ({ page }) => {
      const m = (await adminApi('/members', { name: `Nutzer ${name}` })) as { id: string };
      try {
        await page.setViewportSize(size);
        await page.goto('/#/settings');
        await page.locator('.tab', { hasText: 'Familie' }).click();
        const card = page.locator('.person', { hasText: `Nutzer ${name}` });
        await card.locator('.person-head').click();
        const sw = card.getByRole('switch', { name: 'Verwandte' });
        await expect(sw).toHaveAttribute('aria-checked', 'false');
        await expect(card.getByRole('link', { name: /Stundenplan anlegen/ })).toBeVisible();
        await sw.click();
        await expect(sw).toHaveAttribute('aria-checked', 'true');
        await expect(card.locator('.person-head .hint')).toContainText('Verwandte ·');
        await expect(card.getByRole('link', { name: /Stundenplan anlegen/ })).toHaveCount(0); // zählt nicht als Kind
        const box = await sw.boundingBox();
        expect(box!.height).toBeGreaterThanOrEqual(24);
        await page.screenshot({ path: `test-results/verwandte-${name.toLowerCase()}.png` });
        const stored = ((await adminApi('/members', undefined, 'GET')) as { id: string; relative?: boolean }[]).find((x) => x.id === m.id);
        expect(stored?.relative).toBe(true);
        await sw.click();
        await expect(sw).toHaveAttribute('aria-checked', 'false');
      } finally {
        await adminApi(`/members/${m.id}`, undefined, 'DELETE');
      }
    });
  }
});
