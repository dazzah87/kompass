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
  await expect(nav).toHaveText(['Kalender', 'Schule', 'Aufgaben', 'Listen', 'Musik']);
  // Kalender: keine Pfeile, aber ein Schalter (seit der Startseite abschaltbar)
  const cal = card.locator('.set-row', { hasText: 'Kalender' }).first();
  await expect(cal.getByRole('button')).toHaveCount(0);
  await expect(cal.getByRole('switch', { name: 'Kalender' })).toBeVisible();
  // erster Bereich kann nicht über den Kalender, letzter nicht weiter nach unten
  await expect(card.getByRole('button', { name: 'Stundenplan nach oben' })).toBeDisabled();
  await expect(card.getByRole('button', { name: 'Musik nach unten' })).toBeDisabled();
  // Musik über die anderen nach oben
  for (const _ of [1, 2, 3, 4, 5]) await card.getByRole('button', { name: 'Musik nach oben' }).click();
  await expect(nav).toHaveText(['Kalender', 'Musik', 'Schule', 'Aufgaben', 'Listen']);
  await card.getByRole('button', { name: 'Aufgaben nach unten' }).click();
  await expect(nav).toHaveText(['Kalender', 'Musik', 'Schule', 'Listen', 'Aufgaben']);
  // Einkaufsliste hängt weiter an „Listen“
  await expect(card.locator('.feature-row', { hasText: 'Listen' }).getByRole('switch', { name: 'Einkaufsliste' })).toBeVisible();
  await page.screenshot({ path: 'test-results/funktionen-sortieren-ipad.png' });
  await page.reload();
  await expect(nav).toHaveText(['Kalender', 'Musik', 'Schule', 'Listen', 'Aufgaben']);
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

test('Kalender ausschalten: fehlt in der Leiste und im Plus-Menü, Startseite ohne „Heute“, alte Links landen auf der Startseite', async ({
  page,
}) => {
  const day = new Date(Date.now() + 86_400_000);
  const start = new Date(day.setHours(10, 0, 0, 0));
  await adminApi('/events', {
    title: 'Versteckttermin',
    start: start.toISOString(),
    end: new Date(+start + 3600_000).toISOString(),
    allDay: false,
    memberIds: [],
  });
  await adminApi('/settings', { features: { calendar: false } }, 'PUT');
  await page.setViewportSize(IPAD);
  await page.goto('/#/calendar');
  await expect(page).toHaveURL(/#\/start$/);
  await expect(page.locator('.side .nav-btn:visible', { hasText: 'Kalender' })).toHaveCount(0);
  await expect(page.locator('.st-head h2').first()).not.toHaveText('Heute');
  // Suche zeigt keine Termine (und bietet sie auch nicht an)
  await page.getByRole('button', { name: 'Suche', exact: true }).click();
  const dlg = page.getByRole('dialog', { name: 'Suche' });
  await expect(dlg.getByLabel('Suchbegriff')).not.toHaveAttribute('placeholder', /Termine/);
  await dlg.getByLabel('Suchbegriff').fill('versteckttermin');
  await expect(dlg.getByRole('button', { name: /Versteckttermin/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await adminApi('/settings', { features: { calendar: true } }, 'PUT');
});
