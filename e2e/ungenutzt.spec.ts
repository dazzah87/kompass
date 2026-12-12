// Ungenutztes ausblenden: Öffnen zählt als benutzt; nach vier Wochen ohne verschwindet der Bereich aus der Leiste,
// die Einstellungen nennen den Grund, Einschalten holt ihn zurück.
import { test, expect, auth, adminApi, IPAD, freshData, trackFetches, fetchCount } from './helpers.ts';

freshData();
test.use({ storageState: auth('admin') });

test('Öffnen wird gemeldet; vier Wochen ungenutzt ⇒ ausgeblendet mit Hinweis, Einschalten holt es zurück', async ({ page }) => {
  await adminApi('/settings', { features: { contacts: true } }, 'PUT');
  await trackFetches(page);
  await page.setViewportSize(IPAD);
  await page.goto('/#/contacts');
  await expect.poll(() => fetchCount(page, /^POST \/api\/usage$/)).toBe(1);
  await page.goto('/#/calendar');
  await page.goto('/#/contacts');
  await expect(page.getByText('Noch keine Nummern eingetragen.')).toBeVisible();
  expect(await fetchCount(page, /^POST \/api\/usage$/), 'je Tag nur einmal').toBe(1);

  expect(await adminApi('/test/hide-unused', { feature: 'contacts' })).toEqual(['contacts']);
  await page.goto('/#/settings');
  await page.locator('.tab', { hasText: 'Funktionen' }).click();
  await expect(page.getByRole('navigation', { name: 'Navigation' }).getByText('Nummern', { exact: true })).toHaveCount(0);
  const row = page.locator('.set-row', { hasText: 'Wichtige Nummern' });
  await expect(row).toContainText('weil ihn vier Wochen niemand benutzt hat');
  await row.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/ungenutzt-ipad.png' });
  await row.getByRole('switch').click();
  await expect(row).not.toContainText('vier Wochen niemand');
  await expect(page.getByRole('navigation', { name: 'Navigation' }).getByText('Nummern', { exact: true })).toBeVisible();
});
