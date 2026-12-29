// Einstellungen: Was vorgelesen wird, heißt wie auf dem Bildschirm – jeder Schalter und jede Auswahl trägt den Titel ihrer Zeile.
import { test, expect, auth, erweitert, freshData, IPAD, IPHONE } from './helpers.ts';

freshData();
test.use({ storageState: auth('admin') });

test('Schalter, Auswahlfelder und Umschalter heißen wie ihre Zeile', async ({ page }) => {
  await erweitert(page);
  await page.setViewportSize(IPAD);
  await page.goto('/#/settings');
  const checked: string[] = [];
  const wrong: string[] = [];
  for (const tab of ['Anzeige', 'Aufgaben', 'Funktionen', 'Kalender', 'Kinder', 'Konto']) {
    await page.locator('.tab', { hasText: tab }).click();
    await expect(page.locator('.pane .set-row').first()).toBeVisible();
    const names = await page.locator('.pane .set-row').evaluateAll((rows) =>
      rows.flatMap((row) => {
        const title = row.querySelector('b')?.firstChild?.textContent?.trim() ?? '';
        return [...row.querySelectorAll('[role="switch"], [role="radiogroup"], select')].map(
          (el) => [title, el.getAttribute('aria-label') ?? ''] as const,
        );
      }),
    );
    for (const [title, label] of names) {
      checked.push(title);
      if (!label.toLowerCase().includes(title.toLowerCase())) wrong.push(`${tab}: „${title}“ heißt „${label}“`);
    }
  }
  expect(checked).toContain('Kalenderwochen anzeigen');
  expect(wrong).toEqual([]);
});

test('Kalender verbinden: lange Adressen im Hinweis machen die Seite am iPhone nicht breiter', async ({ page }) => {
  await page.setViewportSize(IPHONE);
  await page.goto('/#/settings');
  await page.locator('.tab', { hasText: 'Kalender' }).click();
  await page.getByRole('button', { name: 'Kalender verbinden' }).first().click();
  const code = page.locator('.set-form code').first();
  await expect(code).toBeVisible();
  const box = (await code.boundingBox())!;
  const card = (await page.locator('.card', { has: page.locator('.set-form') }).boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width);
});

test('Am Laptop stehen Name und Schalter nah beieinander: Karten sind begrenzt breit', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/settings');
  const card = page.locator('.pane .card').first();
  await expect(card).toBeVisible();
  expect((await card.boundingBox())!.width).toBeLessThanOrEqual(860);
});
