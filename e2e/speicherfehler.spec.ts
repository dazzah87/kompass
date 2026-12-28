// Fehler beim Speichern sind sichtbar: jede Änderung, die schiefgeht, meldet sich unten (src/lib/mutationErrors.ts).
import { test, expect, auth, IPAD, freshData } from './helpers.ts';

freshData();

test.describe('Speicherfehler', () => {
  test.use({ storageState: auth('admin') });

  test('Abhaken schlägt fehl: Haken springt zurück und ein Hinweis sagt warum', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    await page.evaluate(() =>
      fetch('/api/todos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Fehler-Test', list: 'chores', memberId: null, repeat: 'none' }),
      }),
    );
    await page.reload();
    await page.route('**/api/todos/*', (r) =>
      r.request().method() === 'PATCH' ? r.fulfill({ status: 500, json: { error: 'Speicher voll' } }) : r.fallback(),
    );
    const row = page.locator('.item', { hasText: 'Fehler-Test' });
    await row.getByRole('button', { name: /“ erledigt$/ }).click();
    await expect(page.locator('.toast')).toContainText('Nicht gespeichert – Speicher voll');
    await expect(row).not.toHaveClass(/done/);
  });

  test('Gegenprobe: klappt das Speichern, kommt kein Fehlerhinweis', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    await page.evaluate(() =>
      fetch('/api/todos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Klappt-Test', list: 'chores', memberId: null, repeat: 'none' }),
      }),
    );
    await page.reload();
    const row = page.locator('.item', { hasText: 'Klappt-Test' });
    await row.getByRole('button', { name: /“ erledigt$/ }).click();
    await expect(row).toHaveClass(/done/);
    await expect(page.locator('.toast', { hasText: 'Nicht gespeichert' })).toHaveCount(0);
  });
});
