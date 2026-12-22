// Termine für mehrere Personen: neutral mit einem Abschnitt der Farbleiste je Person; Urlaub mit ausgewählten Personen am Wand-iPad.
import { test, expect, auth, adminApi, chooseView, freshData } from './helpers.ts';

freshData();
test.use({ storageState: auth('wall'), viewport: { width: 1024, height: 748 } });

const key = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('Wand-iPad: Urlaub mit ausgewählten Personen steht unter „Vorfreude“', { tag: '@safari' }, async ({ page }) => {
  await adminApi('/settings', { features: { vacation: true } }, 'PUT');
  await adminApi('/events', { title: 'Skiurlaub', start: key(5), end: key(9), allDay: true, memberIds: ['m-1', 'm-3'], vacation: true });
  await page.goto('/#/start');
  await expect(page.locator('.bd-areas .st-vacation')).toContainText('Skiurlaub');
});

test('gemeinsamer Termin: beide Farben an der Leiste, einer allein ohne', { tag: '@safari' }, async ({ page }) => {
  // aus setup.ts: „Gemeinsam“ (Nutzer 1 und 2) und „Ferienlager“ (nur Nutzer 2)
  await page.goto('/#/calendar');
  await chooseView(page, 'Woche');
  const stripe = (title: string) => page.locator('.adbar', { hasText: title }).evaluate((e) => getComputedStyle(e).borderImageSource);
  await expect(page.locator('.adbar', { hasText: 'Gemeinsam' })).toBeVisible();
  expect(await stripe('Gemeinsam')).toMatch(/gradient.*148, 202, 254.*128, 214, 208/);
  expect(await stripe('Ferienlager')).toBe('none');
});
