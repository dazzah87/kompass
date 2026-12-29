// Funktionen sortieren: die Reihenfolge unter Einstellungen → Funktionen ist die der Leiste; der Kalender bleibt ganz oben.
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData } from './helpers.ts';
import { now } from './clock.ts';

freshData();
test.use({ storageState: auth('admin') });

test('Pfeile sortieren die Leiste (iPad und iPhone), Kalender fest oben, bleibt nach Neuladen', async ({ page }) => {
  await adminApi('/settings', { features: { home: true } }, 'PUT');
  await page.setViewportSize(IPAD);
  await page.goto('/#/settings');
  await page.locator('.tab', { hasText: 'Funktionen' }).click();
  const nav = page.locator('.side .nav-btn:visible');
  const card = page.locator('.card', { has: page.locator('h2', { hasText: /^Funktionen$/ }) });
  await expect(nav).toHaveText(['Start', 'Kalender', 'Schule', 'Aufgaben', 'Listen', 'Musik']);
  // Kalender: keine Pfeile, aber ein Schalter (seit der Startseite abschaltbar)
  const cal = card.locator('.set-row', { hasText: 'Kalender' }).first();
  await expect(cal.getByRole('button')).toHaveCount(0);
  await expect(cal.getByRole('switch', { name: 'Kalender' })).toBeVisible();
  // Pfeile gibt es erst nach „Sortieren“, dafür sind die Schalter so lange weg
  await expect(card.getByRole('button', { name: 'Schule nach oben' })).toHaveCount(0);
  await card.getByRole('button', { name: 'Sortieren' }).click();
  await expect(card.getByRole('switch')).toHaveCount(0);
  await expect(cal.getByRole('button')).toHaveCount(0);
  // erster Bereich kann nicht über den Kalender, letzter nicht weiter nach unten
  await expect(card.getByRole('button', { name: 'Schule nach oben' })).toBeDisabled();
  await expect(card.getByRole('button', { name: 'Musik nach unten' })).toBeDisabled();
  // Musik über die anderen nach oben – schnell getippt, während der Server noch speichert: kein Tipp geht verloren
  await page.route('**/api/settings', async (r) => {
    if (r.request().method() === 'PUT') await new Promise((done) => setTimeout(done, 150));
    await r.fallback();
  });
  for (const _ of [1, 2, 3, 4, 5]) await card.getByRole('button', { name: 'Musik nach oben' }).click();
  await expect(nav).toHaveText(['Start', 'Kalender', 'Musik', 'Schule', 'Aufgaben', 'Listen']);
  await card.getByRole('button', { name: 'Aufgaben nach unten' }).click();
  await expect(nav).toHaveText(['Start', 'Kalender', 'Musik', 'Schule', 'Listen', 'Aufgaben']);
  await page.screenshot({ path: 'test-results/funktionen-sortieren-ipad.png' });
  // Einkaufsliste hängt weiter an „Listen“
  await card.getByRole('button', { name: 'Fertig' }).click();
  await expect(card.locator('.feature-row', { hasText: 'Listen' }).getByRole('switch', { name: 'Einkaufsliste' })).toBeVisible();
  await page.reload();
  await expect(nav).toHaveText(['Start', 'Kalender', 'Musik', 'Schule', 'Listen', 'Aufgaben']);
  // iPhone: dieselbe Reihenfolge, vier unten, der Rest unter „Mehr“
  await page.setViewportSize(IPHONE);
  await expect(nav).toHaveText(['Start', 'Kalender', 'Musik', 'Schule', 'Mehr']);
  await card.getByRole('button', { name: 'Sortieren' }).click();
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
  const day = new Date(+now() + 86_400_000);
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
  await expect(dlg.getByText(/ab 2 Buchstaben/)).toHaveText(/^Aufgaben und Listen/);
  await dlg.getByLabel('Suchbegriff').fill('versteckttermin');
  await expect(dlg.getByRole('button', { name: /Versteckttermin/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await adminApi('/settings', { features: { calendar: true } }, 'PUT');
});

test('Schnell nacheinander ändern: zweites Bundesland und Name einer Routine gehen nicht verloren, während der Server noch speichert', async ({
  page,
}) => {
  await adminApi('/settings', { holidays: { school: true, schoolRegions: ['BE'] } }, 'PUT');
  await page.route('**/api/settings', async (r) => {
    if (r.request().method() === 'PUT') await new Promise((done) => setTimeout(done, 150));
    await r.fallback();
  });
  await page.goto('/#/settings');
  await page.locator('.tab', { hasText: 'Kalender' }).click();
  const states = page.getByRole('group', { name: 'Schulferien-Bundesländer' });
  await states.getByRole('button', { name: 'Brandenburg' }).click();
  await states.getByRole('button', { name: 'Hamburg' }).click();
  await expect(states.locator('[aria-pressed="true"]')).toHaveText(['BE', 'BB', 'HH']);
  await page.locator('.tab', { hasText: 'Aufgaben' }).click();
  await page.getByLabel('Name der Routine').first().fill('Frühstart');
  await page.getByRole('switch', { name: 'Abendroutine: erst ab Uhrzeit' }).click(); // verlässt das Feld und ändert gleich noch etwas
  await expect(page.getByLabel('Abendroutine ab')).toHaveCount(0);
  await expect(page.getByLabel('Name der Routine').first()).toHaveValue('Frühstart');
  await page.reload();
  await expect(page.getByLabel('Name der Routine').first()).toHaveValue('Frühstart');
});
