// Funktionen sortieren: die Reihenfolge unter Einstellungen → Funktionen ist die der Leiste; der Kalender bleibt ganz oben.
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData } from './helpers.ts';

freshData();
test.use({ storageState: auth('admin') });

test('Pfeile sortieren die Leiste (iPad und iPhone), Kalender fest oben, bleibt nach Neuladen', async ({ page }) => {
  await adminApi('/settings', { features: { home: true } }, 'PUT');
  await page.setViewportSize(IPAD);
  await page.goto('/#/settings');
  await page.locator('.tab', { hasText: 'Funktionen' }).click();
  const nav = page.locator('.side .nav-btn:visible');
  const card = page.locator('.card', { has: page.locator('h2', { hasText: /^Funktionen$/ }) });
  await expect(nav).toHaveText(['Start', 'Kalender', 'Schule', 'Aufgaben', 'Listen', 'Musik']); // Entwurf „Heute“ steht fest über dem Kalender
  // Kalender: keine Pfeile, kein Schalter
  const cal = card.locator('.set-row', { hasText: 'Kalender' });
  await expect(cal.getByRole('button')).toHaveCount(0);
  await expect(cal.getByRole('switch')).toHaveCount(0);
  // erster Bereich kann nicht über den Kalender, letzter nicht weiter nach unten
  await expect(card.getByRole('button', { name: 'Stundenplan nach oben' })).toBeDisabled();
  await expect(card.getByRole('button', { name: 'Musik nach unten' })).toBeDisabled();
  // Musik über die anderen nach oben
  for (const _ of [1, 2, 3, 4, 5]) await card.getByRole('button', { name: 'Musik nach oben' }).click();
  await expect(nav).toHaveText(['Start', 'Kalender', 'Musik', 'Schule', 'Aufgaben', 'Listen']);
  await card.getByRole('button', { name: 'Aufgaben nach unten' }).click();
  await expect(nav).toHaveText(['Start', 'Kalender', 'Musik', 'Schule', 'Listen', 'Aufgaben']);
  // Einkaufsliste hängt weiter an „Listen“
  await expect(card.locator('.feature-row', { hasText: 'Listen' }).getByRole('switch', { name: 'Einkaufsliste' })).toBeVisible();
  await page.screenshot({ path: 'test-results/funktionen-sortieren-ipad.png' });
  await page.reload();
  await expect(nav).toHaveText(['Start', 'Kalender', 'Musik', 'Schule', 'Listen', 'Aufgaben']);
  // iPhone: dieselbe Reihenfolge, vier unten, der Rest unter „Mehr“
  await page.setViewportSize(IPHONE);
  await expect(nav).toHaveText(['Start', 'Kalender', 'Musik', 'Schule', 'Mehr']);
  await expect(card.getByRole('button', { name: 'Musik nach unten' })).toBeVisible();
  await page.screenshot({ path: 'test-results/funktionen-sortieren-iphone.png' });
  await adminApi(
    '/settings',
    { features: { home: false }, navOrder: ['school', 'chores', 'lists', 'vacation', 'contacts', 'home'] },
    'PUT',
  );
});
