// Einkaufsliste ⇄ Cookidoo: Karte unter Einstellungen → Funktionen (nur mit Einkaufsliste). Cookidoo selbst ist in den
// Tests nicht erreichbar – die Antworten des Kompass-Servers sind nachgestellt (der Abgleich ist in server/addons/cookidoo/routes/cookidoo.test.ts geprüft).
import { test, expect, auth, adminApi, IPAD, freshData } from './helpers.ts';

freshData();
test.use({ storageState: auth('admin') });

const off = { connected: false, email: null, lastSync: null, error: null, reconnect: false };
const on = { connected: true, email: 'nutzer1@example.org', lastSync: '2026-12-13T13:05:00.000Z', error: null, reconnect: false };

test('Cookidoo verbinden und trennen; Karte nur mit Einkaufsliste', async ({ page }) => {
  let status: typeof off | typeof on = off;
  let sent: unknown = null;
  await page.route('**/api/cookidoo', (r) => r.fulfill({ json: r.request().method() === 'DELETE' ? (status = off) : status }));
  await page.route('**/api/cookidoo/connect', (r) => {
    sent = r.request().postDataJSON();
    status = on;
    return r.fulfill({ json: on });
  });
  await page.setViewportSize(IPAD);
  await page.goto('/#/settings');
  await page.locator('.tab', { hasText: 'Funktionen' }).click();
  const card = page.locator('#cookidoo-settings');
  await expect(card).toHaveCount(0);

  await adminApi('/settings', { features: { shopping: true } }, 'PUT');
  await expect(card).toBeVisible();
  await expect(card.locator('.set-row')).toContainText('Nicht verbunden');
  await card.getByRole('button', { name: 'Verbinden' }).click();
  const submit = card.locator('form').getByRole('button', { name: 'Verbinden' });
  await expect(submit).toBeDisabled();
  await card.getByLabel('E-Mail des Cookidoo-Kontos').fill('nutzer1@example.org');
  await card.getByLabel('Cookidoo-Passwort').fill('geheim');
  await submit.click();
  await expect(card.locator('form')).toHaveCount(0);
  await expect(card.locator('.set-row')).toContainText('nutzer1@example.org');
  await expect(card.locator('.set-row')).toContainText(/Abgeglichen um \d\d:\d\d Uhr/);
  expect(sent).toEqual({ email: 'nutzer1@example.org', password: 'geheim' });
  await page.screenshot({ path: 'test-results/cookidoo-ipad.png' });

  await card.getByRole('button', { name: 'Trennen' }).click();
  await expect(card.locator('.set-row')).toContainText('Nicht verbunden');
  await adminApi('/settings', { features: { shopping: false } }, 'PUT');
});

test('Einkauf zeigt „Cookidoo-Sync“, solange verbunden; unterbrochen in Messing', async ({ page }) => {
  let state = 'on';
  await page.route('**/api/cookidoo/badge', (r) => r.fulfill({ json: { state } }));
  await adminApi('/settings', { features: { shopping: true } }, 'PUT');
  await page.setViewportSize(IPAD);
  await page.goto('/#/lists');
  const badge = page.getByTestId('cookidoo-badge');
  await expect(badge).toHaveText('Cookidoo-Sync');
  await expect(page.locator('.card', { hasText: 'To-Do' }).getByTestId('cookidoo-badge')).toHaveCount(0); // nur beim Einkauf
  const heads = await page.locator('.card-head').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  expect(heads[1]).toBe(heads[0]); // Kopf so hoch wie bei To-Do: die Einträge beider Listen bleiben auf einer Linie
  await page.screenshot({ path: 'test-results/cookidoo-sync-ipad.png' });
  state = 'paused';
  await page.reload();
  await expect(badge).toHaveText('Cookidoo-Sync unterbrochen');
  state = 'off';
  await page.reload();
  await expect(page.locator('.card', { hasText: 'Einkauf' })).toBeVisible();
  await expect(badge).toHaveCount(0);
  await adminApi('/settings', { features: { shopping: false } }, 'PUT');
});
