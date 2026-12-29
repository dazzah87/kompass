// Bedienung im Alltag (UX-Review 14.12.2026): Cursor im Titel, Suche am iPhone, Stern-Schalter nur wo es Sterne gibt,
// Vergangenes in der iPhone-Liste abblenden, Einkauf am iPhone zuerst.
import { test, expect, auth, IPAD, IPHONE, freshData, adminApi, addEventToday } from './helpers.ts';

freshData();

test.describe('Bedienung im Alltag', () => {
  test.use({ storageState: auth('admin') });

  test('Neuer Termin und neue Aufgabe: Cursor steht gleich im Titel', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/');
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    const menu = page.getByRole('group', { name: 'Neu anlegen' });
    await menu.getByRole('button', { name: 'Termin' }).click();
    await expect(page.getByRole('dialog').getByLabel('Titel')).toBeFocused();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    await menu.getByRole('button', { name: /Aufgabe/ }).click();
    await expect(page.getByRole('dialog').getByLabel('Titel')).toBeFocused();
  });

  test('Plus-Menü folgt der Reihenfolge der Leiste', async ({ page }) => {
    await adminApi(
      '/settings',
      { navOrder: ['lists', 'school', 'contacts', 'chores', 'vacation', 'home'], features: { vacation: true, contacts: true } },
      'PUT',
    );
    try {
      await page.setViewportSize(IPAD);
      await page.goto('/#/vacation'); // „Nummer“ auch außerhalb von „Nummern“
      await page.getByRole('button', { name: 'Neu', exact: true }).click();
      const menu = page.getByRole('group', { name: 'Neu anlegen' });
      await expect(menu.locator('.menu-item')).toHaveText(['Termin', 'To-Do', 'Lokales', 'Aufgabe']);
      // Symbole wie in der Leiste: Termin = Kalender, To-Do = Listen, Nummer = Nummern, Aufgabe = Aufgaben
      const icon = (l: import('@playwright/test').Locator) => l.locator('svg').first().getAttribute('class');
      const nav = (name: string) => icon(page.locator('.nav-btn', { hasText: name }));
      const items = menu.locator('.menu-item');
      for (const [i, area] of [
        [0, 'Kalender'],
        [1, 'Listen'],
        [2, 'Lokales'],
        [3, 'Aufgaben'],
      ] as const) {
        expect(await icon(items.nth(i))).toBe(await nav(area));
      }
      await menu.getByRole('button', { name: 'Lokales' }).click();
      await expect(page.getByRole('dialog', { name: 'Nummer eintragen' })).toBeVisible();
    } finally {
      await adminApi(
        '/settings',
        { navOrder: ['school', 'chores', 'lists', 'vacation', 'contacts', 'home'], features: { vacation: false, contacts: false } },
        'PUT',
      );
    }
  });

  test('„Ohne Stern weiterführen“ nur bei Kindern und „Alle“, nicht bei Eltern', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    const dlg = page.getByRole('dialog');
    const sw = dlg.getByRole('switch', { name: 'Ohne Stern weiterführen' });
    // Spalte des Elternteils (Nutzer 2, mit dem Verwalter verknüpft) – ohne „Mein Tag“
    await page.locator('.board > .card', { hasText: 'Nutzer 2' }).getByRole('button', { name: 'Aufgabe', exact: true }).click();
    await expect(dlg.getByLabel('Titel')).toBeVisible();
    await expect(sw).toHaveCount(0);
    await dlg.getByRole('button', { name: 'Nutzer 1' }).click(); // Kind
    await expect(sw).toBeVisible();
    await dlg.getByRole('button', { name: 'Alle' }).click(); // „Alle“
    await expect(sw).toBeVisible();
  });

  test('iPhone: Suche passt auf den Bildschirm und steht oben', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/');
    await page.getByRole('button', { name: 'Suche' }).first().click();
    const box = await page.locator('.search-modal').boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(IPHONE.width);
    expect(box!.y).toBeLessThan(IPHONE.height / 4); // Treffer nicht unter der Tastatur
    const close = await page.locator('.search-modal').getByRole('button', { name: 'Schließen' }).boundingBox();
    expect(close!.x + close!.width).toBeLessThanOrEqual(IPHONE.width);
  });

  test('iPhone: Einkauf steht vor den To-Dos, am iPad daneben in der alten Reihenfolge', async ({ page }) => {
    await adminApi('/settings', { features: { shopping: true } }, 'PUT');
    try {
      await page.setViewportSize(IPHONE);
      await page.goto('/#/lists');
      await expect(page.locator('.board > .card h2')).toHaveText(['Einkauf', 'To-Do']);
      await page.setViewportSize(IPAD);
      await expect(page.locator('.board > .card h2')).toHaveText(['To-Do', 'Einkauf']);
    } finally {
      await adminApi('/settings', { features: { shopping: false } }, 'PUT');
    }
  });

  test('iPhone-Liste: vergangene Termine abgeblendet, wenn „Vergangene Termine abblenden“ an ist', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/');
    const early = await addEventToday(page, 'Frühsport', 9, 0, 60);
    const later = await addEventToday(page, 'Abendessen', 18, 0, 60);
    try {
      await page.reload();
      const item = (t: string) => page.locator('.ag-item', { hasText: t });
      await expect(item('Frühsport')).not.toHaveClass(/past/); // Einstellung anfangs aus
      await adminApi('/settings', { calendar: { dimPast: true } }, 'PUT');
      await page.reload();
      await expect(item('Frühsport')).toHaveClass(/past/);
      await expect(item('Abendessen')).not.toHaveClass(/past/);
    } finally {
      await adminApi('/settings', { calendar: { dimPast: false } }, 'PUT');
      for (const id of [early, later]) await adminApi(`/events/${id}`, undefined, 'DELETE');
    }
  });
});
