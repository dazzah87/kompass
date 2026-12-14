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

test('Hinweis oben: „Wieder einschalten“ holt den Bereich zurück, „×“ blendet nur den Hinweis aus', async ({ page }) => {
  await adminApi('/settings', { features: { contacts: true, vacation: true } }, 'PUT');
  expect(await adminApi('/test/hide-unused', { feature: 'contacts' })).toEqual(['contacts']);
  await page.setViewportSize(IPAD);
  await page.goto('/#/calendar');
  const bar = page.getByTestId('auto-hidden');
  await expect(bar).toHaveText(/Wichtige Nummern wurde ausgeblendet – vier Wochen lang nicht benutzt/);
  await bar.getByRole('button', { name: 'Wieder einschalten' }).click();
  await expect(bar).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Navigation' }).getByText('Nummern', { exact: true })).toBeVisible();

  expect(await adminApi('/test/hide-unused', { feature: 'vacation' })).toEqual(['vacation']);
  await page.reload();
  await expect(bar).toContainText('Urlaubsansicht wurde ausgeblendet');
  await page.screenshot({ path: 'test-results/ungenutzt-hinweis-ipad.png' });
  await bar.getByRole('button', { name: 'Hinweis ausblenden' }).click();
  await expect(bar).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Navigation' })).toBeVisible();
  await expect(bar, 'bleibt auf diesem Gerät weg').toHaveCount(0);
});
